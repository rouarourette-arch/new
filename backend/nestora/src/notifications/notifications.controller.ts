import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { NotificationsService } from './notifications.service.js';
import { QueryNotificationsDto, UpdateNotificationPreferencesDto } from './dto/notifications.dto.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@ApiTags('Notifications (SC-US11)')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'List notifications for current user with optional filters and pagination' })
  async findAll(
    @CurrentUser('id') userId: string,
    @Query() query: QueryNotificationsDto,
  ) {
    return this.notificationsService.findAll(userId, query);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Get total unread notifications count for current user' })
  @ApiQuery({ name: 'workspaceId', required: false, description: 'Optional workspace filter' })
  async getUnreadCount(
    @CurrentUser('id') userId: string,
    @Query('workspaceId') workspaceId?: string,
  ) {
    return this.notificationsService.getUnreadCount(userId, workspaceId);
  }

  @Get('preferences')
  @ApiOperation({ summary: 'Get user notification channel preferences' })
  async getPreferences(@CurrentUser('id') userId: string) {
    return this.notificationsService.getPreferences(userId);
  }

  @Patch('preferences')
  @ApiOperation({ summary: 'Update user notification channel preferences' })
  async updatePreferences(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateNotificationPreferencesDto,
  ) {
    return this.notificationsService.updatePreferences(userId, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get single notification details' })
  @ApiParam({ name: 'id', description: 'Notification ID' })
  async findOne(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
  ) {
    const notification = await this.notificationsService.findOne(userId, id);
    return { notification };
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark an individual notification as read' })
  @ApiParam({ name: 'id', description: 'Notification ID' })
  async markAsRead(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
  ) {
    const notification = await this.notificationsService.markAsRead(userId, id);
    return { notification };
  }

  @Post('read-all')
  @ApiOperation({ summary: 'Mark all unread notifications as read for current user' })
  @ApiQuery({ name: 'workspaceId', required: false, description: 'Optional workspace scope' })
  async markAllAsRead(
    @CurrentUser('id') userId: string,
    @Query('workspaceId') workspaceId?: string,
  ) {
    return this.notificationsService.markAllAsRead(userId, workspaceId);
  }
}

