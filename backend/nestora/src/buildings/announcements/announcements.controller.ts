import {
  Body,
  BadRequestException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { AnnouncementsService } from './announcements.service.js';
import { CreateAnnouncementDto, UpdateAnnouncementDto } from './dto/announcement.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Buildings - Announcements')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('buildings/:workspaceId/announcements')
export class AnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('announcements:publish')
  @ApiOperation({ summary: 'Create and publish a building announcement' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateAnnouncementDto,
    @Req() request: { workspaceRole?: string; user?: { isPlatformAdmin?: boolean } },
  ) {
    this.assertCanManage(request);
    const announcement = await this.announcementsService.create(
      workspaceId,
      userId,
      dto,
    );
    return { announcement };
  }

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'List all announcements in building' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @Query('archived') archived: string | undefined,
    @CurrentUser('id') userId: string,
    @Req() request: { workspaceRole?: string; user?: { isPlatformAdmin?: boolean } },
  ) {
    this.assertCanRead(request);
    if (archived !== undefined && archived !== 'true' && archived !== 'false') throw new BadRequestException('archived must be true or false');
    if (archived === 'true') this.assertCanManage(request);
    const announcements = await this.announcementsService.findAll(workspaceId, archived === 'true', request.workspaceRole, userId);
    return { announcements };
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Get single announcement detail' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Announcement ID' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Req() request: { workspaceRole?: string; user?: { isPlatformAdmin?: boolean } },
  ) {
    this.assertCanRead(request);
    const announcement = await this.announcementsService.findOne(workspaceId, id, request.workspaceRole, userId);
    return { announcement };
  }

  @Post(':id/acknowledge')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Record that the current resident has read an announcement' })
  async acknowledge(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Req() request: { workspaceRole?: string; user?: { isPlatformAdmin?: boolean } },
  ) {
    this.assertCanRead(request);
    if (request.workspaceRole?.toUpperCase() !== 'RESIDENT') {
      throw new ForbiddenException('Only residents can acknowledge announcements');
    }
    return this.announcementsService.acknowledge(workspaceId, id, userId, request.workspaceRole);
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('announcements:publish')
  @ApiOperation({ summary: 'Update announcement' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Announcement ID' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateAnnouncementDto,
    @Req() request: { workspaceRole?: string; user?: { isPlatformAdmin?: boolean } },
  ) {
    this.assertCanManage(request);
    const announcement = await this.announcementsService.update(
      workspaceId,
      id,
      userId,
      dto,
    );
    return { announcement };
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('announcements:publish')
  @ApiOperation({ summary: 'Delete announcement' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Announcement ID' })
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Req() request: { workspaceRole?: string; user?: { isPlatformAdmin?: boolean } },
  ) {
    this.assertCanManage(request);
    return this.announcementsService.delete(workspaceId, id, userId);
  }

  @Patch(':id/archive')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('announcements:publish')
  async archive(@Param('workspaceId') workspaceId: string, @Param('id') id: string, @CurrentUser('id') userId: string, @Req() request: { workspaceRole?: string; user?: { isPlatformAdmin?: boolean } }) {
    this.assertCanManage(request);
    return { announcement: await this.announcementsService.archive(workspaceId, id, userId) };
  }

  @Patch(':id/restore')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('announcements:publish')
  async restore(@Param('workspaceId') workspaceId: string, @Param('id') id: string, @CurrentUser('id') userId: string, @Req() request: { workspaceRole?: string; user?: { isPlatformAdmin?: boolean } }) {
    this.assertCanManage(request);
    return { announcement: await this.announcementsService.restore(workspaceId, id, userId) };
  }

  private assertCanManage(request: { workspaceRole?: string; user?: { isPlatformAdmin?: boolean } }) {
    if (!['OWNER', 'MANAGER'].includes(request.workspaceRole?.toUpperCase() ?? '')) {
      throw new ForbiddenException('Only building owners and managers can manage announcements');
    }
  }

  private assertCanRead(request: { workspaceRole?: string; user?: { isPlatformAdmin?: boolean } }) {
    if (!['OWNER', 'MANAGER', 'RESIDENT'].includes(request.workspaceRole?.toUpperCase() ?? '')) {
      throw new ForbiddenException('This workspace role cannot access building announcements');
    }
  }
}

