import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateAnnouncementDto, UpdateAnnouncementDto } from './dto/announcement.dto.js';

@Injectable()
export class AnnouncementsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    buildingId: string,
    userId: string,
    dto: CreateAnnouncementDto,
  ) {
    const publishedAt = dto.publishedAt ? new Date(dto.publishedAt) : new Date();

    const announcement = await this.prisma.announcement.create({
      data: {
        title: dto.title.trim(),
        content: dto.content.trim(),
        publishedAt,
        buildingId,
        creatorId: userId,
      },
      include: {
        creator: { select: { id: true, fullName: true, email: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'ANNOUNCEMENT_CREATED',
        entityType: 'ANNOUNCEMENT',
        entityId: announcement.id,
        userId,
        workspaceId: buildingId,
      },
    });

    // Notify other active members of the building workspace
    try {
      const otherMembers = await this.prisma.membership.findMany({
        where: {
          workspaceId: buildingId,
          userId: { not: userId },
          status: 'ACTIVE',
        },
        select: { userId: true },
      });

      if (otherMembers.length > 0) {
        await this.prisma.notification.createMany({
          data: otherMembers.map((m) => ({
            userId: m.userId,
            workspaceId: buildingId,
            title: `New Announcement: ${announcement.title}`,
            message: announcement.content.slice(0, 150),
            type: 'ANNOUNCEMENT',
          })),
        });
      }
    } catch (err) {
      // Non-blocking notification dispatch
    }

    return announcement;
  }

  async findAll(buildingId: string) {
    return this.prisma.announcement.findMany({
      where: { buildingId },
      include: {
        creator: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { publishedAt: 'desc' },
    });
  }

  async findOne(buildingId: string, announcementId: string) {
    const announcement = await this.prisma.announcement.findFirst({
      where: { id: announcementId, buildingId },
      include: {
        creator: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (!announcement) {
      throw new NotFoundException(`Announcement ${announcementId} not found`);
    }

    return announcement;
  }

  async update(
    buildingId: string,
    announcementId: string,
    userId: string,
    dto: UpdateAnnouncementDto,
  ) {
    const announcement = await this.prisma.announcement.findFirst({
      where: { id: announcementId, buildingId },
    });

    if (!announcement) {
      throw new NotFoundException(`Announcement ${announcementId} not found`);
    }

    const updated = await this.prisma.announcement.update({
      where: { id: announcementId },
      data: {
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.content ? { content: dto.content.trim() } : {}),
      },
      include: {
        creator: { select: { id: true, fullName: true, email: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'ANNOUNCEMENT_UPDATED',
        entityType: 'ANNOUNCEMENT',
        entityId: announcementId,
        userId,
        workspaceId: buildingId,
      },
    });

    return updated;
  }

  async delete(buildingId: string, announcementId: string, userId: string) {
    const announcement = await this.prisma.announcement.findFirst({
      where: { id: announcementId, buildingId },
    });

    if (!announcement) {
      throw new NotFoundException(`Announcement ${announcementId} not found`);
    }

    await this.prisma.announcement.delete({
      where: { id: announcementId },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'ANNOUNCEMENT_DELETED',
        entityType: 'ANNOUNCEMENT',
        entityId: announcementId,
        userId,
        workspaceId: buildingId,
      },
    });

    return { message: 'Announcement deleted successfully' };
  }
}

