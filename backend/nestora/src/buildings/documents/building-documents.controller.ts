import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { BuildingDocumentsService, type BuildingDocumentAccess } from './building-documents.service.js';
import { UploadBuildingDocumentDto, UpdateBuildingDocumentDto } from './dto/document.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024;
const ALLOWED_MIME_BY_EXTENSION: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

@ApiTags('Buildings - Documents')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('buildings/:workspaceId/documents')
export class BuildingDocumentsController {
  constructor(private readonly documentsService: BuildingDocumentsService) {}

  @Post('upload')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('documents:manage')
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: MAX_DOCUMENT_SIZE, files: 1 },
    fileFilter: (_request, file, callback) => {
      const extension = file.originalname.slice(file.originalname.lastIndexOf('.')).toLowerCase();
      const expectedMime = ALLOWED_MIME_BY_EXTENSION[extension];
      if (!expectedMime || (file.mimetype && file.mimetype !== expectedMime)) {
        callback(new BadRequestException('Only PDF, DOC, DOCX, XLS, and XLSX files are supported'), false);
        return;
      }
      callback(null, true);
    },
  }))
  @ApiOperation({ summary: 'Upload a private building document file' })
  async upload(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @UploadedFile() file: any,
    @Body() dto: UploadBuildingDocumentDto,
    @Req() request: Request & { workspaceRole?: string; workspacePermissions?: string[]; user?: any },
  ) {
    const access = this.accessFrom(request);
    this.assertCanManage(access);
    return { document: await this.documentsService.uploadFile(workspaceId, userId, dto, file, access) };
  }

  @Post(':id/replace')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('documents:manage')
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: MAX_DOCUMENT_SIZE, files: 1 },
    fileFilter: (_request, file, callback) => {
      const extension = file.originalname.slice(file.originalname.lastIndexOf('.')).toLowerCase();
      const expectedMime = ALLOWED_MIME_BY_EXTENSION[extension];
      if (!expectedMime || (file.mimetype && file.mimetype !== expectedMime)) {
        callback(new BadRequestException('Only PDF, DOC, DOCX, XLS, and XLSX files are supported'), false);
        return;
      }
      callback(null, true);
    },
  }))
  @ApiOperation({ summary: 'Replace the private file for an existing building document without changing its metadata' })
  async replaceFile(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @UploadedFile() file: any,
    @Req() request: Request & { workspaceRole?: string; workspacePermissions?: string[]; user?: any },
  ) {
    const access = this.accessFrom(request);
    this.assertCanManage(access);
    return { document: await this.documentsService.replaceFile(workspaceId, id, userId, file, access) };
  }

  @Get(':id/download')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiQuery({ name: 'disposition', required: false, enum: ['inline', 'attachment'] })
  async download(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Query('disposition') disposition: string,
    @Req() request: Request & { workspaceRole?: string; workspacePermissions?: string[]; user?: any },
    @Res() response: Response,
  ) {
    const access = this.accessFrom(request);
    this.assertCanRead(access);
    const { document, contents, filename } = await this.documentsService.getFile(workspaceId, id, access);
    const isPdfPreview = disposition === 'inline' && filename.toLowerCase().endsWith('.pdf');
    response.setHeader('Content-Disposition', `${isPdfPreview ? 'inline' : 'attachment'}; filename="${encodeURIComponent(document.name || filename)}"`);
    response.setHeader('Content-Type', this.mimeFor(filename));
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'private, no-store');
    return response.send(contents);
  }

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'List active or archived building documents the member may view' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'archived', required: false, enum: ['true', 'false'] })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: any,
    @Query('category') category: string | undefined,
    @Query('archived') archived: string | undefined,
    @Req() request: Request & { workspaceRole?: string; workspacePermissions?: string[] },
  ) {
    const access = this.accessFrom(request, user);
    this.assertCanRead(access);
    if (archived !== undefined && archived !== 'true' && archived !== 'false') throw new BadRequestException('archived must be true or false');
    const includeArchived = archived === 'true';
    if (includeArchived) this.assertCanManage(access);
    const documents = await this.documentsService.findAll(workspaceId, access, { category, archived: includeArchived });
    return { documents };
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Req() request: Request & { workspaceRole?: string; workspacePermissions?: string[]; user?: any },
  ) {
    const access = this.accessFrom(request);
    this.assertCanRead(access);
    return { document: await this.documentsService.findOne(workspaceId, id, access) };
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('documents:manage')
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateBuildingDocumentDto,
    @Req() request: Request & { workspaceRole?: string; workspacePermissions?: string[]; user?: any },
  ) {
    const access = this.accessFrom(request);
    this.assertCanManage(access);
    return { document: await this.documentsService.update(workspaceId, id, userId, dto, access) };
  }

  @Patch(':id/archive')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('documents:manage')
  async archive(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Req() request: Request & { workspaceRole?: string; workspacePermissions?: string[]; user?: any },
  ) {
    this.assertCanManage(this.accessFrom(request));
    return { document: await this.documentsService.archive(workspaceId, id, userId) };
  }

  @Patch(':id/restore')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('documents:manage')
  async restore(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Req() request: Request & { workspaceRole?: string; workspacePermissions?: string[]; user?: any },
  ) {
    this.assertCanManage(this.accessFrom(request));
    return { document: await this.documentsService.restore(workspaceId, id, userId) };
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('documents:manage')
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Req() request: Request & { workspaceRole?: string; workspacePermissions?: string[]; user?: any },
  ) {
    this.assertCanManage(this.accessFrom(request));
    return this.documentsService.delete(workspaceId, id, userId);
  }

  private accessFrom(request: Request & { workspaceRole?: string; workspacePermissions?: string[]; user?: any }, user?: any): BuildingDocumentAccess {
    const authenticatedUser = user ?? request.user;
    return {
      role: request.workspaceRole ?? '',
      permissions: request.workspacePermissions ?? [],
      isPlatformAdmin: authenticatedUser?.isPlatformAdmin === true,
    };
  }

  private assertCanRead(access: BuildingDocumentAccess) {
    if (access.isPlatformAdmin) return;
    if (!['OWNER', 'MANAGER', 'RESIDENT'].includes(access.role.toUpperCase())) {
      throw new ForbiddenException('This workspace role cannot access the building document repository');
    }
  }

  private assertCanManage(access: BuildingDocumentAccess) {
    if (access.isPlatformAdmin) return;
    if (!['OWNER', 'MANAGER'].includes(access.role.toUpperCase()) || !access.permissions.includes('documents:manage')) {
      throw new ForbiddenException('Only building owners and authorized managers may manage documents');
    }
  }

  private mimeFor(filename: string) {
    return ALLOWED_MIME_BY_EXTENSION[filename.slice(filename.lastIndexOf('.')).toLowerCase()] || 'application/octet-stream';
  }
}
