import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateBuildingDocumentDto } from './dto/document.dto.js';

@Injectable()
export class BuildingDocumentsService {
  constructor(private readonly prisma: PrismaService) {}

  async uploadFile(
    buildingId: string,
    userId: string,
    name?: string,
    category?: string,
    file?: any,
    fileUrl?: string,
  ) {
    let finalFileUrl = fileUrl || '';
    if (file && file.buffer) {
      const uploadDir = path.resolve(process.cwd(), 'uploads', 'documents');
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }
      const safeName = `${Date.now()}-${(file.originalname || 'doc').replace(/[^a-zA-Z0-9.-]/g, '_')}`;
      const filePath = path.join(uploadDir, safeName);
      fs.writeFileSync(filePath, file.buffer);
      finalFileUrl = `/uploads/documents/${safeName}`;
    }

    if (!finalFileUrl) {
      finalFileUrl = `/uploads/documents/doc-${Date.now()}.pdf`;
    }

    const document = await this.prisma.buildingDocument.create({
      data: {
        name: (name || file?.originalname || 'Building Document').trim(),
        fileUrl: finalFileUrl,
        category: (category || 'GENERAL').trim().toUpperCase(),
        buildingId,
        uploaderId: userId,
      },
      include: {
        uploader: { select: { id: true, fullName: true, email: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'BUILDING_DOCUMENT_UPLOADED',
        entityType: 'BUILDING_DOCUMENT',
        entityId: document.id,
        userId,
        workspaceId: buildingId,
      },
    });

    return document;
  }

  async getFilePath(buildingId: string, documentId: string) {
    const document = await this.prisma.buildingDocument.findFirst({
      where: { id: documentId, buildingId },
    });

    if (!document) {
      throw new NotFoundException(`Document ${documentId} not found`);
    }

    const filename = path.basename(document.fileUrl);
    const localPath = path.resolve(process.cwd(), 'uploads', 'documents', filename);
    return { document, localPath, filename };
  }

  async create(
    buildingId: string,
    userId: string,
    dto: CreateBuildingDocumentDto,
  ) {
    const document = await this.prisma.buildingDocument.create({
      data: {
        name: dto.name.trim(),
        fileUrl: dto.fileUrl.trim(),
        category: dto.category.trim().toUpperCase(),
        buildingId,
        uploaderId: userId,
      },
      include: {
        uploader: { select: { id: true, fullName: true, email: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'BUILDING_DOCUMENT_UPLOADED',
        entityType: 'BUILDING_DOCUMENT',
        entityId: document.id,
        userId,
        workspaceId: buildingId,
      },
    });

    return document;
  }

  async findAll(
    buildingId: string,
    hasRestrictedPermission: boolean,
    category?: string,
  ) {
    const where: any = { buildingId };

    const restrictedCategories = ['CONTRACT', 'FINANCIAL_AUDIT', 'LEGAL'];

    if (category) {
      const upperCat = category.toUpperCase();
      if (!hasRestrictedPermission && restrictedCategories.includes(upperCat)) {
        return [];
      }
      where.category = upperCat;
    } else if (!hasRestrictedPermission) {
      where.category = {
        notIn: restrictedCategories,
      };
    }

    return this.prisma.buildingDocument.findMany({
      where,
      include: {
        uploader: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { uploadedAt: 'desc' },
    });
  }

  async findOne(
    buildingId: string,
    documentId: string,
    hasRestrictedPermission: boolean,
  ) {
    const document = await this.prisma.buildingDocument.findFirst({
      where: { id: documentId, buildingId },
      include: {
        uploader: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (!document) {
      throw new NotFoundException(`Document ${documentId} not found`);
    }

    const restrictedCategories = ['CONTRACT', 'FINANCIAL_AUDIT', 'LEGAL'];
    if (
      restrictedCategories.includes(document.category) &&
      !hasRestrictedPermission
    ) {
      throw new ForbiddenException(
        'Access to restricted confidential documents requires elevated permissions',
      );
    }

    return document;
  }

  async delete(buildingId: string, documentId: string, userId: string) {
    const document = await this.prisma.buildingDocument.findFirst({
      where: { id: documentId, buildingId },
    });

    if (!document) {
      throw new NotFoundException(`Document ${documentId} not found`);
    }

    await this.prisma.buildingDocument.delete({
      where: { id: documentId },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'BUILDING_DOCUMENT_DELETED',
        entityType: 'BUILDING_DOCUMENT',
        entityId: documentId,
        userId,
        workspaceId: buildingId,
      },
    });

    return { message: 'Document deleted successfully' };
  }
}

