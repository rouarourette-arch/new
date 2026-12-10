import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import {
  ChoreFrequency,
  ChoreTemplateState,
} from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateChoreTemplateDto } from './dto/create-chore-template.dto.js';
import { ListChoreTemplatesDto } from './dto/list-chore-templates.dto.js';
import { UpdateChoreTemplateDto } from './dto/update-chore-template.dto.js';
import {
  parseChoreCalendarDate,
  validateChoreDateRange,
  validateChoreScheduleInput,
} from './chore-template-validation.js';

const templateInclude = {
  creator: { select: { id: true, fullName: true } },
  rotationMembers: {
    orderBy: { position: 'asc' as const },
    include: { user: { select: { id: true, fullName: true, avatar: true } } },
  },
  _count: { select: { occurrences: true } },
};

@Injectable()
export class ChoreTemplatesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(workspaceId: string, userId: string, dto: CreateChoreTemplateDto) {
    const creatorName = await this.assertOwnerOfLivingWorkspace(workspaceId, userId);
    const dates = this.validateCreate(dto);
    const rotationMemberUserIds = dto.rotationMemberUserIds ?? [];

    return this.prisma.$transaction(async (tx) => {
      await this.validateRotationMembers(tx, workspaceId, rotationMemberUserIds);
      const template = await tx.choreTemplate.create({
        data: {
          householdId: workspaceId,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          frequency: dto.frequency,
          customIntervalDays: dto.frequency === ChoreFrequency.CUSTOM
            ? dto.customIntervalDays!
            : null,
          startDate: dates.startDate,
          endDate: dates.endDate,
          dueOffsetDays: dto.dueOffsetDays ?? 0,
          creatorId: userId,
          creatorNameSnapshot: creatorName,
          state: rotationMemberUserIds.length > 0
            ? ChoreTemplateState.ACTIVE
            : ChoreTemplateState.PAUSED,
          nextRotationUserId: rotationMemberUserIds[0] ?? null,
          rotationMembers: {
            create: rotationMemberUserIds.map((memberId, position) => ({
              position: position + 1,
              user: { connect: { id: memberId } },
            })),
          },
        },
        include: templateInclude,
      });

      await tx.auditLog.create({
        data: {
          action: 'CHORE_TEMPLATE_CREATED',
          entityType: 'CHORE_TEMPLATE',
          entityId: template.id,
          userId,
          workspaceId,
        },
      });

      return template;
    });
  }

  async findAll(workspaceId: string, userId: string, filters: ListChoreTemplatesDto = {}) {
    await this.assertOwnerOfLivingWorkspace(workspaceId, userId);
    return this.prisma.choreTemplate.findMany({
      where: {
        householdId: workspaceId,
        ...(filters.state ? { state: filters.state } : {}),
        ...(filters.frequency ? { frequency: filters.frequency } : {}),
      },
      include: templateInclude,
      orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async findOne(workspaceId: string, userId: string, templateId: string) {
    await this.assertOwnerOfLivingWorkspace(workspaceId, userId);
    const template = await this.prisma.choreTemplate.findFirst({
      where: { id: templateId, householdId: workspaceId },
      include: templateInclude,
    });
    if (!template) throw new NotFoundException('Chore template not found');
    return template;
  }

  async update(
    workspaceId: string,
    userId: string,
    templateId: string,
    dto: UpdateChoreTemplateDto,
  ) {
    await this.assertOwnerOfLivingWorkspace(workspaceId, userId);
    const existing = await this.findTemplateRecord(workspaceId, templateId);
    if (existing.state === ChoreTemplateState.ARCHIVED) {
      throw new ConflictException('Archived chore templates cannot be updated');
    }

    if (dto.title !== undefined && dto.title.trim().length < 2) {
      throw new BadRequestException('Title must contain at least 2 characters');
    }
    if (Object.prototype.hasOwnProperty.call(dto, 'frequency') && !dto.frequency) {
      throw new BadRequestException('frequency is required when provided');
    }
    if (
      dto.dueOffsetDays !== undefined &&
      (!Number.isInteger(dto.dueOffsetDays) || dto.dueOffsetDays < 0)
    ) {
      throw new BadRequestException('dueOffsetDays must be a non-negative integer');
    }

    const nextFrequency = dto.frequency ?? existing.frequency;
    const intervalWasProvided = Object.prototype.hasOwnProperty.call(dto, 'customIntervalDays');
    let nextInterval: number | null = existing.customIntervalDays;
    if (nextFrequency === ChoreFrequency.CUSTOM) {
      if (intervalWasProvided) nextInterval = dto.customIntervalDays ?? null;
      if (!Number.isInteger(nextInterval) || (nextInterval ?? 0) <= 0) {
        throw new BadRequestException('CUSTOM recurrence requires a positive customIntervalDays value');
      }
    } else {
      if (intervalWasProvided && dto.customIntervalDays !== undefined) {
        throw new BadRequestException('customIntervalDays is only allowed for CUSTOM recurrence');
      }
      nextInterval = null;
    }

    const nextStartDate = dto.startDate !== undefined
      ? this.parseCalendarDate(dto.startDate, 'startDate')
      : existing.startDate;
    const nextEndDate = dto.endDate !== undefined
      ? (dto.endDate === null ? null : this.parseCalendarDate(dto.endDate, 'endDate'))
      : existing.endDate;
    this.validateDateRange(nextStartDate, nextEndDate);
    const scheduleChanged =
      nextFrequency !== existing.frequency ||
      nextInterval !== existing.customIntervalDays ||
      nextStartDate.getTime() !== existing.startDate.getTime() ||
      (nextEndDate?.getTime() ?? null) !== (existing.endDate?.getTime() ?? null) ||
      (dto.dueOffsetDays !== undefined && dto.dueOffsetDays !== existing.dueOffsetDays);

    const updated = await this.prisma.$transaction(async (tx) => {
      const template = await tx.choreTemplate.update({
        where: { id: templateId },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
          frequency: nextFrequency,
          customIntervalDays: nextInterval,
          ...(dto.startDate !== undefined ? { startDate: nextStartDate } : {}),
          ...(dto.endDate !== undefined ? { endDate: nextEndDate } : {}),
          ...(dto.dueOffsetDays !== undefined ? { dueOffsetDays: dto.dueOffsetDays } : {}),
          // Occurrences snapshot this revision so future generation can avoid
          // treating a changed recurrence configuration as the old schedule.
          ...(scheduleChanged ? { rotationVersion: { increment: 1 } } : {}),
        },
        include: templateInclude,
      });
      await tx.auditLog.create({
        data: {
          action: 'CHORE_TEMPLATE_UPDATED',
          entityType: 'CHORE_TEMPLATE',
          entityId: templateId,
          userId,
          workspaceId,
        },
      });
      return template;
    });
    return updated;
  }

  async pause(workspaceId: string, userId: string, templateId: string) {
    return this.changeState(workspaceId, userId, templateId, 'pause');
  }

  async resume(workspaceId: string, userId: string, templateId: string) {
    return this.changeState(workspaceId, userId, templateId, 'resume');
  }

  async archive(workspaceId: string, userId: string, templateId: string) {
    return this.changeState(workspaceId, userId, templateId, 'archive');
  }

  async getRotationMembers(workspaceId: string, userId: string, templateId: string) {
    await this.assertOwnerOfLivingWorkspace(workspaceId, userId);
    await this.findTemplateRecord(workspaceId, templateId);
    return this.loadRotationMembers(this.prisma, workspaceId, templateId);
  }

  async replaceRotationMembers(
    workspaceId: string,
    userId: string,
    templateId: string,
    memberIds: string[],
  ) {
    await this.assertOwnerOfLivingWorkspace(workspaceId, userId);
    if (!Array.isArray(memberIds)) {
      throw new BadRequestException('memberIds must be an array');
    }
    if (new Set(memberIds).size !== memberIds.length) {
      throw new BadRequestException('Duplicate rotation members are not allowed');
    }

    return this.prisma.$transaction(async (tx) => {
      // Serialize roster and lifecycle changes per template. The FK position
      // uniqueness is retained; deleting/recreating the ordered roster inside
      // this transaction avoids any temporary position collisions.
      const template = await this.lockTemplate(tx, workspaceId, templateId);
      if (template.state === ChoreTemplateState.ARCHIVED) {
        throw new ConflictException('Archived chore templates cannot have their rotation changed');
      }

      const currentRoster = await tx.choreRotationMember.findMany({
        where: { templateId },
        orderBy: { position: 'asc' },
        select: { userId: true, position: true },
      });

      // Validate the complete replacement before touching the current roster.
      await this.validateRotationMembers(tx, workspaceId, memberIds);

      const currentMemberIds = currentRoster.map((member) => member.userId);
      const orderedRosterChanged =
        currentMemberIds.length !== memberIds.length ||
        currentMemberIds.some((memberId, index) => memberId !== memberIds[index]);
      const positionsAreSequential = currentRoster.every(
        (member, index) => member.position === index + 1,
      );
      const rosterRowsNeedReplacement = orderedRosterChanged || !positionsAreSequential;

      if (rosterRowsNeedReplacement) {
        await tx.choreRotationMember.deleteMany({ where: { templateId } });
        if (memberIds.length > 0) {
          await tx.choreRotationMember.createMany({
            data: memberIds.map((memberId, index) => ({
              templateId,
              userId: memberId,
              position: index + 1,
            })),
          });
        }
      }

      const nextState = memberIds.length === 0
        ? ChoreTemplateState.PAUSED
        : template.state;
      const currentNextRotationUserId = template.nextRotationUserId ?? null;
      // Keep the next turn attached to the user's identity across reorder/add.
      // If that user was removed, restart from the first member in the new order.
      const nextRotationUserId = memberIds.length === 0
        ? null
        : currentNextRotationUserId && memberIds.includes(currentNextRotationUserId)
          ? currentNextRotationUserId
          : memberIds[0];
      const cursorChanged = nextRotationUserId !== currentNextRotationUserId;
      if (nextState !== template.state || orderedRosterChanged || cursorChanged) {
        await tx.choreTemplate.update({
          where: { id: templateId },
          data: {
            ...(nextState !== template.state ? { state: nextState } : {}),
            ...(orderedRosterChanged ? { rotationVersion: { increment: 1 } } : {}),
            ...(cursorChanged ? { nextRotationUserId } : {}),
          },
        });
      }

      await tx.auditLog.create({
        data: {
          action: 'CHORE_ROTATION_MEMBERS_REPLACED',
          entityType: 'CHORE_TEMPLATE',
          entityId: templateId,
          userId,
          workspaceId,
        },
      });

      return this.loadRotationMembers(tx, workspaceId, templateId);
    });
  }

  private async changeState(
    workspaceId: string,
    userId: string,
    templateId: string,
    action: 'pause' | 'resume' | 'archive',
  ) {
    await this.assertOwnerOfLivingWorkspace(workspaceId, userId);
    return this.prisma.$transaction(async (tx) => {
      const existing = await this.lockTemplate(tx, workspaceId, templateId);
      if (action === 'resume' && existing.state === ChoreTemplateState.ARCHIVED) {
        throw new ConflictException('Archived chore templates cannot be resumed');
      }
      if (action === 'pause' && existing.state === ChoreTemplateState.ARCHIVED) {
        throw new ConflictException('Archived chore templates cannot be paused');
      }

      const nextState = action === 'archive'
        ? ChoreTemplateState.ARCHIVED
        : action === 'pause'
          ? ChoreTemplateState.PAUSED
          : ChoreTemplateState.ACTIVE;

      if (existing.state === nextState) {
        const unchanged = await tx.choreTemplate.findFirst({
          where: { id: templateId, householdId: workspaceId },
          include: templateInclude,
        });
        if (!unchanged) throw new NotFoundException('Chore template not found');
        return unchanged;
      }

      let nextRotationUserId = existing.nextRotationUserId;
      if (action === 'resume') {
        const roster = await tx.choreRotationMember.findMany({
          where: { templateId, template: { householdId: workspaceId } },
          orderBy: { position: 'asc' },
          include: { user: { select: { id: true, isActive: true } } },
        });
        const eligibleRoster = await this.getEligibleRotationMembers(tx, workspaceId, roster);
        if (eligibleRoster.length === 0) {
          throw new BadRequestException(
            'Add at least one active, enabled Owner or Roommate to the rotation roster before resuming this template.',
          );
        }
        if (!eligibleRoster.some((member) => member.userId === nextRotationUserId)) {
          nextRotationUserId = eligibleRoster[0].userId;
        }
      }

      const template = await tx.choreTemplate.update({
        where: { id: templateId },
        data: {
          state: nextState,
          ...(nextRotationUserId !== existing.nextRotationUserId ? { nextRotationUserId } : {}),
        },
        include: templateInclude,
      });
      await tx.auditLog.create({
        data: {
          action: `CHORE_TEMPLATE_${action.toUpperCase()}D`,
          entityType: 'CHORE_TEMPLATE',
          entityId: templateId,
          userId,
          workspaceId,
        },
      });
      return template;
    });
  }

  private async assertOwnerOfLivingWorkspace(workspaceId: string, userId: string) {
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
      include: {
        workspace: { include: { household: true, building: true } },
        user: { select: { fullName: true, isActive: true } },
        role: { include: { permissions: { select: { code: true } } } },
      },
    });
    if (
      !membership ||
      membership.status !== 'ACTIVE' ||
      !membership.user.isActive ||
      membership.workspace.status !== 'ACTIVE'
    ) {
      throw new ForbiddenException('Active membership in this workspace is required');
    }
    if (!membership.workspace.household || membership.workspace.building) {
      throw new ForbiddenException('Recurring chore templates are available only in Living workspaces');
    }
    if (membership.role.name !== 'OWNER') {
      throw new ForbiddenException('Only household Owners can manage recurring chore templates');
    }
    const permissions = membership.role.permissions.map((permission) => permission.code);
    if (!permissions.includes('*') && !permissions.includes('tasks:create')) {
      throw new ForbiddenException('Missing required permission: tasks:create');
    }
    return membership.user.fullName;
  }

  private async validateRotationMembers(
    tx: Prisma.TransactionClient,
    workspaceId: string,
    userIds: string[],
  ) {
    if (userIds.length === 0) return;
    const activeMembers = await tx.membership.findMany({
      where: {
        workspaceId,
        userId: { in: userIds },
        status: 'ACTIVE',
        user: { isActive: true },
        role: { name: { in: ['OWNER', 'ROOMMATE'] } },
      },
      select: { userId: true },
    });
    if (activeMembers.length !== userIds.length) {
      throw new BadRequestException('Every rotation member must be an active OWNER or ROOMMATE in this Living household');
    }
  }

  private async getEligibleRotationMembers<T extends { userId: string; user: { isActive: boolean } }>(
    tx: Prisma.TransactionClient,
    workspaceId: string,
    rotationMembers: T[],
  ) {
    if (rotationMembers.length === 0) return [];
    const activeMembers = await tx.membership.findMany({
      where: {
        workspaceId,
        userId: { in: rotationMembers.map((member) => member.userId) },
        status: 'ACTIVE',
        user: { isActive: true },
        role: { name: { in: ['OWNER', 'ROOMMATE'] } },
      },
      select: { userId: true },
    });
    const activeMemberIds = new Set(activeMembers.map((member) => member.userId));
    return rotationMembers.filter(
      (member) => member.user.isActive && activeMemberIds.has(member.userId),
    );
  }

  private async lockTemplate(
    tx: Prisma.TransactionClient,
    workspaceId: string,
    templateId: string,
  ) {
    await tx.$queryRaw`
      SELECT "id"
      FROM "chore_templates"
      WHERE "id" = ${templateId}::uuid AND "householdId" = ${workspaceId}::uuid
      FOR UPDATE
    `;
    const template = await tx.choreTemplate.findFirst({
      where: { id: templateId, householdId: workspaceId },
    });
    if (!template) throw new NotFoundException('Chore template not found');
    return template;
  }

  private async loadRotationMembers(
    client: Pick<Prisma.TransactionClient, 'choreRotationMember' | 'membership'>,
    workspaceId: string,
    templateId: string,
  ) {
    const roster = await client.choreRotationMember.findMany({
      where: { templateId, template: { householdId: workspaceId } },
      orderBy: { position: 'asc' },
      include: { user: { select: { id: true, fullName: true, isActive: true } } },
    });
    const memberships = roster.length === 0
      ? []
      : await client.membership.findMany({
          where: {
            workspaceId,
            userId: { in: roster.map((member) => member.userId) },
          },
          select: {
            userId: true,
            status: true,
            role: { select: { name: true } },
          },
        });
    const membershipByUserId = new Map(memberships.map((membership) => [membership.userId, membership]));

    return roster.map((member) => {
      const membership = membershipByUserId.get(member.userId);
      return {
        memberId: member.userId,
        displayName: membership ? member.user.fullName : 'Unavailable member',
        role: membership?.role.name ?? null,
        position: member.position,
        active: membership?.status === 'ACTIVE' && member.user.isActive,
        enabled: member.user.isActive,
      };
    });
  }

  private validateCreate(dto: CreateChoreTemplateDto) {
    return validateChoreScheduleInput(dto);
  }

  private parseCalendarDate(value: string, field: string): Date {
    return parseChoreCalendarDate(value, field);
  }

  private validateDateRange(startDate: Date, endDate: Date | null) {
    validateChoreDateRange(startDate, endDate);
  }

  private async findTemplateRecord(workspaceId: string, templateId: string) {
    const template = await this.prisma.choreTemplate.findFirst({
      where: { id: templateId, householdId: workspaceId },
    });
    if (!template) throw new NotFoundException('Chore template not found');
    return template;
  }

}
