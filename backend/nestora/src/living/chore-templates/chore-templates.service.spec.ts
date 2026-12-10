import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  ChoreFrequency,
  ChoreTemplateState,
} from '../../../../generated/prisma/client.js';
import { ChoreTemplatesService } from './chore-templates.service.js';

describe('ChoreTemplatesService', () => {
  let service: ChoreTemplatesService;
  let prisma: any;

  const activeOwner = (options: {
    role?: string;
    permissions?: string[];
    status?: string;
    household?: boolean;
    building?: boolean;
  } = {}) => ({
    status: options.status ?? 'ACTIVE',
    workspace: {
      status: 'ACTIVE',
      household: options.household === false ? null : { workspaceId: 'living-1' },
      building: options.building ? { workspaceId: 'living-1' } : null,
    },
    user: { fullName: 'Owner One', isActive: true },
    role: {
      name: options.role ?? 'OWNER',
      permissions: (options.permissions ?? ['tasks:create']).map((code) => ({ code })),
    },
  });

  const createDto = (overrides: Record<string, unknown> = {}) => ({
    title: 'Clean kitchen',
    frequency: ChoreFrequency.WEEKLY,
    startDate: '2026-12-15',
    ...overrides,
  }) as any;

  const setupRosterReplacement = (currentIds: string[], nextIds: string[]) => {
    prisma.choreRotationMember.findMany
      .mockResolvedValueOnce(currentIds.map((userId, index) => ({ userId, position: index + 1 })))
      .mockResolvedValueOnce(nextIds.map((userId, index) => ({
        userId,
        position: index + 1,
        user: { id: userId, fullName: userId, isActive: true },
      })));
    prisma.membership.findMany
      .mockResolvedValueOnce(nextIds.map((userId) => ({ userId })) )
      .mockResolvedValueOnce(nextIds.map((userId) => ({
        userId,
        status: 'ACTIVE',
        role: { name: userId === 'owner-1' ? 'OWNER' : 'ROOMMATE' },
      })));
  };

  beforeEach(() => {
    prisma = {
      membership: {
        findUnique: vi.fn().mockResolvedValue(activeOwner()),
        findMany: vi.fn().mockResolvedValue([{ userId: 'owner-1' }]),
      },
      choreTemplate: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      choreRotationMember: {
        findMany: vi.fn().mockResolvedValue([]),
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
        createMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-1' }) },
      $queryRaw: vi.fn().mockResolvedValue([]),
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback(prisma)),
    };
    service = new ChoreTemplatesService(prisma);
  });

  it('creates an active template with an eligible ordered rotation, without creating occurrences', async () => {
    prisma.membership.findMany.mockResolvedValue([
      { userId: 'owner-1' },
      { userId: 'roommate-1' },
    ]);
    prisma.choreTemplate.create.mockResolvedValue({
      id: 'template-1',
      state: ChoreTemplateState.ACTIVE,
      rotationMembers: [],
      _count: { occurrences: 0 },
    });

    const result = await service.create('living-1', 'owner-1', createDto({
      rotationMemberUserIds: ['owner-1', 'roommate-1'],
    }));

    expect(result.state).toBe(ChoreTemplateState.ACTIVE);
    expect(prisma.choreTemplate.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        householdId: 'living-1',
        customIntervalDays: null,
        creatorNameSnapshot: 'Owner One',
        rotationMembers: {
          create: [
            { position: 1, user: { connect: { id: 'owner-1' } } },
            { position: 2, user: { connect: { id: 'roommate-1' } } },
          ],
        },
      }),
    }));
    expect(prisma.choreTemplate.create.mock.calls[0][0].data).not.toHaveProperty('occurrences');
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'CHORE_TEMPLATE_CREATED', workspaceId: 'living-1' }),
    }));
  });

  it('creates templates without a rotation in PAUSED setup state', async () => {
    prisma.choreTemplate.create.mockResolvedValue({ state: ChoreTemplateState.PAUSED });
    const result = await service.create('living-1', 'owner-1', createDto());
    expect(result.state).toBe(ChoreTemplateState.PAUSED);
    expect(prisma.membership.findMany).not.toHaveBeenCalled();
  });

  it('rejects non-custom intervals on create and requires a positive custom interval', async () => {
    await expect(service.create('living-1', 'owner-1', createDto({ customIntervalDays: 2 })))
      .rejects.toThrow(BadRequestException);
    await expect(service.create('living-1', 'owner-1', createDto({
      frequency: ChoreFrequency.CUSTOM,
      customIntervalDays: 0,
    }))).rejects.toThrow(BadRequestException);
    expect(prisma.choreTemplate.create).not.toHaveBeenCalled();
  });

  it('accepts a positive interval for CUSTOM recurrence', async () => {
    prisma.choreTemplate.create.mockResolvedValue({
      frequency: ChoreFrequency.CUSTOM,
      customIntervalDays: 4,
    });
    const result = await service.create('living-1', 'owner-1', createDto({
      frequency: ChoreFrequency.CUSTOM,
      customIntervalDays: 4,
    }));
    expect(result.customIntervalDays).toBe(4);
  });

  it('rejects invalid date ranges and dates', async () => {
    await expect(service.create('living-1', 'owner-1', createDto({
      startDate: '2026-02-30',
    }))).rejects.toThrow(BadRequestException);
    await expect(service.create('living-1', 'owner-1', createDto({
      startDate: '2026-12-15',
      endDate: '2026-12-14',
    }))).rejects.toThrow(BadRequestException);
  });

  it('rejects rotation members who are not active eligible members in this household', async () => {
    prisma.membership.findMany.mockResolvedValue([]);
    await expect(service.create('living-1', 'owner-1', createDto({
      rotationMemberUserIds: ['external-user'],
    }))).rejects.toThrow(BadRequestException);
    expect(prisma.membership.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        workspaceId: 'living-1',
        status: 'ACTIVE',
        user: { isActive: true },
        role: { name: { in: ['OWNER', 'ROOMMATE'] } },
      }),
    }));
  });

  it.each([
    ['ROOMMATE', ['tasks:create']],
    ['PROVIDER', ['tasks:create']],
    ['OWNER', []],
  ])('denies %s without the required Owner/effective-permission combination', async (role, permissions) => {
    prisma.membership.findUnique.mockResolvedValue(activeOwner({ role, permissions }));
    await expect(service.findAll('living-1', 'member-1')).rejects.toThrow(ForbiddenException);
  });

  it('rejects Building workspaces and inactive memberships', async () => {
    prisma.membership.findUnique.mockResolvedValueOnce(activeOwner({ building: true }));
    await expect(service.findAll('living-1', 'owner-1')).rejects.toThrow(ForbiddenException);
    prisma.membership.findUnique.mockResolvedValueOnce(activeOwner({ status: 'LEFT' }));
    await expect(service.findAll('living-1', 'owner-1')).rejects.toThrow(ForbiddenException);
  });

  it('lists only the requested workspace and applies state/frequency filters', async () => {
    prisma.choreTemplate.findMany.mockResolvedValue([]);
    await service.findAll('living-1', 'owner-1', {
      state: ChoreTemplateState.PAUSED,
      frequency: ChoreFrequency.CUSTOM,
    });
    expect(prisma.choreTemplate.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        householdId: 'living-1',
        state: ChoreTemplateState.PAUSED,
        frequency: ChoreFrequency.CUSTOM,
      },
    }));
  });

  it('does not reveal a template from another workspace', async () => {
    prisma.choreTemplate.findFirst.mockResolvedValue(null);
    await expect(service.findOne('living-1', 'owner-1', 'foreign-template'))
      .rejects.toThrow(NotFoundException);
    expect(prisma.choreTemplate.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'foreign-template', householdId: 'living-1' },
    }));
  });

  it('updates recurrence configuration without rewriting occurrences', async () => {
    prisma.choreTemplate.findFirst.mockResolvedValue({
      id: 'template-1',
      householdId: 'living-1',
      frequency: ChoreFrequency.WEEKLY,
      customIntervalDays: null,
      startDate: new Date('2026-12-15T00:00:00.000Z'),
      endDate: null,
      state: ChoreTemplateState.ACTIVE,
    });
    prisma.choreTemplate.update.mockResolvedValue({ id: 'template-1' });

    await service.update('living-1', 'owner-1', 'template-1', {
      frequency: ChoreFrequency.CUSTOM,
      customIntervalDays: 9,
    });

    expect(prisma.choreTemplate.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'template-1' },
      data: expect.objectContaining({ frequency: ChoreFrequency.CUSTOM, customIntervalDays: 9 }),
    }));
    expect(prisma.choreOccurrence).toBeUndefined();
  });

  it('rejects invalid recurrence changes and archived template updates', async () => {
    prisma.choreTemplate.findFirst.mockResolvedValue({
      id: 'template-1',
      householdId: 'living-1',
      frequency: ChoreFrequency.CUSTOM,
      customIntervalDays: 5,
      startDate: new Date('2026-12-15T00:00:00.000Z'),
      endDate: null,
      state: ChoreTemplateState.ACTIVE,
    });
    await expect(service.update('living-1', 'owner-1', 'template-1', {
      customIntervalDays: 0,
    })).rejects.toThrow(BadRequestException);

    prisma.choreTemplate.findFirst.mockResolvedValueOnce({ state: ChoreTemplateState.ARCHIVED });
    await expect(service.update('living-1', 'owner-1', 'template-1', { title: 'Updated title' }))
      .rejects.toThrow(ConflictException);
    expect(prisma.choreTemplate.update).not.toHaveBeenCalled();
  });

  it('pauses, resumes, and archives through state updates only; it never creates occurrences or deletes history', async () => {
    prisma.choreTemplate.findFirst
      .mockResolvedValueOnce({ id: 'template-1', state: ChoreTemplateState.ACTIVE })
      .mockResolvedValueOnce({ id: 'template-1', state: ChoreTemplateState.PAUSED })
      .mockResolvedValueOnce({ id: 'template-1', state: ChoreTemplateState.ACTIVE });
    prisma.choreTemplate.update
      .mockResolvedValueOnce({ state: ChoreTemplateState.PAUSED })
      .mockResolvedValueOnce({ state: ChoreTemplateState.ACTIVE })
      .mockResolvedValueOnce({ state: ChoreTemplateState.ARCHIVED });

    await service.pause('living-1', 'owner-1', 'template-1');
    prisma.choreRotationMember.findMany.mockResolvedValue([
      { userId: 'owner-1', position: 1, user: { id: 'owner-1', isActive: true } },
    ]);
    prisma.membership.findMany.mockResolvedValue([{ userId: 'owner-1' }]);
    await service.resume('living-1', 'owner-1', 'template-1');
    await service.archive('living-1', 'owner-1', 'template-1');

    expect(prisma.choreTemplate.update.mock.calls.map(([args]: any[]) => args.data.state)).toEqual([
      ChoreTemplateState.PAUSED,
      ChoreTemplateState.ACTIVE,
      ChoreTemplateState.ARCHIVED,
    ]);
    expect(prisma.choreRotationMember.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { templateId: 'template-1', template: { householdId: 'living-1' } },
      orderBy: { position: 'asc' },
    }));
    expect(prisma.choreOccurrence).toBeUndefined();
    expect(prisma.choreTemplate.delete).toBeUndefined();
  });

  it('does not resume an archived template', async () => {
    prisma.choreTemplate.findFirst.mockResolvedValue({ state: ChoreTemplateState.ARCHIVED });
    await expect(service.resume('living-1', 'owner-1', 'template-1'))
      .rejects.toThrow(ConflictException);
    expect(prisma.choreTemplate.update).not.toHaveBeenCalled();
  });

  it.each([
    ['empty', [], []],
    ['only ineligible', [{ userId: 'provider-1', user: { id: 'provider-1', isActive: true } }], []],
  ])('rejects resume with an %s eligible roster without changing state or cursor', async (_label, roster, memberships) => {
    prisma.choreTemplate.findFirst.mockResolvedValue({
      id: 'template-1', householdId: 'living-1', state: ChoreTemplateState.PAUSED,
      nextRotationUserId: 'roommate-1',
    });
    prisma.choreRotationMember.findMany.mockResolvedValue(roster);
    prisma.membership.findMany.mockResolvedValue(memberships);

    await expect(service.resume('living-1', 'owner-1', 'template-1'))
      .rejects.toThrow('Add at least one active, enabled Owner or Roommate');

    if (roster.length > 0) expect(prisma.membership.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        workspaceId: 'living-1',
        status: 'ACTIVE',
        user: { isActive: true },
        role: { name: { in: ['OWNER', 'ROOMMATE'] } },
      }),
    }));
    expect(prisma.choreTemplate.update).not.toHaveBeenCalled();
  });

  it('resumes with an eligible roster and resets an ineligible cursor to its first member', async () => {
    prisma.choreTemplate.findFirst.mockResolvedValue({
      id: 'template-1', householdId: 'living-1', state: ChoreTemplateState.PAUSED,
      nextRotationUserId: 'provider-1',
    });
    prisma.choreRotationMember.findMany.mockResolvedValue([
      { userId: 'owner-1', position: 1, user: { id: 'owner-1', isActive: true } },
      { userId: 'roommate-1', position: 2, user: { id: 'roommate-1', isActive: true } },
    ]);
    prisma.membership.findMany.mockResolvedValue([{ userId: 'owner-1' }, { userId: 'roommate-1' }]);
    prisma.choreTemplate.update.mockResolvedValue({ state: ChoreTemplateState.ACTIVE });

    await service.resume('living-1', 'owner-1', 'template-1');

    expect(prisma.choreTemplate.update).toHaveBeenCalledWith({
      where: { id: 'template-1' },
      data: { state: ChoreTemplateState.ACTIVE, nextRotationUserId: 'owner-1' },
      include: expect.any(Object),
    });
  });

  it('lists the roster in position order with role and active/enabled state', async () => {
    prisma.choreTemplate.findFirst.mockResolvedValue({ id: 'template-1' });
    prisma.choreRotationMember.findMany.mockResolvedValue([
      { userId: 'roommate-1', position: 1, user: { id: 'roommate-1', fullName: 'Rami', isActive: true } },
      { userId: 'owner-1', position: 2, user: { id: 'owner-1', fullName: 'Owner One', isActive: false } },
    ]);
    prisma.membership.findMany.mockResolvedValue([
      { userId: 'roommate-1', status: 'ACTIVE', role: { name: 'ROOMMATE' } },
      { userId: 'owner-1', status: 'ACTIVE', role: { name: 'OWNER' } },
    ]);

    const roster = await service.getRotationMembers('living-1', 'owner-1', 'template-1');

    expect(roster).toEqual([
      { memberId: 'roommate-1', displayName: 'Rami', role: 'ROOMMATE', position: 1, active: true, enabled: true },
      { memberId: 'owner-1', displayName: 'Owner One', role: 'OWNER', position: 2, active: false, enabled: false },
    ]);
    expect(prisma.choreRotationMember.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { templateId: 'template-1', template: { householdId: 'living-1' } },
      orderBy: { position: 'asc' },
    }));
  });

  it('replaces the roster atomically with sequential one-based positions and permits Owner participation', async () => {
    prisma.choreTemplate.findFirst.mockResolvedValue({
      id: 'template-1',
      householdId: 'living-1',
      state: ChoreTemplateState.ACTIVE,
    });
    setupRosterReplacement([], ['roommate-1', 'owner-1']);

    await service.replaceRotationMembers('living-1', 'owner-1', 'template-1', ['roommate-1', 'owner-1']);

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(prisma.$queryRaw.mock.calls[0][0].join('')).toContain('FOR UPDATE');
    expect(prisma.choreRotationMember.deleteMany).toHaveBeenCalledWith({ where: { templateId: 'template-1' } });
    expect(prisma.choreRotationMember.createMany).toHaveBeenCalledWith({
      data: [
        { templateId: 'template-1', userId: 'roommate-1', position: 1 },
        { templateId: 'template-1', userId: 'owner-1', position: 2 },
      ],
    });
    expect(prisma.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.choreRotationMember.findMany.mock.invocationCallOrder[0],
    );
    expect(prisma.choreRotationMember.findMany.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.membership.findMany.mock.invocationCallOrder[0],
    );
    expect(prisma.membership.findMany.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.choreRotationMember.deleteMany.mock.invocationCallOrder[0],
    );
    expect(prisma.choreTemplate.update).toHaveBeenCalledTimes(1);
    expect(prisma.choreTemplate.update).toHaveBeenCalledWith({
      where: { id: 'template-1' },
      data: { rotationVersion: { increment: 1 }, nextRotationUserId: 'roommate-1' },
    });
  });

  it('normalizes positions after removing a member and pauses when the roster becomes empty', async () => {
    prisma.choreTemplate.findFirst.mockResolvedValue({
      id: 'template-1',
      householdId: 'living-1',
      state: ChoreTemplateState.ACTIVE,
    });
    setupRosterReplacement([], ['owner-1']);

    await service.replaceRotationMembers('living-1', 'owner-1', 'template-1', ['owner-1']);
    expect(prisma.choreRotationMember.createMany).toHaveBeenCalledWith({
      data: [{ templateId: 'template-1', userId: 'owner-1', position: 1 }],
    });

    prisma.choreTemplate.findFirst.mockResolvedValueOnce({
      id: 'template-1', householdId: 'living-1', state: ChoreTemplateState.ACTIVE,
    });
    prisma.choreRotationMember.findMany
      .mockResolvedValueOnce([{ userId: 'owner-1', position: 1 }])
      .mockResolvedValueOnce([]);
    await service.replaceRotationMembers('living-1', 'owner-1', 'template-1', []);
    expect(prisma.choreTemplate.update).toHaveBeenCalledWith({
      where: { id: 'template-1' },
      data: { state: ChoreTemplateState.PAUSED, rotationVersion: { increment: 1 } },
    });
    expect(prisma.choreRotationMember.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.choreOccurrence).toBeUndefined();
  });

  it('keeps a manually paused template paused when a valid roster is added; Owner can explicitly resume it', async () => {
    prisma.choreTemplate.findFirst
      .mockResolvedValueOnce({ id: 'template-1', householdId: 'living-1', state: ChoreTemplateState.PAUSED })
      .mockResolvedValueOnce({ id: 'template-1', householdId: 'living-1', state: ChoreTemplateState.PAUSED });
    setupRosterReplacement([], ['roommate-1']);
    prisma.choreTemplate.update.mockResolvedValue({ state: ChoreTemplateState.ACTIVE });

    await service.replaceRotationMembers('living-1', 'owner-1', 'template-1', ['roommate-1']);
    expect(prisma.choreTemplate.update).toHaveBeenCalledTimes(1);
    expect(prisma.choreTemplate.update).toHaveBeenCalledWith({
      where: { id: 'template-1' },
      data: { rotationVersion: { increment: 1 }, nextRotationUserId: 'roommate-1' },
    });

    prisma.choreTemplate.findFirst.mockResolvedValueOnce({
      id: 'template-1', state: ChoreTemplateState.PAUSED, nextRotationUserId: 'roommate-1',
    });
    prisma.choreRotationMember.findMany.mockResolvedValue([
      { userId: 'roommate-1', position: 1, user: { id: 'roommate-1', isActive: true } },
    ]);
    prisma.membership.findMany.mockResolvedValue([{ userId: 'roommate-1' }]);
    await service.resume('living-1', 'owner-1', 'template-1');
    expect(prisma.choreTemplate.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { state: ChoreTemplateState.ACTIVE, nextRotationUserId: 'roommate-1' },
    }));
  });

  it('rejects duplicate users before starting a transaction', async () => {
    await expect(service.replaceRotationMembers('living-1', 'owner-1', 'template-1', ['owner-1', 'owner-1']))
      .rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each([
    ['inactive', []],
    ['disabled', []],
    ['provider', []],
    ['cross-workspace', []],
  ])('rejects %s rotation members without changing the existing roster', async (_reason, validMembers) => {
    prisma.choreTemplate.findFirst.mockResolvedValue({
      id: 'template-1', householdId: 'living-1', state: ChoreTemplateState.ACTIVE,
    });
    prisma.membership.findMany.mockResolvedValue(validMembers);

    await expect(service.replaceRotationMembers('living-1', 'owner-1', 'template-1', ['invalid-user']))
      .rejects.toThrow(BadRequestException);
    expect(prisma.choreRotationMember.deleteMany).not.toHaveBeenCalled();
    expect(prisma.choreRotationMember.createMany).not.toHaveBeenCalled();
    expect(prisma.choreTemplate.update).not.toHaveBeenCalled();
  });

  it('does not alter occurrence assignments or event history during roster replacement', async () => {
    prisma.choreTemplate.findFirst.mockResolvedValue({
      id: 'template-1', householdId: 'living-1', state: ChoreTemplateState.ACTIVE,
    });
    setupRosterReplacement([], ['roommate-1']);

    await service.replaceRotationMembers('living-1', 'owner-1', 'template-1', ['roommate-1']);
    expect(prisma.choreOccurrence).toBeUndefined();
    expect(prisma.choreOccurrenceEvent).toBeUndefined();
    expect(prisma.choreRotationMember.deleteMany).toHaveBeenCalledTimes(1);
  });

  it.each([
    { label: 'adding a member', current: ['owner-1'], next: ['owner-1', 'roommate-1'] },
    { label: 'removing a member', current: ['owner-1', 'roommate-1'], next: ['owner-1'] },
    { label: 'reordering members', current: ['owner-1', 'roommate-1'], next: ['roommate-1', 'owner-1'] },
    { label: 'clearing a non-empty roster', current: ['owner-1'], next: [] },
  ])('%s increments rotationVersion exactly once', async ({ current, next }) => {
    prisma.choreTemplate.findFirst.mockResolvedValue({
      id: 'template-1', householdId: 'living-1', state: ChoreTemplateState.ACTIVE,
    });
    setupRosterReplacement(current, next);

    await service.replaceRotationMembers('living-1', 'owner-1', 'template-1', next);

    expect(prisma.choreTemplate.update).toHaveBeenCalledTimes(1);
    expect(prisma.choreTemplate.update).toHaveBeenCalledWith({
      where: { id: 'template-1' },
      data: {
        ...(next.length === 0 ? { state: ChoreTemplateState.PAUSED } : {}),
        rotationVersion: { increment: 1 },
        ...(next.length > 0 ? { nextRotationUserId: next[0] } : {}),
      },
    });
  });

  it('does not replace or increment version for an identical ordered roster', async () => {
    prisma.choreTemplate.findFirst.mockResolvedValue({
      id: 'template-1', householdId: 'living-1', state: ChoreTemplateState.ACTIVE,
      nextRotationUserId: 'roommate-1',
    });
    setupRosterReplacement(['owner-1', 'roommate-1'], ['owner-1', 'roommate-1']);

    await service.replaceRotationMembers(
      'living-1', 'owner-1', 'template-1', ['owner-1', 'roommate-1'],
    );

    expect(prisma.choreRotationMember.deleteMany).not.toHaveBeenCalled();
    expect(prisma.choreRotationMember.createMany).not.toHaveBeenCalled();
    expect(prisma.choreTemplate.update).not.toHaveBeenCalled();
  });

  it('does not increment version when clearing an already empty paused roster', async () => {
    prisma.choreTemplate.findFirst.mockResolvedValue({
      id: 'template-1', householdId: 'living-1', state: ChoreTemplateState.PAUSED,
    });
    setupRosterReplacement([], []);

    await service.replaceRotationMembers('living-1', 'owner-1', 'template-1', []);

    expect(prisma.choreRotationMember.deleteMany).not.toHaveBeenCalled();
    expect(prisma.choreTemplate.update).not.toHaveBeenCalled();
  });

  it('preserves a valid next-member cursor when adding a roster member', async () => {
    prisma.choreTemplate.findFirst.mockResolvedValue({
      id: 'template-1', householdId: 'living-1', state: ChoreTemplateState.ACTIVE,
      nextRotationUserId: 'roommate-1',
    });
    setupRosterReplacement(['owner-1', 'roommate-1'], ['owner-1', 'roommate-1', 'roommate-2']);

    await service.replaceRotationMembers(
      'living-1', 'owner-1', 'template-1', ['owner-1', 'roommate-1', 'roommate-2'],
    );

    expect(prisma.choreTemplate.update).toHaveBeenCalledWith({
      where: { id: 'template-1' },
      data: { rotationVersion: { increment: 1 } },
    });
  });

  it('moves the next-member cursor to the first new roster member when its user is removed', async () => {
    prisma.choreTemplate.findFirst.mockResolvedValue({
      id: 'template-1', householdId: 'living-1', state: ChoreTemplateState.ACTIVE,
      nextRotationUserId: 'roommate-1',
    });
    setupRosterReplacement(['owner-1', 'roommate-1'], ['roommate-2', 'owner-1']);

    await service.replaceRotationMembers(
      'living-1', 'owner-1', 'template-1', ['roommate-2', 'owner-1'],
    );

    expect(prisma.choreTemplate.update).toHaveBeenCalledWith({
      where: { id: 'template-1' },
      data: { rotationVersion: { increment: 1 }, nextRotationUserId: 'roommate-2' },
    });
  });
});
