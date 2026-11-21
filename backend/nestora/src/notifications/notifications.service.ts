import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { QueryNotificationsDto, UpdateNotificationPreferencesDto } from './dto/notifications.dto.js';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create an in-app notification and verify user notification preferences
   */
  async createNotification(
    userId: string,
    title: string,
    message: string,
    type: string,
    workspaceId?: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { accountSettings: true },
    });

    if (!user) {
      throw new NotFoundException(`Recipient user ${userId} not found`);
    }

    const notification = await this.prisma.notification.create({
      data: {
        userId,
        title: title.trim(),
        message: message.trim(),
        type: type.trim().toUpperCase(),
        workspaceId: workspaceId || null,
        isRead: false,
      },
    });

    // Check delivery preferences (simulated dispatch log)
    const settings = user.accountSettings;
    const emailEnabled = settings?.emailNotifications ?? true;
    const pushEnabled = settings?.pushNotifications ?? true;

    return {
      notification,
      dispatchedChannels: {
        inApp: true,
        email: emailEnabled,
        push: pushEnabled,
      },
    };
  }

  /**
   * List paginated notifications for the authenticated user with optional read/workspace filters
   */
  async findAll(userId: string, query: QueryNotificationsDto) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const limit = query.limit && query.limit > 0 ? query.limit : 20;
    const skip = (page - 1) * limit;

    const where: any = { userId };

    if (query.isRead !== undefined) {
      where.isRead = query.isRead;
    }

    if (query.workspaceId) {
      where.workspaceId = query.workspaceId;
    }

    const [items, total] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        include: {
          workspace: {
            select: { id: true, name: true, building: true, household: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Get single notification detail
   */
  async findOne(userId: string, notificationId: string) {
    const notification = await this.prisma.notification.findFirst({
      where: {
        id: notificationId,
        userId,
      },
      include: {
        workspace: {
          select: { id: true, name: true, building: true, household: true },
        },
      },
    });

    if (!notification) {
      throw new NotFoundException(`Notification ${notificationId} not found`);
    }

    return notification;
  }

  /**
   * Get unread notifications count
   */
  async getUnreadCount(userId: string, workspaceId?: string) {
    const where: any = {
      userId,
      isRead: false,
    };

    if (workspaceId) {
      where.workspaceId = workspaceId;
    }

    const unreadCount = await this.prisma.notification.count({ where });
    return { unreadCount };
  }

  /**
   * Mark an individual notification as read
   */
  async markAsRead(userId: string, notificationId: string) {
    const notification = await this.prisma.notification.findFirst({
      where: {
        id: notificationId,
        userId,
      },
    });

    if (!notification) {
      throw new NotFoundException(`Notification ${notificationId} not found`);
    }

    if (notification.isRead) {
      return notification;
    }

    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true },
    });
  }

  /**
   * Mark all unread notifications as read for current user
   */
  async markAllAsRead(userId: string, workspaceId?: string) {
    const where: any = {
      userId,
      isRead: false,
    };

    if (workspaceId) {
      where.workspaceId = workspaceId;
    }

    const res = await this.prisma.notification.updateMany({
      where,
      data: { isRead: true },
    });

    return { updatedCount: res.count };
  }

  /**
   * Get notification preferences for the current user
   */
  async getPreferences(userId: string) {
    const settings = await this.prisma.accountSettings.findUnique({
      where: { userId },
    });

    return {
      emailNotifications: settings?.emailNotifications ?? true,
      pushNotifications: settings?.pushNotifications ?? true,
    };
  }

  /**
   * Update notification preferences for the current user
   */
  async updatePreferences(
    userId: string,
    dto: UpdateNotificationPreferencesDto,
  ) {
    const settings = await this.prisma.accountSettings.upsert({
      where: { userId },
      create: {
        userId,
        language: 'en',
        theme: 'system',
        emailNotifications: dto.emailNotifications ?? true,
        pushNotifications: dto.pushNotifications ?? true,
      },
      update: {
        ...(dto.emailNotifications !== undefined
          ? { emailNotifications: dto.emailNotifications }
          : {}),
        ...(dto.pushNotifications !== undefined
          ? { pushNotifications: dto.pushNotifications }
          : {}),
      },
    });

    return {
      emailNotifications: settings.emailNotifications,
      pushNotifications: settings.pushNotifications,
    };
  }
}
