import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ChoreOccurrenceEventType, TaskStatus } from '../../../../generated/prisma/client.js';
import { ChoreOccurrencesService } from './chore-occurrences.service.js';

describe('ChoreOccurrencesService', () => {
  let service: ChoreOccurrencesService;
  let prisma: any;
  let membership: any;
  let occurrence: any;
  let events: any[];

  const ownerMembership = () => ({
    status: 'ACTIVE',
    workspace: {
      status: 'ACTIVE',
      household: { workspaceId: 'living-1' },
      building: null,
    },
    user: { id: 'owner-1', fullName: 'Owner One', isActive: true },
    role: { name: 'OWNER', permissions: [{ code: 'expenses:view' }, { code: 'tasks:update_status' }] },
  });

  const baseOccurrence = () => ({
    id: 'occurrence-1',
    householdId: 'living-1',
    templateId: 'template-1',
    sequence: 7,
    scheduledDate: new Date('2026-12-01T00:00:00.000Z'),
    dueDate: new Date('2026-12-02T00:00:00.000Z'),
    dueAt: new Date('2026-12-02T22:59:59.999Z'),
    status: TaskStatus.TODO,
    assignedUserId: 'roommate-1',
    assignedUserNameSnapshot: 'Roommate One',
    completedAt: null,
    completedById: null,
    completedByNameSnapshot: null,
    cancelledAt: null,
    cancelledById: null,
    cancelledByNameSnapshot: null,
    cancellationReason: null,
    template: { id: 'template-1', title: 'Clean kitchen', frequency: 'DAILY' },
    assignedUser: { id: 'roommate-1', fullName: 'Roommate One', avatar: null },
    completedBy: null,
    cancelledBy: null,
    events: [],
  });

  beforeEach(() => {
    membership = ownerMembership();
    occurrence = baseOccurrence();
    events = [];
    prisma = {
      membership: { findUnique: vi.fn().mockImplementation(async () => membership) },
      choreOccurrence: {
        count: vi.fn().mockResolvedValue(1),
        findMany: vi.fn().mockResolvedValue([occurrence]),
        findFirst: vi.fn().mockImplementation(async ({ where }: any) =>
          where.householdId === occurrence.householdId && where.id === occurrence.id ? occurrence : null,
        ),
        update: vi.fn().mockImplementation(async ({ data }: any) => {
          occurrence = { ...occurrence, ...data };
          return { ...occurrence, events: [...events] };
        }),
      },
      choreOccurrenceEvent: {
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          const event = { id: `event-${events.length + 1}`, ...data };
          events.push(event);
          return event;
        }),
      },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
      $queryRaw: vi.fn().mockResolvedValue([]),
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback(prisma)),
    };
    service = new ChoreOccurrencesService(prisma);
  });

  it('lists workspace occurrences with history fields, filters, and bounded pagination', async () => {
    const result = await service.findAll('living-1', 'owner-1', {
      fromDate: '2026-12-01',
      toDate: '2026-12-31',
      status: TaskStatus.TODO,
      assignedUserId: 'roommate-1',
      templateId: 'template-1',
      page: 2,
      limit: 25,
    });

    expect(prisma.choreOccurrence.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        householdId: 'living-1',
        status: TaskStatus.TODO,
        assignedUserId: 'roommate-1',
        templateId: 'template-1',
        scheduledDate: {
          gte: new Date('2026-12-01T00:00:00.000Z'),
          lte: new Date('2026-12-31T00:00:00.000Z'),
        },
      }),
      skip: 25,
      take: 25,
      include: expect.objectContaining({ events: expect.any(Object), template: expect.any(Object) }),
    }));
    expect(result).toMatchObject({
      occurrences: [occurrence],
      pagination: { page: 2, limit: 25, total: 1, totalPages: 1 },
    });
  });

  it('rejects an inverted date range', async () => {
    await expect(service.findAll('living-1', 'owner-1', {
      fromDate: '2026-12-31', toDate: '2026-12-01',
    })).rejects.toThrow(BadRequestException);
    expect(prisma.choreOccurrence.findMany).not.toHaveBeenCalled();
  });

  it.each([
    ['inactive membership', { ...ownerMembership(), status: 'LEFT' }],
    ['inactive workspace', { ...ownerMembership(), workspace: { ...ownerMembership().workspace, status: 'SUSPENDED' } }],
    ['Building workspace', { ...ownerMembership(), workspace: { ...ownerMembership().workspace, household: null, building: { workspaceId: 'living-1' } } }],
  ])('rejects listing with %s', async (_label, invalidMembership) => {
    membership = invalidMembership;
    await expect(service.findAll('living-1', 'owner-1', {})).rejects.toThrow(ForbiddenException);
  });

  it('allows an OWNER to complete an occurrence assigned to another member and appends actor history', async () => {
    const result = await service.complete('living-1', 'occurrence-1', 'owner-1');

    expect(result).toMatchObject({
      status: TaskStatus.COMPLETED,
      assignedUserId: 'roommate-1',
      assignedUserNameSnapshot: 'Roommate One',
      completedById: 'owner-1',
      completedByNameSnapshot: 'Owner One',
    });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      actorId: 'owner-1',
      actorNameSnapshot: 'Owner One',
      eventType: ChoreOccurrenceEventType.COMPLETED,
      previousAssigneeId: 'roommate-1',
      newAssigneeId: 'roommate-1',
      previousStatus: TaskStatus.TODO,
      newStatus: TaskStatus.COMPLETED,
      idempotencyKey: 'lifecycle:completed',
    });
    expect(events[0].createdAt).toEqual(result.completedAt);
  });

  it('allows a ROOMMATE to complete only their own assigned occurrence', async () => {
    membership = {
      ...ownerMembership(),
      user: { id: 'roommate-1', fullName: 'Roommate One', isActive: true },
      role: { name: 'ROOMMATE', permissions: [{ code: 'tasks:update_status' }] },
    };
    await expect(service.complete('living-1', 'occurrence-1', 'roommate-1'))
      .resolves.toMatchObject({ completedById: 'roommate-1' });

    occurrence = baseOccurrence();
    await expect(service.complete('living-1', 'occurrence-1', 'roommate-2'))
      .rejects.toThrow(ForbiddenException);
    expect(prisma.choreOccurrence.update).toHaveBeenCalledTimes(1);
  });

  it('denies PROVIDER completion and cancellation even with lifecycle permission', async () => {
    membership = {
      ...ownerMembership(),
      role: { name: 'PROVIDER', permissions: [{ code: 'tasks:update_status' }] },
    };
    await expect(service.complete('living-1', 'occurrence-1', 'provider-1'))
      .rejects.toThrow(ForbiddenException);
    await expect(service.cancel('living-1', 'occurrence-1', 'provider-1'))
      .rejects.toThrow(ForbiddenException);
    expect(prisma.choreOccurrence.update).not.toHaveBeenCalled();
  });

  it('cancels an open occurrence as OWNER without changing assignment or rotation progression', async () => {
    const result = await service.cancel('living-1', 'occurrence-1', 'owner-1', 'Template retired');

    expect(result).toMatchObject({
      status: TaskStatus.CANCELLED,
      assignedUserId: 'roommate-1',
      assignedUserNameSnapshot: 'Roommate One',
      cancelledById: 'owner-1',
      cancelledByNameSnapshot: 'Owner One',
      cancellationReason: 'Template retired',
    });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      eventType: ChoreOccurrenceEventType.CANCELLED,
      actorId: 'owner-1',
      note: 'Template retired',
      previousAssigneeId: 'roommate-1',
      newAssigneeId: 'roommate-1',
      newStatus: TaskStatus.CANCELLED,
    });
    expect(prisma.choreTemplate).toBeUndefined();
  });

  it('rejects ROOMMATE cancellation even with status permission', async () => {
    membership = {
      ...ownerMembership(),
      user: { id: 'roommate-1', fullName: 'Roommate One', isActive: true },
      role: { name: 'ROOMMATE', permissions: [{ code: 'tasks:update_status' }] },
    };
    await expect(service.cancel('living-1', 'occurrence-1', 'roommate-1'))
      .rejects.toThrow(ForbiddenException);
  });

  it.each([
    [TaskStatus.COMPLETED, 'complete'],
    [TaskStatus.CANCELLED, 'complete'],
  ])('rejects completion from terminal status %s', async (status, action) => {
    occurrence.status = status;
    await expect(service[action as 'complete']('living-1', 'occurrence-1', 'owner-1'))
      .rejects.toThrow(ConflictException);
    expect(prisma.choreOccurrenceEvent.create).not.toHaveBeenCalled();
  });

  it.each([
    [TaskStatus.COMPLETED, 'cancel'],
    [TaskStatus.CANCELLED, 'cancel'],
  ])('rejects cancellation from terminal status %s', async (status, action) => {
    occurrence.status = status;
    await expect(service[action as 'cancel']('living-1', 'occurrence-1', 'owner-1'))
      .rejects.toThrow(ConflictException);
    expect(prisma.choreOccurrenceEvent.create).not.toHaveBeenCalled();
  });

  it('rejects completion after cancellation and cancellation after completion', async () => {
    occurrence.status = TaskStatus.CANCELLED;
    await expect(service.complete('living-1', 'occurrence-1', 'owner-1')).rejects.toThrow(ConflictException);
    occurrence = baseOccurrence();
    occurrence.status = TaskStatus.COMPLETED;
    await expect(service.cancel('living-1', 'occurrence-1', 'owner-1')).rejects.toThrow(ConflictException);
  });

  it('returns not found for an occurrence outside the requested workspace', async () => {
    occurrence.householdId = 'another-living';
    await expect(service.complete('living-1', 'occurrence-1', 'owner-1')).rejects.toThrow(NotFoundException);
    expect(prisma.$queryRaw.mock.calls[0][0].join('')).toContain('"householdId"');
    expect(prisma.choreOccurrence.update).not.toHaveBeenCalled();
  });

  it('serializes concurrent completion attempts so only one event is created', async () => {
    let transactionTail = Promise.resolve();
    prisma.$transaction = vi.fn(async (callback: (tx: any) => unknown) => {
      const previous = transactionTail;
      let release!: () => void;
      transactionTail = new Promise<void>((resolve) => { release = resolve; });
      await previous;
      try {
        return await callback(prisma);
      } finally {
        release();
      }
    });

    const results = await Promise.allSettled([
      service.complete('living-1', 'occurrence-1', 'owner-1'),
      service.complete('living-1', 'occurrence-1', 'owner-1'),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(events).toHaveLength(1);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
  });
});
