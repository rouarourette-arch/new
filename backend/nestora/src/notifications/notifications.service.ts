import {
  Logger,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { QueryNotificationsDto, UpdateNotificationPreferencesDto } from './dto/notifications.dto.js';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  constructor(private readonly prisma: PrismaService) {}

  /** Create idempotent, building-scoped in-app notices for active resident memberships. */
  async notifyBuildingResidents(
    tx: Prisma.TransactionClient | any,
    input: {
      workspaceId: string;
      actorId: string | null;
      entityType: 'ANNOUNCEMENT' | 'DOCUMENT' | 'MEETING' | 'VOTE';
      entityId: string;
      eventKey: string;
      title: string;
      message: string;
      notificationType: string;
      apartmentIds?: string[];
      ownersOnly?: boolean;
      throwOnError?: boolean;
    },
  ) {
    try {
    const membershipWhere: Record<string, unknown> = {
      workspaceId: input.workspaceId,
      status: 'ACTIVE',
      role: { name: { in: ['RESIDENT', 'Resident'] } },
    };
    if (input.actorId) membershipWhere.userId = { not: input.actorId };
    const memberships = await tx.membership.findMany({
      where: membershipWhere,
      select: { userId: true },
    });

    let residentIds = [...new Set(memberships.map((membership: { userId: string }) => membership.userId))];
    if (input.ownersOnly && residentIds.length > 0) {
      const owners = await tx.apartmentOwnership.findMany({
        where: {
          userId: { in: residentIds },
          apartment: { buildingId: input.workspaceId },
          startDate: { lte: new Date() },
          OR: [{ endDate: null }, { endDate: { gt: new Date() } }],
        },
        select: { userId: true },
      });
      const ownerIds = new Set(owners.map((ownership: { userId: string }) => ownership.userId));
      residentIds = residentIds.filter((userId) => ownerIds.has(userId));
    }
    if (input.apartmentIds) {
      const residencies = await tx.residency.findMany({
        where: {
          apartmentId: { in: input.apartmentIds },
          OR: [{ endDate: null }, { endDate: { gt: new Date() } }],
          userId: { in: residentIds },
        },
        select: { userId: true },
      });
      const apartmentResidentIds = new Set(residencies.map((residency: { userId: string }) => residency.userId));
      residentIds = residentIds.filter((userId) => apartmentResidentIds.has(userId));
    }
    if (residentIds.length === 0) return { count: 0 };

    return tx.notification.createMany({
      data: residentIds.map((userId) => ({
        userId,
        workspaceId: input.workspaceId,
        title: input.title.trim(),
        message: input.message.trim(),
        type: input.notificationType.trim().toUpperCase(),
        isRead: false,
        dedupeKey: `bldg:${input.entityType.toLowerCase()}:${input.entityId}:${input.eventKey}:${userId}`,
      })),
      skipDuplicates: true,
    });
    } catch (error) {
      this.logger.warn(`Building notification dispatch failed for ${input.entityType}:${input.entityId}: ${error instanceof Error ? error.message : 'unknown error'}`);
      if (input.throwOnError) throw error;
      return { count: 0 };
    }
  }

  async createNotificationInTransaction(
    tx: Prisma.TransactionClient,
    userId: string,
    title: string,
    message: string,
    type: string,
    workspaceId?: string,
  ) {
    return tx.notification.create({
      data: {
        userId,
        title: title.trim(),
        message: message.trim(),
        type: type.trim().toUpperCase(),
        workspaceId: workspaceId || null,
        isRead: false,
      },
    });
  }

  /** Persist an in-app notification. Email and push dispatch are not implemented. */
  async createNotification(
    userId: string,
    title: string,
    message: string,
    type: string,
    workspaceId?: string,
  ) {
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

    return { notification };
  }

  /**
   * List paginated notifications for the authenticated user with optional read/workspace filters
   */
  async findAll(userId: string, query: QueryNotificationsDto) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const limit = query.limit && query.limit > 0 ? query.limit : 20;
    const skip = (page - 1) * limit;

    const where: any = { userId };

    await this.excludeProviderBuildingWorkspaces(userId, where);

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
    if (notification.workspaceId && await this.isBuildingProvider(userId, notification.workspaceId)) {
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

    await this.excludeProviderBuildingWorkspaces(userId, where);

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

    if (notification.workspaceId && await this.isBuildingProvider(userId, notification.workspaceId)) {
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

    await this.excludeProviderBuildingWorkspaces(userId, where);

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
      billReminders: settings?.billReminders ?? true,
      reminderNotifications: settings?.reminderNotifications ?? true,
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
        billReminders: dto.billReminders ?? true,
        reminderNotifications: dto.reminderNotifications ?? true,
      },
      update: {
        ...(dto.emailNotifications !== undefined
          ? { emailNotifications: dto.emailNotifications }
          : {}),
        ...(dto.pushNotifications !== undefined
          ? { pushNotifications: dto.pushNotifications }
          : {}),
        ...(dto.billReminders !== undefined
          ? { billReminders: dto.billReminders }
          : {}),
        ...(dto.reminderNotifications !== undefined
          ? { reminderNotifications: dto.reminderNotifications }
          : {}),
      },
    });

    return {
      emailNotifications: settings.emailNotifications,
      pushNotifications: settings.pushNotifications,
      billReminders: settings.billReminders,
      reminderNotifications: settings.reminderNotifications,
    };
  }

  private async getProviderBuildingWorkspaceIds(userId: string): Promise<string[]> {
    const memberships = await this.prisma.membership.findMany({
      where: { userId, status: 'ACTIVE', role: { name: { in: ['PROVIDER', 'Provider'] } } },
      select: { workspaceId: true },
    });
    return [...new Set(memberships.map((membership: { workspaceId: string }) => membership.workspaceId))];
  }

  private async excludeProviderBuildingWorkspaces(userId: string, where: Record<string, any>) {
    const workspaceIds = await this.getProviderBuildingWorkspaceIds(userId);
    if (!workspaceIds.length) return;
    where.AND = [...(where.AND ?? []), { OR: [{ workspaceId: null }, { workspaceId: { notIn: workspaceIds } }] }];
  }

  private async isBuildingProvider(userId: string, workspaceId: string) {
    return Boolean(await this.prisma.membership.findFirst({
      where: { userId, workspaceId, status: 'ACTIVE', role: { name: { in: ['PROVIDER', 'Provider'] } } },
      select: { id: true },
    }));
  }
}
