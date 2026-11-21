import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import * as fs from 'fs';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { BuildingDocumentsService } from './building-documents.service.js';
import { CreateBuildingDocumentDto } from './dto/document.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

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
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Upload actual physical file with persistent storage' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async upload(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @UploadedFile() file: any,
    @Body('name') name?: string,
    @Body('category') category?: string,
  ) {
    const document = await this.documentsService.uploadFile(
      workspaceId,
      userId,
      name,
      category,
      file,
    );
    return { document };
  }

  @Get(':id/download')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Download or stream stored file' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Document ID' })
  async download(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Res() res: any,
  ) {
    const { document, localPath, filename } = await this.documentsService.getFilePath(workspaceId, id);
    if (fs.existsSync(localPath)) {
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(document.name || filename)}"`);
      return res.sendFile(localPath);
    }
    return res.redirect(document.fileUrl);
  }

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('documents:manage')
  @ApiOperation({ summary: 'Upload and register building document metadata' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateBuildingDocumentDto,
  ) {
    const document = await this.documentsService.create(
      workspaceId,
      userId,
      dto,
    );
    return { document };
  }

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'List building documents with category filter and restricted access control' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiQuery({ name: 'category', required: false })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: any,
    @Query('category') category?: string,
  ) {
    // Check if user has documents:view_restricted permission in current workspace
    const userPermissions = (user.memberships || [])
      .filter((m: any) => m.workspaceId === workspaceId)
      .flatMap((m: any) => m.role?.permissions?.map((p: any) => p.permission?.code || p.code) || []);

    const hasRestricted =
      userPermissions.includes('documents:view_restricted') ||
      userPermissions.includes('workspace:edit');

    const documents = await this.documentsService.findAll(
      workspaceId,
      hasRestricted,
      category,
    );
    return { documents };
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Get single document details' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Document ID' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    const userPermissions = (user.memberships || [])
      .filter((m: any) => m.workspaceId === workspaceId)
      .flatMap((m: any) => m.role?.permissions?.map((p: any) => p.permission?.code || p.code) || []);

    const hasRestricted =
      userPermissions.includes('documents:view_restricted') ||
      userPermissions.includes('workspace:edit');

    const document = await this.documentsService.findOne(
      workspaceId,
      id,
      hasRestricted,
    );
    return { document };
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('documents:manage')
  @ApiOperation({ summary: 'Delete building document' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Document ID' })
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.documentsService.delete(workspaceId, id, userId);
  }
}

