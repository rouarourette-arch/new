import { NotFoundException } from '@nestjs/common';
import {
  ChoreFrequency,
  ChoreOccurrenceEventType,
  ChoreTemplateState,
  TaskStatus,
} from '../../../../generated/prisma/client.js';
import { ChoreOccurrenceGenerationService } from './chore-occurrence-generation.service.js';
import { ChoreTemplatesService } from './chore-templates.service.js';

describe('ChoreOccurrenceGenerationService', () => {
  let service: ChoreOccurrenceGenerationService;
  let prisma: any;
  let template: any;
  let occurrenceRows: any[];
  let createdEvents: any[];
  let occurrenceIdCounter: number;

  const databaseDate = (value: string) => new Date(`${value}T00:00:00.000Z`);
  const baseTemplate = () => ({
    id: 'template-1',
    householdId: 'living-1',
    title: 'Clean kitchen',
    frequency: ChoreFrequency.DAILY,
    customIntervalDays: null,
    startDate: databaseDate('2026-04-01'),
    endDate: null,
    dueOffsetDays: 0,
    state: ChoreTemplateState.ACTIVE,
    nextSequence: 1,
    nextRotationUserId: 'owner-1',
    rotationVersion: 3,
    household: { workspace: { status: 'ACTIVE', timezone: 'Africa/Tunis' } },
    rotationMembers: [
      { userId: 'owner-1', position: 1, user: { id: 'owner-1', fullName: 'Owner One', isActive: true } },
      { userId: 'roommate-1', position: 2, user: { id: 'roommate-1', fullName: 'Roommate One', isActive: true } },
    ],
  });

  beforeEach(() => {
    template = baseTemplate();
    occurrenceRows = [];
    createdEvents = [];
    occurrenceIdCounter = 0;

    prisma = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback(prisma)),
      choreTemplate: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockImplementation(async () => template),
        update: vi.fn().mockImplementation(async ({ data }: any) => {
          if (data.nextSequence !== undefined) template.nextSequence = data.nextSequence;
          if (data.nextRotationUserId !== undefined) template.nextRotationUserId = data.nextRotationUserId;
          if (data.rotationVersion?.increment) template.rotationVersion += data.rotationVersion.increment;
          if (data.state !== undefined) template.state = data.state;
          return template;
        }),
      },
      membership: {
        findMany: vi.fn().mockResolvedValue([
          { userId: 'owner-1' },
          { userId: 'roommate-1' },
        ]),
      },
      choreRotationMember: { findMany: vi.fn().mockResolvedValue([]) },
      choreOccurrence: {
        findMany: vi.fn().mockImplementation(async ({ where }: any) => occurrenceRows.filter((row) =>
          row.templateId === where.templateId &&
          row.scheduledDate >= where.scheduledDate.gte &&
          row.scheduledDate <= where.scheduledDate.lte,
        )),
        aggregate: vi.fn().mockImplementation(async ({ where }: any) => {
          const sequences = occurrenceRows
            .filter((row) => row.templateId === where.templateId)
            .map((row) => row.sequence);
          return { _max: { sequence: sequences.length ? Math.max(...sequences) : null } };
        }),
        createMany: vi.fn().mockImplementation(async ({ data }: any) => {
          const duplicate = occurrenceRows.some((row) =>
            row.templateId === data.templateId &&
            (row.sequence === data.sequence || row.scheduledDate.getTime() === data.scheduledDate.getTime()),
          );
          if (duplicate) return { count: 0 };
          occurrenceRows.push({ id: `occ-${++occurrenceIdCounter}`, ...data });
          return { count: 1 };
        }),
        findUnique: vi.fn().mockImplementation(async ({ where }: any) => occurrenceRows.find((row) =>
          row.templateId === where.templateId_scheduledDate.templateId &&
          row.scheduledDate.getTime() === where.templateId_scheduledDate.scheduledDate.getTime(),
        ) ?? null),
        update: vi.fn(),
      },
      choreOccurrenceEvent: {
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          createdEvents.push(data);
          return { id: `event-${createdEvents.length}`, ...data };
        }),
      },
    };
    service = new ChoreOccurrenceGenerationService(prisma);
  });

  it('generates daily dates anchored to startDate, assigns in order, and advances progression only for inserted occurrences', async () => {
    const result = await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 2,
    );

    expect(result.created).toBe(3);
    expect(occurrenceRows.map((row) => row.scheduledDate.toISOString().slice(0, 10)))
      .toEqual(['2026-04-02', '2026-04-03', '2026-04-04']);
    expect(occurrenceRows.map((row) => row.sequence)).toEqual([1, 2, 3]);
    expect(occurrenceRows.map((row) => row.assignedUserId)).toEqual(['owner-1', 'roommate-1', 'owner-1']);
    expect(occurrenceRows.map((row) => row.assignedUserNameSnapshot)).toEqual([
      'Owner One', 'Roommate One', 'Owner One',
    ]);
    expect(occurrenceRows.every((row) => row.rotationVersion === 3 && row.status === TaskStatus.TODO)).toBe(true);
    expect(template.nextSequence).toBe(4);
    expect(template.nextRotationUserId).toBe('roommate-1');
    expect(createdEvents).toHaveLength(3);
    expect(createdEvents[0]).toMatchObject({
      eventType: ChoreOccurrenceEventType.CREATED,
      newStatus: TaskStatus.TODO,
      newAssigneeId: 'owner-1',
      idempotencyKey: 'generated:2026-04-02',
    });
  });

  it.each([
    {
      label: 'WEEKLY',
      frequency: ChoreFrequency.WEEKLY,
      customIntervalDays: null,
      startDate: '2026-01-01',
      now: '2026-01-02T12:00:00.000Z',
      horizon: 15,
      expected: ['2026-01-08', '2026-01-15'],
    },
    {
      label: 'CUSTOM',
      frequency: ChoreFrequency.CUSTOM,
      customIntervalDays: 3,
      startDate: '2026-01-01',
      now: '2026-01-04T12:00:00.000Z',
      horizon: 7,
      expected: ['2026-01-04', '2026-01-07', '2026-01-10'],
    },
  ])('generates $label dates from the original calendar anchor', async ({ frequency, customIntervalDays, startDate, now, horizon, expected }) => {
    template.frequency = frequency;
    template.customIntervalDays = customIntervalDays;
    template.startDate = databaseDate(startDate);

    await service.generateForTemplate('living-1', 'template-1', new Date(now), horizon);

    expect(occurrenceRows.map((row) => row.scheduledDate.toISOString().slice(0, 10))).toEqual(expected);
  });

  it('uses workspace local today when the UTC date differs', async () => {
    template.startDate = databaseDate('2026-01-01');
    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-01-01T23:30:00.000Z'), 0,
    );
    expect(occurrenceRows.map((row) => row.scheduledDate.toISOString().slice(0, 10)))
      .toEqual(['2026-01-02']);
  });

  it('applies dueOffsetDays as local calendar days and persists the UTC end-of-day instant', async () => {
    template.dueOffsetDays = 2;
    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 0,
    );
    expect(occurrenceRows[0].scheduledDate.toISOString()).toBe('2026-04-02T00:00:00.000Z');
    expect(occurrenceRows[0].dueDate.toISOString()).toBe('2026-04-04T00:00:00.000Z');
    expect(occurrenceRows[0].dueAt.toISOString()).toBe('2026-04-04T22:59:59.999Z');
  });

  it('calculates the UTC deadline through a daylight-saving transition in the workspace timezone', async () => {
    template.startDate = databaseDate('2026-03-08');
    template.household.workspace.timezone = 'America/New_York';
    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-03-08T16:00:00.000Z'), 0,
    );
    expect(occurrenceRows[0].dueDate.toISOString()).toBe('2026-03-08T00:00:00.000Z');
    expect(occurrenceRows[0].dueAt.toISOString()).toBe('2026-03-09T03:59:59.999Z');
  });

  it('uses OWNER and ROOMMATE members and excludes provider, disabled, inactive, and removed roster entries', async () => {
    template.rotationMembers = [
      { userId: 'provider-1', position: 1, user: { id: 'provider-1', fullName: 'Provider', isActive: true } },
      { userId: 'disabled-1', position: 2, user: { id: 'disabled-1', fullName: 'Disabled', isActive: false } },
      { userId: 'removed-1', position: 3, user: { id: 'removed-1', fullName: 'Removed', isActive: true } },
      ...template.rotationMembers,
    ];
    prisma.membership.findMany.mockResolvedValue([
      { userId: 'owner-1' },
      { userId: 'roommate-1' },
    ]);

    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 1,
    );

    expect(occurrenceRows.map((row) => row.assignedUserId)).toEqual(['owner-1', 'roommate-1']);
    expect(prisma.membership.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        workspaceId: 'living-1',
        status: 'ACTIVE',
        user: { isActive: true },
        role: { name: { in: ['OWNER', 'ROOMMATE'] } },
      }),
    }));
  });

  it.each([ChoreTemplateState.PAUSED, ChoreTemplateState.ARCHIVED])(
    'does not generate for %s templates', async (state) => {
      template.state = state;
      const result = await service.generateForTemplate(
        'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 2,
      );
      expect(result.created).toBe(0);
      expect(prisma.choreOccurrence.createMany).not.toHaveBeenCalled();
    },
  );

  it('does not generate when the roster is empty or has no eligible active members', async () => {
    template.rotationMembers = [];
    expect((await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 1,
    )).skipped).toBe('empty_roster');

    template.rotationMembers = baseTemplate().rotationMembers;
    prisma.membership.findMany.mockResolvedValue([]);
    expect((await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 1,
    )).skipped).toBe('no_eligible_members');
    expect(prisma.choreOccurrence.createMany).not.toHaveBeenCalled();
    expect(prisma.choreTemplate.update).not.toHaveBeenCalled();
  });

  it('honors horizon boundaries, future start dates, and template end dates', async () => {
    template.startDate = databaseDate('2026-04-05');
    template.endDate = databaseDate('2026-04-06');
    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 2,
    );
    expect(occurrenceRows).toHaveLength(0);

    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 4,
    );
    expect(occurrenceRows.map((row) => row.scheduledDate.toISOString().slice(0, 10)))
      .toEqual(['2026-04-05', '2026-04-06']);
  });

  it('keeps rotation progression across roster changes and snapshots the current version', async () => {
    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 0,
    );
    expect(occurrenceRows[0]).toMatchObject({ sequence: 1, assignedUserId: 'owner-1', rotationVersion: 3 });

    template.nextSequence = 2;
    template.rotationVersion = 4;
    template.rotationMembers = [
      { userId: 'roommate-1', position: 1, user: { id: 'roommate-1', fullName: 'Roommate One', isActive: true } },
      { userId: 'owner-1', position: 2, user: { id: 'owner-1', fullName: 'Owner One', isActive: true } },
    ];
    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-03T12:00:00.000Z'), 0,
    );
    expect(occurrenceRows[1]).toMatchObject({ sequence: 2, assignedUserId: 'roommate-1', rotationVersion: 4 });
  });

  it('preserves the next eligible user when a roster member is added', async () => {
    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 0,
    );
    template.rotationMembers = [
      template.rotationMembers[0],
      template.rotationMembers[1],
      { userId: 'roommate-2', position: 3, user: { id: 'roommate-2', fullName: 'Roommate Two', isActive: true } },
    ];
    prisma.membership.findMany.mockResolvedValue([
      { userId: 'owner-1' }, { userId: 'roommate-1' }, { userId: 'roommate-2' },
    ]);

    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-03T12:00:00.000Z'), 0,
    );

    expect(occurrenceRows[1]).toMatchObject({ sequence: 2, assignedUserId: 'roommate-1' });
  });

  it('falls back to the first eligible member when the next user is removed', async () => {
    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 0,
    );
    template.rotationMembers = [
      template.rotationMembers[0],
      { userId: 'roommate-2', position: 2, user: { id: 'roommate-2', fullName: 'Roommate Two', isActive: true } },
    ];
    prisma.membership.findMany.mockResolvedValue([{ userId: 'owner-1' }, { userId: 'roommate-2' }]);

    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-03T12:00:00.000Z'), 0,
    );

    expect(occurrenceRows[1]).toMatchObject({ sequence: 2, assignedUserId: 'owner-1' });
    expect(template.nextRotationUserId).toBe('roommate-2');
  });

  it('preserves the next user across roster reorder instead of resetting by position', async () => {
    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 0,
    );
    template.rotationMembers = [
      { ...template.rotationMembers[1], position: 1 },
      { ...template.rotationMembers[0], position: 2 },
    ];

    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-03T12:00:00.000Z'), 0,
    );

    expect(occurrenceRows[1].assignedUserId).toBe('roommate-1');
  });

  it('falls back when the cursor member becomes inactive or disabled', async () => {
    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 0,
    );
    template.rotationMembers[1].user.isActive = false;
    prisma.membership.findMany.mockResolvedValue([{ userId: 'owner-1' }]);

    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-03T12:00:00.000Z'), 0,
    );

    expect(occurrenceRows[1].assignedUserId).toBe('owner-1');
  });

  it('falls back when the cursor user remains enabled but is no longer an active eligible member', async () => {
    template.nextRotationUserId = 'roommate-1';
    prisma.membership.findMany.mockResolvedValue([{ userId: 'owner-1' }]);

    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 0,
    );

    expect(occurrenceRows[0].assignedUserId).toBe('owner-1');
    expect(template.nextRotationUserId).toBe('owner-1');
  });

  it('is idempotent on repeated runs and does not alter existing occurrence state or assignment', async () => {
    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 1,
    );
    occurrenceRows[0].status = TaskStatus.COMPLETED;
    occurrenceRows[0].assignedUserId = 'roommate-1';
    const before = { ...occurrenceRows[0] };
    const updateCount = prisma.choreTemplate.update.mock.calls.length;

    const result = await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 1,
    );

    expect(result.created).toBe(0);
    expect(occurrenceRows).toHaveLength(2);
    expect(occurrenceRows[0]).toEqual(before);
    expect(prisma.choreOccurrence.update).not.toHaveBeenCalled();
    expect(prisma.choreTemplate.update).toHaveBeenCalledTimes(updateCount);
  });

  it('does not consume a rotation turn when the unique date is skipped', async () => {
    prisma.choreOccurrence.createMany.mockResolvedValue({ count: 0 });
    const result = await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 0,
    );
    expect(result.created).toBe(0);
    expect(template.nextSequence).toBe(1);
    expect(template.nextRotationUserId).toBe('owner-1');
    expect(prisma.choreTemplate.update).not.toHaveBeenCalled();
    expect(prisma.choreOccurrenceEvent.create).not.toHaveBeenCalled();
  });

  it('does not advance nextSequence when an occurrence insert fails', async () => {
    prisma.choreOccurrence.createMany.mockRejectedValue(new Error('insert failed'));
    await expect(service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 0,
    )).rejects.toThrow('insert failed');
    expect(template.nextSequence).toBe(1);
    expect(template.nextRotationUserId).toBe('owner-1');
    expect(prisma.choreTemplate.update).not.toHaveBeenCalled();
  });

  it('uses the same template FOR UPDATE lock before reading roster data', async () => {
    await service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 0,
    );
    const lockCall = prisma.$queryRaw.mock.invocationCallOrder[0];
    const templateRead = prisma.choreTemplate.findFirst.mock.invocationCallOrder[0];
    const rosterEligibilityRead = prisma.membership.findMany.mock.invocationCallOrder[0];
    expect(prisma.$queryRaw.mock.calls[0][0].join('')).toContain('FOR UPDATE');
    expect(lockCall).toBeLessThan(templateRead);
    expect(templateRead).toBeLessThan(rosterEligibilityRead);
  });

  it('serializes concurrent generation runs so they do not duplicate dates or consume rotation twice', async () => {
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

    const results = await Promise.all([
      service.generateForTemplate('living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 1),
      service.generateForTemplate('living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 1),
    ]);

    expect(results.map((result) => result.created).sort((left, right) => left - right)).toEqual([0, 2]);
    expect(occurrenceRows).toHaveLength(2);
    expect(occurrenceRows.map((row) => row.sequence)).toEqual([1, 2]);
    expect(template.nextSequence).toBe(3);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    expect(prisma.choreOccurrenceEvent.create).toHaveBeenCalledTimes(2);
  });

  it('serializes generation with roster replacement and keeps the replacement cursor valid', async () => {
    const eligibleUsers = new Map([
      ['owner-1', { fullName: 'Owner One', isActive: true, role: 'OWNER' }],
      ['roommate-1', { fullName: 'Roommate One', isActive: true, role: 'ROOMMATE' }],
      ['roommate-2', { fullName: 'Roommate Two', isActive: true, role: 'ROOMMATE' }],
    ]);
    prisma.membership.findUnique = vi.fn().mockResolvedValue({
      status: 'ACTIVE',
      workspace: { status: 'ACTIVE', household: { workspaceId: 'living-1' }, building: null },
      user: { fullName: 'Owner One', isActive: true },
      role: { name: 'OWNER', permissions: [{ code: 'tasks:create' }] },
    });
    prisma.membership.findMany = vi.fn().mockImplementation(async ({ where, select }: any) => {
      const requestedIds: string[] = where.userId.in;
      const members = requestedIds.filter((userId) => {
        const user = eligibleUsers.get(userId);
        return user && user.isActive && ['OWNER', 'ROOMMATE'].includes(user.role);
      });
      if (select?.role) {
        return members.map((userId) => ({
          userId,
          status: 'ACTIVE',
          role: { name: eligibleUsers.get(userId)!.role },
        }));
      }
      return members.map((userId) => ({ userId }));
    });
    prisma.auditLog = { create: vi.fn().mockResolvedValue({ id: 'audit-1' }) };
    prisma.choreRotationMember.findMany = vi.fn().mockImplementation(async () =>
      template.rotationMembers.map((member: any, index: number) => ({
        userId: member.userId,
        position: index + 1,
        user: { ...eligibleUsers.get(member.userId)!, id: member.userId },
      })),
    );
    prisma.choreRotationMember.deleteMany = vi.fn().mockImplementation(async () => {
      template.rotationMembers = [];
      return { count: 2 };
    });
    prisma.choreRotationMember.createMany = vi.fn().mockImplementation(async ({ data }: any) => {
      template.rotationMembers = data.map(({ userId, position }: any) => ({
        userId,
        position,
        user: { ...eligibleUsers.get(userId), id: userId },
      }));
      return { count: data.length };
    });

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

    const templatesService = new ChoreTemplatesService(prisma);
    const generation = service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 0,
    );
    const rosterReplacement = templatesService.replaceRotationMembers(
      'living-1', 'owner-1', 'template-1', ['owner-1', 'roommate-2'],
    );
    await Promise.all([generation, rosterReplacement]);

    expect(occurrenceRows).toHaveLength(1);
    expect(occurrenceRows[0].assignedUserId).toBe('owner-1');
    expect(template.nextSequence).toBe(2);
    expect(template.nextRotationUserId).toBe('owner-1');
    expect(template.rotationMembers.map((member: any) => member.userId)).toEqual(['owner-1', 'roommate-2']);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    expect(prisma.$queryRaw.mock.calls.every(([query]: any[]) => query.join('').includes('FOR UPDATE'))).toBe(true);
  });

  it('isolates one template failure and continues generating other templates', async () => {
    const goodTemplate = baseTemplate();
    goodTemplate.id = 'template-good';
    goodTemplate.startDate = databaseDate('2026-04-02');
    goodTemplate.endDate = databaseDate('2026-04-02');
    prisma.choreTemplate.findMany.mockResolvedValue([
      { id: 'template-bad', householdId: 'living-1', household: { workspace: { status: 'ACTIVE' } } },
      { id: 'template-good', householdId: 'living-1', household: { workspace: { status: 'ACTIVE' } } },
    ]);
    prisma.choreTemplate.findFirst.mockImplementation(async ({ where }: any) => {
      if (where.id === 'template-bad') return { ...goodTemplate, id: 'template-bad' };
      return goodTemplate;
    });
    prisma.choreOccurrence.createMany
      .mockRejectedValueOnce(new Error('bad template insert'))
      .mockImplementation(async ({ data }: any) => {
        occurrenceRows.push({ id: `occ-${++occurrenceIdCounter}`, ...data });
        return { count: 1 };
      });
    prisma.choreOccurrence.findUnique.mockImplementation(async ({ where }: any) => occurrenceRows.find((row) =>
      row.templateId === where.templateId_scheduledDate.templateId &&
      row.scheduledDate.getTime() === where.templateId_scheduledDate.scheduledDate.getTime(),
    ) ?? null);

    const result = await service.runOnce(new Date('2026-04-02T12:00:00.000Z'));

    expect(result).toMatchObject({ templatesScanned: 2, templatesFailed: 1, occurrencesCreated: 1 });
    expect(occurrenceRows.map((row) => row.templateId)).toEqual(['template-good']);
  });

  it('rejects a template ID outside the requested workspace', async () => {
    prisma.choreTemplate.findFirst.mockResolvedValue(null);
    await expect(service.generateForTemplate(
      'living-1', 'foreign-template', new Date('2026-04-02T12:00:00.000Z'), 0,
    )).rejects.toThrow(NotFoundException);
  });

  it('records a CREATED event and rolls back progression if event persistence fails', async () => {
    prisma.choreOccurrenceEvent.create.mockRejectedValue(new Error('event insert failed'));
    await expect(service.generateForTemplate(
      'living-1', 'template-1', new Date('2026-04-02T12:00:00.000Z'), 0,
    )).rejects.toThrow('event insert failed');
    expect(template.nextSequence).toBe(1);
    expect(prisma.choreTemplate.update).not.toHaveBeenCalled();
  });
});
