import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { ChoreOccurrenceEventType, ContributionActionType, TaskStatus } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ListChoreOccurrencesDto } from './dto/list-chore-occurrences.dto.js';
import { ContributionPointsService } from '../contribution-points/contribution-points.service.js';

const occurrenceInclude = {
  template: { select: { id: true, title: true, frequency: true } },
  assignedUser: { select: { id: true, fullName: true, avatar: true } },
  completedBy: { select: { id: true, fullName: true, avatar: true } },
  cancelledBy: { select: { id: true, fullName: true, avatar: true } },
  events: {
    orderBy: { createdAt: 'asc' as const },
    include: { actor: { select: { id: true, fullName: true, avatar: true } } },
  },
};

@Injectable()
export class ChoreOccurrencesService {
  private readonly pointsService: ContributionPointsService;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() contributionPoints?: ContributionPointsService,
  ) {
    this.pointsService = contributionPoints ?? new ContributionPointsService(prisma);
  }

  async findAll(workspaceId: string, userId: string, filters: ListChoreOccurrencesDto) {
    await this.assertLivingMember(workspaceId, userId, 'expenses:view');
    if (filters.fromDate && filters.toDate && filters.fromDate > filters.toDate) {
      throw new BadRequestException('fromDate must be on or before toDate');
    }

    const where: Prisma.ChoreOccurrenceWhereInput = {
      householdId: workspaceId,
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.assignedUserId ? { assignedUserId: filters.assignedUserId } : {}),
      ...(filters.templateId ? { templateId: filters.templateId } : {}),
      ...(filters.fromDate || filters.toDate
        ? {
            scheduledDate: {
              ...(filters.fromDate ? { gte: new Date(`${filters.fromDate}T00:00:00.000Z`) } : {}),
              ...(filters.toDate ? { lte: new Date(`${filters.toDate}T00:00:00.000Z`) } : {}),
            },
          }
        : {}),
    };
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 50;
    const [total, occurrences] = await Promise.all([
      this.prisma.choreOccurrence.count({ where }),
      this.prisma.choreOccurrence.findMany({
        where,
        include: occurrenceInclude,
        orderBy: [{ scheduledDate: 'desc' }, { sequence: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      occurrences,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async complete(workspaceId: string, occurrenceId: string, userId: string) {
    const membership = await this.assertLivingMember(workspaceId, userId, 'tasks:update_status');
    if (!['OWNER', 'ROOMMATE'].includes(membership.role.name)) {
      throw new ForbiddenException('Only household Owners and Roommates can complete chores');
    }

    return this.prisma.$transaction(async (tx) => {
      await this.lockOccurrence(tx, workspaceId, occurrenceId);
      const occurrence = await tx.choreOccurrence.findFirst({
        where: { id: occurrenceId, householdId: workspaceId },
        include: occurrenceInclude,
      });
      if (!occurrence) throw new NotFoundException('Chore occurrence not found');
      this.assertOpenOccurrence(occurrence.status);
      if (membership.role.name === 'ROOMMATE' && occurrence.assignedUserId !== userId) {
        throw new ForbiddenException('Roommates can complete only chores assigned to them');
      }

      const completedAt = new Date();
      const updated = await tx.choreOccurrence.update({
        where: { id: occurrenceId },
        data: {
          status: TaskStatus.COMPLETED,
          completedAt,
          completedById: userId,
          completedByNameSnapshot: membership.user.fullName,
        },
        include: occurrenceInclude,
      });
      const event = await tx.choreOccurrenceEvent.create({
        data: {
          occurrenceId,
          actorId: userId,
          actorNameSnapshot: membership.user.fullName,
          eventType: ChoreOccurrenceEventType.COMPLETED,
          previousStatus: occurrence.status,
          newStatus: TaskStatus.COMPLETED,
          previousAssigneeId: occurrence.assignedUserId,
          previousAssigneeName: occurrence.assignedUserNameSnapshot,
          newAssigneeId: occurrence.assignedUserId,
          newAssigneeName: occurrence.assignedUserNameSnapshot,
          idempotencyKey: 'lifecycle:completed',
          createdAt: completedAt,
        },
      });
      await tx.auditLog.create({ data: { action: 'CHORE_OCCURRENCE_COMPLETED', entityType: 'CHORE_OCCURRENCE', entityId: occurrenceId, userId, workspaceId } });
      await this.pointsService.awardContribution(
        {
          householdId: workspaceId,
          userId,
          actionType: ContributionActionType.CHORE_COMPLETED,
          entityType: 'CHORE_OCCURRENCE',
          entityId: occurrenceId,
          idempotencyKey: `CHORE_COMPLETED:${occurrenceId}`,
        },
        tx,
      );
      return { ...updated, events: [...updated.events, event] };
    });
  }

  async cancel(workspaceId: string, occurrenceId: string, userId: string, reason?: string) {
    const membership = await this.assertLivingMember(workspaceId, userId, 'tasks:update_status');
    if (membership.role.name !== 'OWNER') {
      throw new ForbiddenException('Only household Owners can cancel chore occurrences');
    }

    return this.prisma.$transaction(async (tx) => {
      await this.lockOccurrence(tx, workspaceId, occurrenceId);
      const occurrence = await tx.choreOccurrence.findFirst({
        where: { id: occurrenceId, householdId: workspaceId },
        include: occurrenceInclude,
      });
      if (!occurrence) throw new NotFoundException('Chore occurrence not found');
      this.assertOpenOccurrence(occurrence.status);

      const cancelledAt = new Date();
      const cancellationReason = reason?.trim() || null;
      const updated = await tx.choreOccurrence.update({
        where: { id: occurrenceId },
        data: {
          status: TaskStatus.CANCELLED,
          cancelledAt,
          cancelledById: userId,
          cancelledByNameSnapshot: membership.user.fullName,
          cancellationReason,
        },
        include: occurrenceInclude,
      });
      const event = await tx.choreOccurrenceEvent.create({
        data: {
          occurrenceId,
          actorId: userId,
          actorNameSnapshot: membership.user.fullName,
          eventType: ChoreOccurrenceEventType.CANCELLED,
          previousStatus: occurrence.status,
          newStatus: TaskStatus.CANCELLED,
          previousAssigneeId: occurrence.assignedUserId,
          previousAssigneeName: occurrence.assignedUserNameSnapshot,
          newAssigneeId: occurrence.assignedUserId,
          newAssigneeName: occurrence.assignedUserNameSnapshot,
          note: cancellationReason,
          idempotencyKey: 'lifecycle:cancelled',
          createdAt: cancelledAt,
        },
      });
      await tx.auditLog.create({ data: { action: 'CHORE_OCCURRENCE_CANCELLED', entityType: 'CHORE_OCCURRENCE', entityId: occurrenceId, userId, workspaceId } });
      return { ...updated, events: [...updated.events, event] };
    });
  }

  private async assertLivingMember(workspaceId: string, userId: string, permission: string) {
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
      include: {
        workspace: { include: { household: true, building: true } },
        user: { select: { id: true, fullName: true, isActive: true } },
        role: { include: { permissions: { select: { code: true } } } },
      },
    });
    if (
      !membership || membership.status !== 'ACTIVE' || !membership.user.isActive ||
      membership.workspace.status !== 'ACTIVE'
    ) {
      throw new ForbiddenException('Active membership in this workspace is required');
    }
    if (!membership.workspace.household || membership.workspace.building) {
      throw new ForbiddenException('Chore occurrences are available only in Living workspaces');
    }
    if (membership.role.name === 'PROVIDER') {
      throw new ForbiddenException('Providers cannot access chore occurrences');
    }
    const permissions = membership.role.permissions.map((entry) => entry.code);
    if (!permissions.includes('*') && !permissions.includes(permission)) {
      throw new ForbiddenException(`Missing required permission: ${permission}`);
    }
    return membership;
  }

  private assertOpenOccurrence(status: TaskStatus) {
    if (status === TaskStatus.COMPLETED) {
      throw new ConflictException('Completed chore occurrences cannot be changed');
    }
    if (status === TaskStatus.CANCELLED) {
      throw new ConflictException('Cancelled chore occurrences cannot be changed');
    }
    if (status !== TaskStatus.TODO && status !== TaskStatus.IN_PROGRESS) {
      throw new ConflictException('Chore occurrence is not in an open state');
    }
  }

  private async lockOccurrence(tx: Prisma.TransactionClient, workspaceId: string, occurrenceId: string) {
    await tx.$queryRaw`
      SELECT "id"
      FROM "chore_occurrences"
      WHERE "id" = ${occurrenceId}::uuid AND "householdId" = ${workspaceId}::uuid
      FOR UPDATE
    `;
  }
}
