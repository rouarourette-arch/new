import { TasksService } from './tasks.service.js';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { TaskStatus } from '../../../../generated/prisma/client.js';

describe('TasksService (Multiple Assignees)', () => {
  let service: TasksService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      $transaction: vi.fn(async (cb) => cb(mockPrisma)),
      household: {
        findUnique: vi.fn(),
      },
      membership: {
        findMany: vi.fn(),
      },
      task: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      notification: {
        create: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
    };

    service = new TasksService(mockPrisma);
  });

  describe('create with multiple assignees', () => {
    it('creates a task with multiple active assignees and notifies each of them', async () => {
      mockPrisma.household.findUnique.mockResolvedValue({ workspaceId: 'hh-1' });
      // Both u1 and u2 are active members in hh-1
      mockPrisma.membership.findMany.mockResolvedValue([
        { userId: 'u1' },
        { userId: 'u2' },
      ]);
      mockPrisma.task.create.mockResolvedValue({
        id: 't-1',
        title: 'Deep clean living room',
        assignees: [
          { id: 'u1', fullName: 'Alice' },
          { id: 'u2', fullName: 'Bob' },
        ],
      });
      mockPrisma.notification.create.mockResolvedValue({});
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.create('hh-1', 'creator-id', {
        title: 'Deep clean living room',
        assignedUserIds: ['u1', 'u2'],
      }, ['tasks:assign']);

      expect(result.id).toBe('t-1');
      expect(mockPrisma.task.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            assignees: {
              connect: [{ id: 'u1' }, { id: 'u2' }],
            },
          }),
        }),
      );
      // Notified both u1 and u2
      expect(mockPrisma.notification.create).toHaveBeenCalledTimes(2);
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'u1',
            type: 'TASK_ASSIGNMENT',
          }),
        }),
      );
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'u2',
            type: 'TASK_ASSIGNMENT',
          }),
        }),
      );
      expect(mockPrisma.auditLog.create).toHaveBeenCalled();
    });

    it('creates an unassigned task when assignedUserIds is empty or omitted', async () => {
      mockPrisma.household.findUnique.mockResolvedValue({ workspaceId: 'hh-1' });
      mockPrisma.task.create.mockResolvedValue({
        id: 't-unassigned',
        title: 'Buy lightbulbs',
        assignees: [],
      });
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.create('hh-1', 'creator-id', {
        title: 'Buy lightbulbs',
        assignedUserIds: [],
      });

      expect(result.id).toBe('t-unassigned');
      expect(mockPrisma.task.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            assignees: undefined,
          }),
        }),
      );
      expect(mockPrisma.notification.create).not.toHaveBeenCalled();
    });

    it('rejects task creation if any assignee is an inactive member', async () => {
      mockPrisma.household.findUnique.mockResolvedValue({ workspaceId: 'hh-1' });
      // Only u1 is ACTIVE; u2 is inactive/suspended
      mockPrisma.membership.findMany.mockResolvedValue([{ userId: 'u1' }]);

      await expect(
        service.create('hh-1', 'creator-id', {
          title: 'Wash balcony',
          assignedUserIds: ['u1', 'u2'],
        }, ['tasks:assign']),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects task creation if assignee belongs to another workspace / is outsider', async () => {
      mockPrisma.household.findUnique.mockResolvedValue({ workspaceId: 'hh-1' });
      // Neither user is in this household
      mockPrisma.membership.findMany.mockResolvedValue([]);

      await expect(
        service.create('hh-1', 'creator-id', {
          title: 'Clean balcony',
          assignedUserIds: ['outsider-id'],
        }, ['tasks:assign']),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects assignment during task creation without tasks:assign', async () => {
      mockPrisma.household.findUnique.mockResolvedValue({ workspaceId: 'hh-1' });
      await expect(service.create('hh-1', 'creator-id', {
        title: 'Assigned task', assignedUserIds: ['u1'],
      }, ['tasks:create'])).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.task.create).not.toHaveBeenCalled();
    });
  });

  describe('update assignments', () => {
    it('atomically replaces assignees and notifies newly added members', async () => {
      mockPrisma.task.findFirst.mockResolvedValue({
        id: 't-1',
        title: 'Recycling duty',
        assignees: [{ id: 'u1' }], // currently assigned only to u1
      });
      // u1, u2, u3 are active members
      mockPrisma.membership.findMany.mockResolvedValue([
        { userId: 'u2' },
        { userId: 'u3' },
      ]);
      mockPrisma.task.update.mockResolvedValue({
        id: 't-1',
        title: 'Recycling duty',
        assignees: [{ id: 'u2' }, { id: 'u3' }],
      });
      mockPrisma.notification.create.mockResolvedValue({});
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.update('hh-1', 't-1', 'creator-id', {
        assignedUserIds: ['u2', 'u3'], // replacing u1 with u2 and u3
      }, ['tasks:assign']);

      expect(mockPrisma.task.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 't-1' },
          data: expect.objectContaining({
            assignees: {
              set: [{ id: 'u2' }, { id: 'u3' }],
            },
          }),
        }),
      );
      // Both u2 and u3 were newly added, so both should be notified
      expect(mockPrisma.notification.create).toHaveBeenCalledTimes(2);
    });

    it('atomically removes all assignees when assignedUserIds is empty array', async () => {
      mockPrisma.task.findFirst.mockResolvedValue({
        id: 't-1',
        title: 'Mop floor',
        assignees: [{ id: 'u1' }],
      });
      mockPrisma.task.update.mockResolvedValue({
        id: 't-1',
        title: 'Mop floor',
        assignees: [],
      });
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.update('hh-1', 't-1', 'creator-id', {
        assignedUserIds: [],
      }, ['tasks:assign']);

      expect(mockPrisma.task.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 't-1' },
          data: expect.objectContaining({
            assignees: {
              set: [],
            },
          }),
        }),
      );
      expect(mockPrisma.notification.create).not.toHaveBeenCalled();
    });

    it('rejects assignment changes without tasks:assign', async () => {
      mockPrisma.task.findFirst.mockResolvedValue({ id: 't-1', assignees: [{ id: 'u1' }] });
      await expect(service.update('hh-1', 't-1', 'roommate', {
        assignedUserIds: ['u2'],
      }, ['tasks:create', 'tasks:update_status'])).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.task.update).not.toHaveBeenCalled();
    });

    it('rejects status changes through general update without tasks:update_status', async () => {
      mockPrisma.task.findFirst.mockResolvedValue({ id: 't-1', assignees: [] });
      await expect(service.update('hh-1', 't-1', 'roommate', {
        status: TaskStatus.COMPLETED,
      }, ['tasks:create'])).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.task.update).not.toHaveBeenCalled();
    });

    it('allows roommate task-detail edits and authorized status changes', async () => {
      mockPrisma.task.findFirst.mockResolvedValue({ id: 't-1', assignees: [] });
      mockPrisma.task.update.mockResolvedValue({ id: 't-1', title: 'Updated', assignees: [] });
      mockPrisma.auditLog.create.mockResolvedValue({});
      await service.update('hh-1', 't-1', 'roommate', {
        title: 'Updated', status: TaskStatus.COMPLETED,
      }, ['tasks:create', 'tasks:update_status']);
      expect(mockPrisma.task.update).toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('filters tasks by assignedUserId using relation filter', async () => {
      mockPrisma.task.findMany.mockResolvedValue([
        { id: 't-1', title: 'Task 1', assignees: [{ id: 'u2' }] },
      ]);

      const result = await service.findAll('hh-1', { assignedUserId: 'u2' });
      expect(mockPrisma.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            householdId: 'hh-1',
            assignees: { some: { id: 'u2' } },
          }),
        }),
      );
      expect(result).toHaveLength(1);
    });
  });
});
