import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateTaskDto } from './dto/create-task.dto.js';
import { UpdateTaskDto } from './dto/update-task.dto.js';
import { ContributionActionType, TaskStatus } from '../../../../generated/prisma/client.js';
import { ContributionPointsService } from '../contribution-points/contribution-points.service.js';

@Injectable()
export class TasksService {
  private readonly pointsService: ContributionPointsService;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() contributionPoints?: ContributionPointsService,
  ) {
    this.pointsService = contributionPoints ?? new ContributionPointsService(prisma);
  }

  /**
   * Create a new household chore or task with multiple assignees
   */
  async create(
    householdId: string,
    currentUserId: string,
    dto: CreateTaskDto,
    permissions: readonly string[] = [],
  ) {
    const household = await this.prisma.household.findUnique({
      where: { workspaceId: householdId },
    });

    if (!household) {
      throw new NotFoundException(`Household ${householdId} not found`);
    }

    // Resolve assignees from array or single shorthand, removing duplicates
    const rawAssignees = [
      ...(dto.assignedUserIds || []),
      ...(dto.assignedUserId ? [dto.assignedUserId] : []),
    ];
    const targetAssigneeIds = Array.from(new Set(rawAssignees));

    // Creating a task does not implicitly grant assignment-management access.
    if (targetAssigneeIds.length > 0 && !this.hasPermission(permissions, 'tasks:assign')) {
      throw new ForbiddenException('Missing required permission: tasks:assign');
    }

    // Validate that ALL assignees are ACTIVE members of this household
    if (targetAssigneeIds.length > 0) {
      const activeMembers = await this.prisma.membership.findMany({
        where: {
          workspaceId: householdId,
          userId: { in: targetAssigneeIds },
          status: 'ACTIVE',
        },
        select: { userId: true },
      });

      if (activeMembers.length !== targetAssigneeIds.length) {
        throw new BadRequestException(
          'One or more assignees are not active members of this household',
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Create Task with assignees
      const task = await tx.task.create({
        data: {
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          priority: dto.priority || 'MEDIUM',
          status: dto.status || TaskStatus.TODO,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          householdId,
          creatorId: currentUserId,
          assignees: targetAssigneeIds.length > 0
            ? {
                connect: targetAssigneeIds.map((id) => ({ id })),
              }
            : undefined,
        },
        include: {
          creator: { select: { id: true, fullName: true, avatar: true } },
          assignees: { select: { id: true, fullName: true, email: true, avatar: true } },
        },
      });

      // 2. Notify every assigned member
      for (const assigneeId of targetAssigneeIds) {
        await tx.notification.create({
          data: {
            title: 'New Task Assignment',
            message: `You have been assigned to task: "${task.title}".`,
            type: 'TASK_ASSIGNMENT',
            userId: assigneeId,
            workspaceId: householdId,
          },
        });
      }

      // 3. Create AuditLog
      await tx.auditLog.create({
        data: {
          action: 'TASK_CREATED',
          entityType: 'TASK',
          entityId: task.id,
          userId: currentUserId,
          workspaceId: householdId,
        },
      });

      return task;
    });
  }

  /**
   * List tasks for household with optional filters
   */
  async findAll(
    householdId: string,
    filters?: { status?: TaskStatus; priority?: string; assignedUserId?: string },
  ) {
    return this.prisma.task.findMany({
      where: {
        householdId,
        ...(filters?.status ? { status: filters.status } : {}),
        ...(filters?.priority ? { priority: filters.priority } : {}),
        ...(filters?.assignedUserId
          ? { assignees: { some: { id: filters.assignedUserId } } }
          : {}),
      },
      include: {
        creator: { select: { id: true, fullName: true, avatar: true } },
        assignees: { select: { id: true, fullName: true, email: true, avatar: true } },
      },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }, { priority: 'desc' }],
    });
  }

  /**
   * Get single task details
   */
  async findOne(householdId: string, taskId: string) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, householdId },
      include: {
        creator: { select: { id: true, fullName: true, email: true, avatar: true } },
        assignees: { select: { id: true, fullName: true, email: true, avatar: true } },
      },
    });

    if (!task) {
      throw new NotFoundException(`Task ${taskId} not found`);
    }

    return task;
  }

  /**
   * Update task details, priorities, due dates, and atomical assignment replacement/removal
   */
  async update(
    householdId: string,
    taskId: string,
    currentUserId: string,
    dto: UpdateTaskDto,
    permissions: readonly string[] = [],
  ) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, householdId },
      include: { assignees: { select: { id: true } } },
    });

    if (!task) {
      throw new NotFoundException(`Task ${taskId} not found`);
    }

    // Check if assignees are being modified
    let newAssigneeIds: string[] | undefined;
    if (dto.assignedUserIds !== undefined) {
      newAssigneeIds = Array.from(new Set(dto.assignedUserIds));
    } else if (dto.assignedUserId !== undefined) {
      newAssigneeIds = dto.assignedUserId ? [dto.assignedUserId] : [];
    }

    if (
      dto.status !== undefined &&
      dto.status !== task.status &&
      !this.hasPermission(permissions, 'tasks:update_status')
    ) {
      throw new ForbiddenException('Missing required permission: tasks:update_status');
    }

    if (
      newAssigneeIds !== undefined &&
      !this.sameIds(task.assignees.map((assignee) => assignee.id), newAssigneeIds) &&
      !this.hasPermission(permissions, 'tasks:assign')
    ) {
      throw new ForbiddenException('Missing required permission: tasks:assign');
    }

    // Validate active membership for all new assignees
    if (newAssigneeIds && newAssigneeIds.length > 0) {
      const activeMembers = await this.prisma.membership.findMany({
        where: {
          workspaceId: householdId,
          userId: { in: newAssigneeIds },
          status: 'ACTIVE',
        },
        select: { userId: true },
      });

      if (activeMembers.length !== newAssigneeIds.length) {
        throw new BadRequestException(
          'One or more assignees are not active members of this household',
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      // Atomic assignment replacement or removal
      const updated = await tx.task.update({
        where: { id: taskId },
        data: {
          ...(dto.title ? { title: dto.title.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description?.trim() || null }
            : {}),
          ...(dto.priority ? { priority: dto.priority } : {}),
          ...(dto.status ? { status: dto.status } : {}),
          ...(dto.dueDate !== undefined
            ? { dueDate: dto.dueDate ? new Date(dto.dueDate) : null }
            : {}),
          ...(newAssigneeIds !== undefined
            ? {
                assignees: {
                  set: newAssigneeIds.map((id) => ({ id })),
                },
              }
            : {}),
        },
        include: {
          creator: { select: { id: true, fullName: true, avatar: true } },
          assignees: { select: { id: true, fullName: true, email: true, avatar: true } },
        },
      });

      // Notify any newly added assignees
      if (newAssigneeIds && newAssigneeIds.length > 0) {
        const oldAssigneeIds = new Set(task.assignees.map((a) => a.id));
        const newlyAdded = newAssigneeIds.filter((id) => !oldAssigneeIds.has(id));

        for (const assigneeId of newlyAdded) {
          await tx.notification.create({
            data: {
              title: 'Task Assignment Updated',
              message: `You have been assigned to task: "${updated.title}".`,
              type: 'TASK_ASSIGNMENT',
              userId: assigneeId,
              workspaceId: householdId,
            },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          action: 'TASK_UPDATED',
          entityType: 'TASK',
          entityId: taskId,
          userId: currentUserId,
          workspaceId: householdId,
        },
      });

      if (dto.status === TaskStatus.COMPLETED && task.status !== TaskStatus.COMPLETED) {
        await this.pointsService.awardContribution(
          {
            householdId,
            userId: currentUserId,
            actionType: ContributionActionType.TASK_COMPLETED,
            entityType: 'TASK',
            entityId: taskId,
            idempotencyKey: `TASK_COMPLETED:${taskId}`,
          },
          tx,
        );
      }

      return updated;
    });
  }

  /**
   * Update task progress status (e.g. mark COMPLETED)
   */
  async updateStatus(
    householdId: string,
    taskId: string,
    currentUserId: string,
    status: TaskStatus,
  ) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, householdId },
    });

    if (!task) {
      throw new NotFoundException(`Task ${taskId} not found`);
    }

    const updated = await this.prisma.task.update({
      where: { id: taskId },
      data: { status },
      include: {
        creator: { select: { id: true, fullName: true, avatar: true } },
        assignees: { select: { id: true, fullName: true, avatar: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: `TASK_STATUS_${status}`,
        entityType: 'TASK',
        entityId: taskId,
        userId: currentUserId,
        workspaceId: householdId,
      },
    });

    if (status === TaskStatus.COMPLETED && task.status !== TaskStatus.COMPLETED) {
      await this.pointsService.awardContribution({
        householdId,
        userId: currentUserId,
        actionType: ContributionActionType.TASK_COMPLETED,
        entityType: 'TASK',
        entityId: taskId,
        idempotencyKey: `TASK_COMPLETED:${taskId}`,
      });
    }

    return updated;
  }

  /**
   * Delete task
   */
  async delete(householdId: string, taskId: string, currentUserId: string) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, householdId },
    });

    if (!task) {
      throw new NotFoundException(`Task ${taskId} not found`);
    }

    await this.prisma.task.delete({
      where: { id: taskId },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'TASK_DELETED',
        entityType: 'TASK',
        entityId: taskId,
        userId: currentUserId,
        workspaceId: householdId,
      },
    });

    return { message: 'Task deleted successfully' };
  }

  private hasPermission(permissions: readonly string[], permission: string): boolean {
    return permissions.includes('*') || permissions.includes(permission);
  }

  private sameIds(left: readonly string[], right: readonly string[]): boolean {
    if (left.length !== right.length) return false;
    const leftSet = new Set(left);
    return right.every((id) => leftSet.has(id));
  }
}
