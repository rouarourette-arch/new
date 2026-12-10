import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { BuildingDocumentStorageService } from './building-document-storage.service.js';
import { BUILDING_DOCUMENT_ACCESS_LEVELS, BUILDING_DOCUMENT_CATEGORIES, UploadBuildingDocumentDto, UpdateBuildingDocumentDto } from './dto/document.dto.js';

export interface BuildingDocumentAccess {
  role: string;
  permissions: string[];
  isPlatformAdmin?: boolean;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MIME_BY_EXTENSION: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
const PRIVATE_CATEGORIES = ['LEGAL', 'CONTRACT', 'FINANCIAL_AUDIT'];

@Injectable()
export class BuildingDocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: BuildingDocumentStorageService,
    private readonly notifications: NotificationsService,
  ) {}

  async uploadFile(buildingId: string, userId: string, dto: UploadBuildingDocumentDto, file?: any, access?: BuildingDocumentAccess) {
    const extension = this.validateFile(file);
    this.validateMetadata(dto);
    this.assertCanAssignAccessLevel(dto.accessLevel, access);

    const stored = this.storage.store(buildingId, file.buffer, extension);

    let persisted = false;
    try {
      const document = await this.prisma.$transaction(async (tx: any) => {
        const created = await tx.buildingDocument.create({
          data: {
            name: dto.name.trim(),
            fileUrl: stored.storageReference,
            category: dto.category,
            description: dto.description?.trim() || null,
            documentDate: dto.documentDate ? new Date(`${dto.documentDate}T12:00:00.000Z`) : null,
            accessLevel: dto.accessLevel,
            buildingId,
            uploaderId: userId,
          },
          include: { uploader: { select: { id: true, fullName: true, email: true } } },
        });
        await this.audit(buildingId, userId, created.id, 'BUILDING_DOCUMENT_UPLOADED', {
          category: created.category, accessLevel: created.accessLevel, fileType: extension.slice(1).toUpperCase(),
        }, tx);
        return created;
      });
      persisted = true;
      if (this.isResidentVisible(document)) {
        await this.notifications.notifyBuildingResidents(this.prisma, {
          workspaceId: buildingId, actorId: userId, entityType: 'DOCUMENT', entityId: document.id,
          eventKey: 'uploaded', title: `New building document: ${document.name}`,
          message: `${document.category.replaceAll('_', ' ')} document uploaded.`,
          notificationType: 'BUILDING_DOCUMENT_UPLOADED',
        });
      }
      return this.withFileMetadata(document);
    } catch (error) {
      if (!persisted) {
        try { this.storage.remove(buildingId, stored.storageReference); } catch { /* preserve the original persistence error */ }
      }
      throw error;
    }
  }

  async replaceFile(buildingId: string, documentId: string, userId: string, file: any, access: BuildingDocumentAccess) {
    const existing = await this.findActiveForManagement(buildingId, documentId);
    this.assertCanReadDocument(existing, access);
    const extension = this.validateFile(file);
    const stored = this.storage.store(buildingId, file.buffer, extension);
    let persisted = false;
    try {
      const updated = await this.prisma.$transaction(async (tx: any) => {
        const replacement = await tx.buildingDocument.update({
          where: { id: documentId },
          data: { fileUrl: stored.storageReference },
          include: { uploader: { select: { id: true, fullName: true, email: true } } },
        });
        await this.audit(buildingId, userId, documentId, 'BUILDING_DOCUMENT_FILE_REPLACED', {
          previousFileAvailable: this.storage.inspect(buildingId, existing.fileUrl).available,
          newFileType: extension.slice(1).toUpperCase(),
        }, tx);
        return replacement;
      });
      persisted = true;
      if (existing.fileUrl !== stored.storageReference && this.storage.inspect(buildingId, existing.fileUrl).available) {
        this.storage.remove(buildingId, existing.fileUrl);
      }
      if (this.isResidentVisible(updated)) {
        await this.notifications.notifyBuildingResidents(this.prisma, {
          workspaceId: buildingId, actorId: userId, entityType: 'DOCUMENT', entityId: documentId,
          eventKey: `replacement-${createHash('sha256').update(file.buffer).digest('hex')}`,
          title: `Building document replaced: ${updated.name}`,
          message: `A new file is available for ${updated.name}.`,
          notificationType: 'BUILDING_DOCUMENT_REPLACED',
        });
      }
      return this.withFileMetadata(updated);
    } catch (error) {
      if (!persisted) {
        try { this.storage.remove(buildingId, stored.storageReference); } catch { /* preserve the original persistence error */ }
      }
      throw error;
    }
  }

  async getFile(buildingId: string, documentId: string, access: BuildingDocumentAccess) {
    const document = await this.findOneRecord(buildingId, documentId, access);
    const storedFile = this.storage.read(buildingId, document.fileUrl);
    return { document: this.withFileMetadata(document), contents: storedFile.contents, filename: storedFile.fileName };
  }

  async findAll(buildingId: string, access: BuildingDocumentAccess, options: { category?: string; archived?: boolean } = {}) {
    const where: any = {
      buildingId,
      archivedAt: options.archived ? { not: null } : null,
    };
    const canViewRestricted = this.canViewRestricted(access);
    if (!canViewRestricted) where.category = { notIn: PRIVATE_CATEGORIES };
    if (options.category) {
      const category = options.category.trim().toUpperCase();
      if (!(BUILDING_DOCUMENT_CATEGORIES as readonly string[]).includes(category)) throw new BadRequestException('Unknown document category');
      if (!canViewRestricted && PRIVATE_CATEGORIES.includes(category)) return [];
      where.category = category;
    }
    const role = access.role.toUpperCase();
    if (role === 'RESIDENT') {
      where.accessLevel = 'ALL_RESIDENTS';
    } else if (role !== 'OWNER' && !access.isPlatformAdmin) {
      where.accessLevel = access.permissions.includes('documents:view_restricted')
        ? { not: 'OWNERS_ONLY' }
        : 'ALL_RESIDENTS';
    }
    const documents = await this.prisma.buildingDocument.findMany({
      where,
      include: { uploader: { select: { id: true, fullName: true, email: true } } },
      orderBy: [{ uploadedAt: 'desc' }, { id: 'asc' }],
    });
    return documents.map((document: any) => this.withFileMetadata(document));
  }

  async findOne(buildingId: string, documentId: string, access: BuildingDocumentAccess) {
    const document = await this.findOneRecord(buildingId, documentId, access);
    return this.withFileMetadata(document);
  }

  private async findOneRecord(buildingId: string, documentId: string, access: BuildingDocumentAccess) {
    const document = await this.prisma.buildingDocument.findFirst({
      where: { id: documentId, buildingId },
      include: { uploader: { select: { id: true, fullName: true, email: true } } },
    });
    if (!document) throw new NotFoundException(`Document ${documentId} not found`);
    if (document.archivedAt && !this.canManage(access)) throw new NotFoundException(`Document ${documentId} not found`);
    this.assertCanReadDocument(document, access);
    return document;
  }

  async update(buildingId: string, documentId: string, userId: string, dto: UpdateBuildingDocumentDto, access: BuildingDocumentAccess) {
    const existing = await this.findActiveForManagement(buildingId, documentId);
    this.validateMetadata(dto, true);
    if (dto.accessLevel) this.assertCanAssignAccessLevel(dto.accessLevel, access);
    const updated = await this.prisma.buildingDocument.update({
      where: { id: documentId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.documentDate !== undefined ? { documentDate: dto.documentDate ? new Date(`${dto.documentDate}T12:00:00.000Z`) : null } : {}),
        ...(dto.accessLevel !== undefined ? { accessLevel: dto.accessLevel } : {}),
      },
      include: { uploader: { select: { id: true, fullName: true, email: true } } },
    });
    const changedFields = Object.keys(dto).filter((key) => {
      const before = (existing as any)[key];
      const after = (updated as any)[key];
      const normalize = (value: any) => value instanceof Date ? value.toISOString().slice(0, 10) : value ?? null;
      return normalize(before) !== normalize(after);
    });
    await this.audit(buildingId, userId, documentId, 'BUILDING_DOCUMENT_METADATA_UPDATED', {
      changedFields: changedFields.sort().join(','),
    });
    if (this.isResidentVisible(updated) && changedFields.some((key) => ['name', 'category', 'description', 'documentDate', 'accessLevel'].includes(key))) {
      const metadataDigest = createHash('sha256').update(JSON.stringify({
        name: updated.name, category: updated.category, description: updated.description,
        documentDate: updated.documentDate?.toISOString?.() ?? updated.documentDate ?? null,
        accessLevel: updated.accessLevel,
      })).digest('hex');
      await this.notifications.notifyBuildingResidents(this.prisma, {
        workspaceId: buildingId, actorId: userId, entityType: 'DOCUMENT', entityId: documentId,
        eventKey: `metadata-${metadataDigest}`, title: `Building document updated: ${updated.name}`,
        message: `The details for ${updated.name} have been updated.`,
        notificationType: 'BUILDING_DOCUMENT_UPDATED',
      });
    }
    return this.withFileMetadata(updated);
  }

  async archive(buildingId: string, documentId: string, userId: string) {
    const document = await this.findActiveForManagement(buildingId, documentId);
    const archived = await this.prisma.buildingDocument.update({ where: { id: documentId }, data: { archivedAt: new Date() } });
    await this.audit(buildingId, userId, documentId, 'BUILDING_DOCUMENT_ARCHIVED', { category: document.category });
    return this.withFileMetadata(archived);
  }

  async restore(buildingId: string, documentId: string, userId: string) {
    const document = await this.prisma.buildingDocument.findFirst({ where: { id: documentId, buildingId, archivedAt: { not: null } } });
    if (!document) throw new NotFoundException(`Archived document ${documentId} not found`);
    const restored = await this.prisma.buildingDocument.update({ where: { id: documentId }, data: { archivedAt: null } });
    await this.audit(buildingId, userId, documentId, 'BUILDING_DOCUMENT_RESTORED', { category: document.category });
    return this.withFileMetadata(restored);
  }

  async delete(buildingId: string, documentId: string, userId: string) {
    const document = await this.prisma.buildingDocument.findFirst({ where: { id: documentId, buildingId } });
    if (!document) throw new NotFoundException(`Document ${documentId} not found`);
    await this.prisma.buildingDocument.delete({ where: { id: documentId } });
    await this.audit(buildingId, userId, documentId, 'BUILDING_DOCUMENT_DELETED', { category: document.category });
    this.storage.remove(buildingId, document.fileUrl);
    return { message: 'Document deleted successfully' };
  }

  private canManage(access: BuildingDocumentAccess) {
    return access.isPlatformAdmin === true || (['OWNER', 'MANAGER'].includes(access.role.toUpperCase()) && access.permissions.includes('documents:manage'));
  }

  private validateFile(file: any) {
    if (!file?.buffer || !file.originalname) throw new BadRequestException('A document file is required');
    const extension = path.extname(file.originalname).toLowerCase();
    const expectedMime = MIME_BY_EXTENSION[extension];
    if (!expectedMime || (file.mimetype && file.mimetype !== expectedMime)) {
      throw new BadRequestException('Only PDF, DOC, DOCX, XLS, and XLSX files are supported');
    }
    if (file.size > MAX_FILE_SIZE || file.buffer.length > MAX_FILE_SIZE) {
      throw new BadRequestException('Document files must be 10 MB or smaller');
    }
    return extension;
  }

  private canViewRestricted(access: BuildingDocumentAccess) {
    const role = access.role.toUpperCase();
    return access.isPlatformAdmin === true || role === 'OWNER'
      || (role === 'MANAGER' && access.permissions.includes('documents:view_restricted'));
  }

  private assertCanReadDocument(document: any, access: BuildingDocumentAccess) {
    const category = String(document.category).toUpperCase();
    const level = document.accessLevel || 'ALL_RESIDENTS';
    if (PRIVATE_CATEGORIES.includes(category) && !this.canViewRestricted(access)) {
      throw new ForbiddenException('This document is restricted to building management');
    }
    if (level === 'OWNERS_ONLY' && access.role.toUpperCase() !== 'OWNER' && !access.isPlatformAdmin) {
      throw new ForbiddenException('This document is restricted to building owners');
    }
    if (level === 'BOARD_ONLY' && !this.canViewRestricted(access)) {
      throw new ForbiddenException('This document is restricted to building management');
    }
    if (!['ALL_RESIDENTS', 'OWNERS_ONLY', 'BOARD_ONLY'].includes(level)) {
      throw new ForbiddenException('Document access configuration is invalid');
    }
  }

  private assertCanAssignAccessLevel(level: string, access?: BuildingDocumentAccess) {
    if (!(BUILDING_DOCUMENT_ACCESS_LEVELS as readonly string[]).includes(level)) throw new BadRequestException('Invalid document access level');
    if ((level === 'OWNERS_ONLY' || level === 'BOARD_ONLY') && access && !this.canViewRestricted(access)) {
      throw new ForbiddenException('Only building owners may classify restricted documents');
    }
  }

  private validateMetadata(dto: UploadBuildingDocumentDto | UpdateBuildingDocumentDto, partial = false) {
    if (!partial || dto.name !== undefined) {
      if (typeof dto.name !== 'string' || !dto.name.trim() || dto.name.trim().length > 160) throw new BadRequestException('A document title of 1 to 160 characters is required');
    }
    if (!partial || dto.category !== undefined) {
      if (!(BUILDING_DOCUMENT_CATEGORIES as readonly string[]).includes(dto.category as string)) throw new BadRequestException('Unknown document category');
    }
    if (dto.description !== undefined && dto.description.length > 4000) throw new BadRequestException('Document description must be 4000 characters or fewer');
    if (dto.documentDate !== undefined && dto.documentDate !== '' && Number.isNaN(Date.parse(`${dto.documentDate}T00:00:00Z`))) throw new BadRequestException('Document date must be a valid calendar date');
    if (!partial && !dto.accessLevel) throw new BadRequestException('Document access level is required');
  }

  private async findActiveForManagement(buildingId: string, documentId: string) {
    const document = await this.prisma.buildingDocument.findFirst({ where: { id: documentId, buildingId, archivedAt: null } });
    if (!document) throw new NotFoundException(`Document ${documentId} not found`);
    return document;
  }

  private isResidentVisible(document: any) {
    return document.accessLevel === 'ALL_RESIDENTS'
      && !PRIVATE_CATEGORIES.includes(String(document.category).toUpperCase())
      && !document.archivedAt;
  }

  private withFileMetadata(document: any) {
    const file = this.storage.inspect(document.buildingId, document.fileUrl);
    const { fileUrl: _privatePath, ...safeDocument } = document;
    return {
      ...safeDocument,
      category: this.normalizeCategory(document.category),
      accessLevel: document.accessLevel || 'ALL_RESIDENTS',
      description: document.description ?? null,
      documentDate: document.documentDate ?? null,
      fileType: file.fileType,
      fileSizeBytes: file.sizeBytes,
      fileAvailable: file.available,
    };
  }

  private normalizeCategory(value: string) {
    const key = String(value ?? '').trim().toUpperCase();
    const aliases: Record<string, string> = {
      RULES: 'BUILDING_RULES',
      'HOA BYLAWS': 'BUILDING_RULES',
      'HOA BYLAWS & INTERNAL RULES': 'BUILDING_RULES',
      'ASSEMBLY MINUTES': 'ASSEMBLY_MINUTES',
      'SERVICE CONTRACTS': 'CONTRACT',
      'AUDIT & BALANCE SHEETS': 'FINANCIAL_AUDIT',
      'INSURANCE POLICIES': 'INSURANCE',
      'SAFETY INSPECTIONS': 'MAINTENANCE',
    };
    return aliases[key] ?? key;
  }

  private async audit(
    buildingId: string,
    userId: string,
    documentId: string,
    action: string,
    metadata: Record<string, string | number | boolean | null> = {},
    prisma: any = this.prisma,
  ) {
    // AuditLog has no details column. Store small, searchable key/value metadata in its existing action text.
    const suffix = Object.entries(metadata)
      .filter(([, value]) => value !== null && value !== '')
      .map(([key, value]) => `${key.trim().replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^a-z0-9]/gi, '_').toUpperCase()}=${encodeURIComponent(String(value).toUpperCase())}`)
      .join(';');
    const actionWithMetadata = `${action.trim().toUpperCase()}${suffix ? `|${suffix}` : ''}`;
    await prisma.auditLog.create({
      data: {
        action: actionWithMetadata,
        entityType: 'BUILDING_DOCUMENT',
        entityId: documentId,
        userId,
        workspaceId: buildingId,
      },
    });
  }
}
