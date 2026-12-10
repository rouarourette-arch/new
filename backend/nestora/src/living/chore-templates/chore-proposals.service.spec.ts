import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  ChoreFrequency,
  ChoreProposalStatus,
  ChoreTemplateState,
} from '../../../../generated/prisma/client.js';
import { ChoreProposalsService } from './chore-proposals.service.js';

describe('ChoreProposalsService', () => {
  let service: ChoreProposalsService;
  let prisma: any;
  const member = (role = 'ROOMMATE', permissions: string[] = []) => ({
    status: 'ACTIVE',
    workspace: {
      status: 'ACTIVE',
      household: { workspaceId: 'living-1' },
      building: null,
    },
    user: { fullName: role === 'OWNER' ? 'Owner One' : 'Roommate One', isActive: true },
    role: { name: role, permissions: permissions.map((code) => ({ code })) },
  });
  const proposalInput = (overrides: Record<string, unknown> = {}) => ({
    title: 'Clean kitchen',
    frequency: ChoreFrequency.WEEKLY,
    startDate: '2026-12-15',
    rotationMemberUserIds: ['owner-1', 'roommate-1'],
    ...overrides,
  }) as any;
  const storedProposal = (overrides: Record<string, unknown> = {}) => ({
    id: 'proposal-1',
    householdId: 'living-1',
    proposerId: 'roommate-1',
    proposerNameSnapshot: 'Roommate One',
    title: 'Clean kitchen',
    description: null,
    frequency: ChoreFrequency.WEEKLY,
    customIntervalDays: null,
    rotationMemberUserIds: ['owner-1', 'roommate-1'],
    startDate: new Date('2026-12-15T00:00:00.000Z'),
    endDate: null,
    dueOffsetDays: 0,
    status: ChoreProposalStatus.PENDING,
    reviewerId: null,
    reviewerNameSnapshot: null,
    reviewedAt: null,
    rejectionReason: null,
    approvedTemplateId: null,
    createdAt: new Date('2026-12-01T00:00:00.000Z'),
    updatedAt: new Date('2026-12-01T00:00:00.000Z'),
    ...overrides,
  });

  beforeEach(() => {
    prisma = {
      membership: {
        findUnique: vi.fn().mockResolvedValue(member()),
        findMany: vi.fn().mockResolvedValue([
          { userId: 'owner-1' },
          { userId: 'roommate-1' },
        ]),
      },
      choreProposal: {
        create: vi.fn().mockResolvedValue(storedProposal()),
        findFirst: vi.fn().mockResolvedValue(storedProposal()),
        findMany: vi.fn().mockResolvedValue([storedProposal()]),
        count: vi.fn().mockResolvedValue(1),
        update: vi.fn().mockImplementation(({ data }: any) => storedProposal(data)),
      },
      choreTemplate: {
        create: vi.fn().mockResolvedValue({
          id: 'template-1',
          state: ChoreTemplateState.ACTIVE,
          rotationMembers: [{ userId: 'owner-1', position: 1 }, { userId: 'roommate-1', position: 2 }],
          _count: { occurrences: 0 },
        }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 'audit-1' }),
        createMany: vi.fn().mockResolvedValue({ count: 2 }),
      },
      $queryRaw: vi.fn().mockResolvedValue([]),
      $transaction: vi.fn(async (arg: any) =>
        typeof arg === 'function' ? arg(prisma) : Promise.all(arg),
      ),
    };
    service = new ChoreProposalsService(prisma);
  });

  it.each(['OWNER', 'ROOMMATE'])('%s can submit a pending proposal without creating a template or occurrence', async (role) => {
    prisma.membership.findUnique.mockResolvedValue(member(role));
    const result = await service.create('living-1', 'member-1', proposalInput());

    expect(prisma.choreProposal.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        proposerId: 'member-1',
        proposerNameSnapshot: role === 'OWNER' ? 'Owner One' : 'Roommate One',
        status: ChoreProposalStatus.PENDING,
        rotationMemberUserIds: ['owner-1', 'roommate-1'],
      }),
    }));
    expect(prisma.choreTemplate.create).not.toHaveBeenCalled();
    expect(result.proposedRotationMembers).toHaveLength(2);
  });

  it('rejects providers and inactive/non-Living members from proposal access', async () => {
    prisma.membership.findUnique.mockResolvedValue(member('PROVIDER'));
    await expect(service.create('living-1', 'provider-1', proposalInput())).rejects.toBeInstanceOf(ForbiddenException);
    prisma.membership.findUnique.mockResolvedValue(member('ROOMMATE'));
    prisma.membership.findMany.mockResolvedValue([{ userId: 'owner-1' }]);
    await expect(service.create('living-1', 'roommate-1', proposalInput())).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects inactive workspaces and Building workspaces', async () => {
    prisma.membership.findUnique.mockResolvedValue({
      ...member(),
      workspace: { ...member().workspace, status: 'INACTIVE' },
    });
    await expect(service.findAll('living-1', 'roommate-1')).rejects.toBeInstanceOf(ForbiddenException);
    prisma.membership.findUnique.mockResolvedValue({
      ...member(),
      workspace: { ...member().workspace, building: { workspaceId: 'building-1' } },
    });
    await expect(service.findAll('living-1', 'roommate-1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects invalid schedule and duplicate proposed members before writing', async () => {
    await expect(service.create('living-1', 'roommate-1', proposalInput({
      frequency: ChoreFrequency.CUSTOM,
    }))).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create('living-1', 'roommate-1', proposalInput({
      rotationMemberUserIds: ['owner-1', 'owner-1'],
    }))).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.choreProposal.create).not.toHaveBeenCalled();
  });

  it('lists only proposals in the requested workspace with bounded pagination', async () => {
    const result = await service.findAll('living-1', 'roommate-1', { page: 2, limit: 25 });
    expect(prisma.choreProposal.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { householdId: 'living-1' },
      skip: 25,
      take: 25,
    }));
    expect(result.pagination).toEqual({ page: 2, limit: 25, total: 1, totalPages: 1 });
  });

  it('denies proposal listing for providers', async () => {
    prisma.membership.findUnique.mockResolvedValue(member('PROVIDER'));
    await expect(service.findAll('living-1', 'provider-1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows an authorized owner to approve and atomically create a template and ordered roster', async () => {
    prisma.membership.findUnique.mockResolvedValue(member('OWNER', ['tasks:create']));
    const result = await service.approve('living-1', 'owner-1', 'proposal-1');

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(prisma.choreTemplate.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        householdId: 'living-1',
        state: ChoreTemplateState.ACTIVE,
        nextSequence: 1,
        nextRotationUserId: 'owner-1',
        rotationMembers: { create: [
          { position: 1, user: { connect: { id: 'owner-1' } } },
          { position: 2, user: { connect: { id: 'roommate-1' } } },
        ] },
      }),
    }));
    expect(prisma.choreProposal.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        status: ChoreProposalStatus.APPROVED,
        reviewerId: 'owner-1',
        approvedTemplateId: 'template-1',
      }),
    }));
    expect(prisma.auditLog.createMany).toHaveBeenCalledTimes(1);
    expect(result.template.id).toBe('template-1');
  });

  it('rejects approval if no proposed rotation member remains eligible', async () => {
    prisma.membership.findUnique.mockResolvedValue(member('OWNER', ['tasks:create']));
    prisma.membership.findMany.mockResolvedValue([]);
    await expect(service.approve('living-1', 'owner-1', 'proposal-1')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.choreTemplate.create).not.toHaveBeenCalled();
    expect(prisma.choreProposal.update).not.toHaveBeenCalled();
  });

  it('requires Owner role and tasks:create to review proposals', async () => {
    prisma.membership.findUnique.mockResolvedValue(member('ROOMMATE', ['tasks:create']));
    await expect(service.approve('living-1', 'roommate-1', 'proposal-1')).rejects.toBeInstanceOf(ForbiddenException);
    prisma.membership.findUnique.mockResolvedValue(member('OWNER', []));
    await expect(service.reject('living-1', 'owner-1', 'proposal-1')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.choreProposal.update).not.toHaveBeenCalled();
  });

  it('stores rejection reason and reviewer snapshot without creating a template', async () => {
    prisma.membership.findUnique.mockResolvedValue(member('OWNER', ['tasks:create']));
    const result = await service.reject('living-1', 'owner-1', 'proposal-1', '  Adjust the schedule  ');
    expect(prisma.choreProposal.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        status: ChoreProposalStatus.REJECTED,
        reviewerNameSnapshot: 'Owner One',
        rejectionReason: 'Adjust the schedule',
      }),
    }));
    expect(prisma.choreTemplate.create).not.toHaveBeenCalled();
    expect(result.status).toBe(ChoreProposalStatus.REJECTED);
  });

  it('rejects repeat decisions for already reviewed proposals', async () => {
    prisma.membership.findUnique.mockResolvedValue(member('OWNER', ['tasks:create']));
    prisma.choreProposal.findFirst.mockResolvedValue(storedProposal({ status: ChoreProposalStatus.REJECTED }));
    await expect(service.approve('living-1', 'owner-1', 'proposal-1')).rejects.toBeInstanceOf(ConflictException);
    await expect(service.reject('living-1', 'owner-1', 'proposal-1')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.choreTemplate.create).not.toHaveBeenCalled();
  });

  it('serializes competing approvals so only one template is created', async () => {
    prisma.membership.findUnique.mockResolvedValue(member('OWNER', ['tasks:create']));
    let status = ChoreProposalStatus.PENDING;
    let queue = Promise.resolve();
    prisma.$transaction.mockImplementation((callback: any) => {
      const previous = queue;
      let release!: () => void;
      queue = new Promise<void>((resolve) => { release = resolve; });
      return (async () => {
        await previous;
        try {
          return await callback(prisma);
        } finally {
          release();
        }
      })();
    });
    prisma.choreProposal.findFirst.mockImplementation(async () => storedProposal({ status }));
    prisma.choreProposal.update.mockImplementation(async ({ data }: any) => {
      status = data.status;
      return storedProposal(data);
    });

    const outcomes = await Promise.allSettled([
      service.approve('living-1', 'owner-1', 'proposal-1'),
      service.approve('living-1', 'owner-1', 'proposal-1'),
    ]);
    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((outcome) => outcome.status === 'rejected')).toHaveLength(1);
    expect(prisma.choreTemplate.create).toHaveBeenCalledTimes(1);
  });

  it('does not reveal proposal records from another workspace', async () => {
    prisma.choreProposal.findFirst.mockResolvedValue(null);
    prisma.membership.findUnique.mockResolvedValue(member('OWNER', ['tasks:create']));
    await expect(service.approve('living-2', 'owner-1', 'proposal-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.choreTemplate.create).not.toHaveBeenCalled();
  });
});
