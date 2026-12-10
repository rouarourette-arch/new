import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateOnboardingItemDto, UpdateOnboardingItemDto } from './dto/onboarding.dto.js';
import { ContributionActionType } from '../../../../generated/prisma/client.js';
import { ContributionPointsService } from '../contribution-points/contribution-points.service.js';

@Injectable()
export class OnboardingService {
  private readonly pointsService: ContributionPointsService;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() contributionPoints?: ContributionPointsService,
  ) {
    this.pointsService = contributionPoints ?? new ContributionPointsService(prisma);
  }

  async create(householdId: string, dto: CreateOnboardingItemDto, userId: string) {
    const item = await this.prisma.onboardingItem.create({
      data: {
        householdId,
        roommateName: dto.roommateName.trim(),
        email: dto.email.trim().toLowerCase(),
        roomOrUnit: dto.roomOrUnit.trim(),
        moveInDate: dto.moveInDate ? new Date(dto.moveInDate) : null,
        assignedKeys: dto.assignedKeys?.trim() || null,
        notes: dto.notes?.trim() || null,
        assignedToId: dto.assignedToId || null,
      },
      include: {
        assignedTo: { select: { id: true, fullName: true, avatar: true } },
        completedBy: { select: { id: true, fullName: true, avatar: true } },
      },
    });

    await this.prisma.auditLog.create({ data: { action: 'ROOMMATE_ONBOARDING_CREATED', entityType: 'ONBOARDING_ITEM', entityId: item.id, userId, workspaceId: householdId } });

    return item;
  }

  async findAll(householdId: string) {
    return this.prisma.onboardingItem.findMany({
      where: { householdId },
      orderBy: { createdAt: 'desc' },
      include: {
        assignedTo: { select: { id: true, fullName: true, avatar: true } },
        completedBy: { select: { id: true, fullName: true, avatar: true } },
      },
    });
  }

  async findOne(householdId: string, id: string) {
    const item = await this.prisma.onboardingItem.findFirst({
      where: { id, householdId },
      include: {
        assignedTo: { select: { id: true, fullName: true, avatar: true } },
        completedBy: { select: { id: true, fullName: true, avatar: true } },
      },
    });

    if (!item) {
      throw new NotFoundException(`Onboarding item ${id} not found in this household`);
    }

    return item;
  }

  async update(householdId: string, id: string, dto: UpdateOnboardingItemDto, currentUserId?: string) {
    const existing = await this.findOne(householdId, id);

    let completedAt = existing.completedAt;
    let completedById = existing.completedById;

    if (dto.checklistStatus === 'COMPLETED' && existing.checklistStatus !== 'COMPLETED') {
      completedAt = new Date();
      completedById = currentUserId || null;
    } else if (dto.checklistStatus === 'IN_PROGRESS') {
      completedAt = null;
      completedById = null;
    }

    const updated = await this.prisma.onboardingItem.update({
      where: { id },
      data: {
        ...(dto.roommateName !== undefined && { roommateName: dto.roommateName.trim() }),
        ...(dto.email !== undefined && { email: dto.email.trim().toLowerCase() }),
        ...(dto.roomOrUnit !== undefined && { roomOrUnit: dto.roomOrUnit.trim() }),
        ...(dto.moveInDate !== undefined && {
          moveInDate: dto.moveInDate ? new Date(dto.moveInDate) : null,
        }),
        ...(dto.assignedKeys !== undefined && { assignedKeys: dto.assignedKeys.trim() }),
        ...(dto.notes !== undefined && { notes: dto.notes.trim() }),
        ...(dto.checklistStatus !== undefined && { checklistStatus: dto.checklistStatus }),
        ...(dto.assignedToId !== undefined && { assignedToId: dto.assignedToId }),
        completedAt,
        completedById,
      },
      include: {
        assignedTo: { select: { id: true, fullName: true, avatar: true } },
        completedBy: { select: { id: true, fullName: true, avatar: true } },
      },
    });
    if (currentUserId) await this.prisma.auditLog.create({ data: { action: dto.checklistStatus === 'COMPLETED' ? 'ROOMMATE_ONBOARDING_COMPLETED' : 'ROOMMATE_ONBOARDING_UPDATED', entityType: 'ONBOARDING_ITEM', entityId: id, userId: currentUserId, workspaceId: householdId } });
    if (dto.checklistStatus === 'COMPLETED' && existing.checklistStatus !== 'COMPLETED' && currentUserId) {
      await this.pointsService.awardContribution({
        householdId,
        userId: currentUserId,
        actionType: ContributionActionType.ONBOARDING_ITEM_COMPLETED,
        entityType: 'ONBOARDING_ITEM',
        entityId: id,
        idempotencyKey: `ONBOARDING_COMPLETED:${id}`,
      });
    }
    return updated;
  }

  async toggleStatus(householdId: string, id: string, currentUserId?: string) {
    const existing = await this.findOne(householdId, id);
    const newStatus = existing.checklistStatus === 'COMPLETED' ? 'IN_PROGRESS' : 'COMPLETED';

    return this.update(
      householdId,
      id,
      { checklistStatus: newStatus },
      currentUserId,
    );
  }

  async delete(householdId: string, id: string, userId: string) {
    await this.findOne(householdId, id);
    await this.prisma.onboardingItem.delete({ where: { id } });
    await this.prisma.auditLog.create({ data: { action: 'ROOMMATE_ONBOARDING_DELETED', entityType: 'ONBOARDING_ITEM', entityId: id, userId, workspaceId: householdId } });
    return { success: true, message: `Onboarding item ${id} removed` };
  }
}
