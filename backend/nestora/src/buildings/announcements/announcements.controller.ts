import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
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
  ) {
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
  async findAll(@Param('workspaceId') workspaceId: string) {
    const announcements = await this.announcementsService.findAll(workspaceId);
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
  ) {
    const announcement = await this.announcementsService.findOne(workspaceId, id);
    return { announcement };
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
  ) {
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
  ) {
    return this.announcementsService.delete(workspaceId, id, userId);
  }
}

