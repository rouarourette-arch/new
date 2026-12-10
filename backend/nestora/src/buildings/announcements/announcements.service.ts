import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { CreateAnnouncementDto, UpdateAnnouncementDto } from './dto/announcement.dto.js';

type AnnouncementAudience = 'ALL_RESIDENTS' | 'OWNERS_ONLY' | 'BOARD_ONLY';
type AnnouncementRole = 'OWNER' | 'MANAGER' | 'RESIDENT';

@Injectable()
export class AnnouncementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private normalizeAudience(value?: string): AnnouncementAudience {
    const audience = value?.toUpperCase() ?? 'ALL_RESIDENTS';
    if (!['ALL_RESIDENTS', 'OWNERS_ONLY', 'BOARD_ONLY'].includes(audience)) {
      throw new BadRequestException('Invalid announcement audience');
    }
    return audience as AnnouncementAudience;
  }

  private async isOwner(buildingId: string, userId: string, at = new Date()) {
    return Boolean(await this.prisma.apartmentOwnership.findFirst({
      where: {
        userId,
        startDate: { lte: at },
        OR: [{ endDate: null }, { endDate: { gte: at } }],
        apartment: { buildingId },
      },
      select: { id: true },
    }));
  }

  private async eligibleResidents(buildingId: string, audience: AnnouncementAudience, at = new Date()) {
    if (audience === 'BOARD_ONLY') return [] as Array<{ userId: string; name: string }>;
    const memberships = await this.prisma.membership.findMany({
      where: { workspaceId: buildingId, status: 'ACTIVE', role: { name: { in: ['RESIDENT', 'Resident'] } } },
      select: { userId: true, user: { select: { fullName: true } } },
      orderBy: { user: { fullName: 'asc' } },
    });
    let residents = memberships.map((member: any) => ({ userId: member.userId, name: member.user.fullName }));
    if (audience === 'OWNERS_ONLY') {
      const owners = await this.prisma.apartmentOwnership.findMany({
        where: {
          userId: { in: residents.map((resident) => resident.userId) },
          startDate: { lte: at },
          OR: [{ endDate: null }, { endDate: { gte: at } }],
          apartment: { buildingId },
        },
        select: { userId: true },
      });
      const ownerIds = new Set(owners.map((owner: { userId: string }) => owner.userId));
      residents = residents.filter((resident) => ownerIds.has(resident.userId));
    }
    return residents;
  }

  private async assertResidentAudienceAccess(buildingId: string, announcement: { targetAudience: string }, role: string | undefined, userId: string) {
    if (role?.toUpperCase() !== 'RESIDENT') return;
    const audience = this.normalizeAudience(announcement.targetAudience);
    if (audience === 'BOARD_ONLY' || (audience === 'OWNERS_ONLY' && !(await this.isOwner(buildingId, userId)))) {
      throw new NotFoundException('Announcement not found');
    }
  }

  private async withAudienceState<T extends { id: string; targetAudience: string; acknowledgements?: Array<{ userId: string; acknowledgedAt: Date; user?: { fullName: string } }> }>(
    buildingId: string,
    announcement: T,
    role: string | undefined,
    userId: string,
  ) {
    const audience = this.normalizeAudience(announcement.targetAudience);
    const eligible = await this.eligibleResidents(buildingId, audience);
    const ackByUser = new Map((announcement.acknowledgements ?? []).map((ack) => [ack.userId, ack]));
    const acknowledgedResidents = eligible.filter((resident) => ackByUser.has(resident.userId)).map((resident) => resident.name);
    const unacknowledgedResidents = eligible.filter((resident) => !ackByUser.has(resident.userId)).map((resident) => resident.name);
    const isManagement = ['OWNER', 'MANAGER'].includes(role?.toUpperCase() ?? '');
    const { acknowledgements: _acknowledgements, ...visibleAnnouncement } = announcement;
    return {
      ...visibleAnnouncement,
      isAcknowledged: ackByUser.has(userId),
      eligibleResidentCount: eligible.length,
      acknowledgedCount: acknowledgedResidents.length,
      unacknowledgedCount: unacknowledgedResidents.length,
      ...(isManagement ? { acknowledgedResidents, unacknowledgedResidents } : {}),
    };
  }

  private async announcementInclude() {
    return {
      creator: { select: { id: true, fullName: true } },
      acknowledgements: { select: { userId: true, acknowledgedAt: true, user: { select: { fullName: true } } } },
    };
  }

  async create(buildingId: string, userId: string, dto: CreateAnnouncementDto) {
    const publishedAt = dto.publishedAt ? new Date(dto.publishedAt) : new Date();
    if (publishedAt.getTime() > Date.now()) {
      throw new BadRequestException('Future announcement dates are not supported; announcements publish immediately.');
    }
    const audience = this.normalizeAudience(dto.targetAudience);
    return this.prisma.$transaction(async (tx) => {
      const announcement = await tx.announcement.create({
        data: {
          title: dto.title.trim(), content: dto.content.trim(),
          category: dto.category ?? 'General Notice', targetAudience: audience,
          isPinned: dto.pinned ?? dto.isPinned ?? false, publishedAt, buildingId, creatorId: userId,
        },
        include: { creator: { select: { id: true, fullName: true } }, acknowledgements: true },
      });
      await tx.auditLog.create({ data: { action: 'ANNOUNCEMENT_CREATED', entityType: 'ANNOUNCEMENT', entityId: announcement.id, userId, workspaceId: buildingId } });
      if (audience !== 'BOARD_ONLY') {
        await this.notifications.notifyBuildingResidents(tx, {
          workspaceId: buildingId, actorId: userId, entityType: 'ANNOUNCEMENT', entityId: announcement.id,
          eventKey: 'published', title: `New announcement: ${announcement.title}`,
          message: 'Open the Announcements Board to read this update.', notificationType: 'BUILDING_ANNOUNCEMENT',
          ownersOnly: audience === 'OWNERS_ONLY', throwOnError: true,
        });
      }
      return announcement;
    });
  }

  async findAll(buildingId: string, archived = false, role?: string, userId = '') {
    const where: any = { buildingId, publishedAt: { lte: new Date() }, archivedAt: archived ? { not: null } : null };
    if (role?.toUpperCase() === 'RESIDENT') {
      const ownsApartment = await this.isOwner(buildingId, userId);
      where.targetAudience = ownsApartment ? { in: ['ALL_RESIDENTS', 'OWNERS_ONLY'] } : 'ALL_RESIDENTS';
    }
    const announcements = await this.prisma.announcement.findMany({
      where, include: await this.announcementInclude(), orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
    });
    return Promise.all(announcements.map((announcement: any) => this.withAudienceState(buildingId, announcement, role, userId)));
  }

  async findOne(buildingId: string, announcementId: string, role?: string, userId = '') {
    const where: any = { id: announcementId, buildingId, publishedAt: { lte: new Date() }, archivedAt: null };
    if (role?.toUpperCase() === 'RESIDENT') {
      const ownsApartment = await this.isOwner(buildingId, userId);
      where.targetAudience = ownsApartment ? { in: ['ALL_RESIDENTS', 'OWNERS_ONLY'] } : 'ALL_RESIDENTS';
    }
    const announcement = await this.prisma.announcement.findFirst({ where, include: await this.announcementInclude() });
    if (!announcement) throw new NotFoundException(`Announcement ${announcementId} not found`);
    return this.withAudienceState(buildingId, announcement as any, role, userId);
  }

  async acknowledge(buildingId: string, announcementId: string, userId: string, role: string) {
    if (role.toUpperCase() !== 'RESIDENT') throw new ForbiddenException('Only residents can acknowledge announcements');
    const announcement = await this.prisma.announcement.findFirst({
      where: { id: announcementId, buildingId, archivedAt: null, publishedAt: { lte: new Date() } },
      select: { id: true, targetAudience: true },
    });
    if (!announcement) throw new NotFoundException(`Announcement ${announcementId} not found`);
    await this.assertResidentAudienceAccess(buildingId, announcement, role, userId);
    const acknowledgement = await this.prisma.announcementAcknowledgement.upsert({
      where: { announcementId_userId: { announcementId, userId } },
      create: { announcementId, userId },
      update: {},
    });
    return { acknowledgement, isAcknowledged: true };
  }

  async update(buildingId: string, announcementId: string, userId: string, dto: UpdateAnnouncementDto) {
    const announcement = await this.prisma.announcement.findFirst({ where: { id: announcementId, buildingId, archivedAt: null } });
    if (!announcement) throw new NotFoundException(`Announcement ${announcementId} not found`);
    if (dto.targetAudience !== undefined) this.normalizeAudience(dto.targetAudience);
    const updated = await this.prisma.announcement.update({
      where: { id: announcementId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.content !== undefined ? { content: dto.content.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.targetAudience !== undefined ? { targetAudience: dto.targetAudience } : {}),
        ...((dto.pinned !== undefined || dto.isPinned !== undefined) ? { isPinned: dto.pinned ?? dto.isPinned } : {}),
      },
      include: await this.announcementInclude(),
    });
    await this.prisma.auditLog.create({ data: { action: 'ANNOUNCEMENT_UPDATED', entityType: 'ANNOUNCEMENT', entityId: announcementId, userId, workspaceId: buildingId } });
    return updated;
  }

  async delete(buildingId: string, announcementId: string, userId: string) {
    const announcement = await this.prisma.announcement.findFirst({ where: { id: announcementId, buildingId, archivedAt: null } });
    if (!announcement) throw new NotFoundException(`Announcement ${announcementId} not found`);
    await this.prisma.announcement.update({ where: { id: announcementId }, data: { archivedAt: new Date() } });
    await this.prisma.auditLog.create({ data: { action: 'ANNOUNCEMENT_DELETED', entityType: 'ANNOUNCEMENT', entityId: announcementId, userId, workspaceId: buildingId } });
    return { message: 'Announcement deleted successfully' };
  }

  async archive(buildingId: string, announcementId: string, userId: string) {
    const announcement = await this.prisma.announcement.findFirst({ where: { id: announcementId, buildingId, archivedAt: null } });
    if (!announcement) throw new NotFoundException(`Announcement ${announcementId} not found`);
    const archived = await this.prisma.announcement.update({ where: { id: announcementId }, data: { archivedAt: new Date() } });
    await this.prisma.auditLog.create({ data: { action: 'ANNOUNCEMENT_ARCHIVED', entityType: 'ANNOUNCEMENT', entityId: announcementId, userId, workspaceId: buildingId } });
    return archived;
  }

  async restore(buildingId: string, announcementId: string, userId: string) {
    const announcement = await this.prisma.announcement.findFirst({ where: { id: announcementId, buildingId, archivedAt: { not: null } } });
    if (!announcement) throw new NotFoundException(`Archived announcement ${announcementId} not found`);
    const restored = await this.prisma.announcement.update({ where: { id: announcementId }, data: { archivedAt: null } });
    await this.prisma.auditLog.create({ data: { action: 'ANNOUNCEMENT_RESTORED', entityType: 'ANNOUNCEMENT', entityId: announcementId, userId, workspaceId: buildingId } });
    return restored;
  }
}
