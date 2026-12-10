import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ProvidersService } from './providers.service.js';

describe('ProvidersService', () => {
  let service: ProvidersService;
  let prisma: any;
  let notifications: any;

  beforeEach(() => {
    prisma = {
      user: { findFirst: vi.fn() },
      providerProfile: { findUnique: vi.fn(), findFirst: vi.fn(), upsert: vi.fn() },
      serviceProvider: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
      providerReview: { findMany: vi.fn() },
      workspace: { count: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn() },
      household: { findUnique: vi.fn().mockResolvedValue(null) },
      role: { findFirst: vi.fn(), upsert: vi.fn().mockResolvedValue({ id: 'provider-role' }) },
      providerAssignment: { findFirst: vi.fn(), create: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), updateMany: vi.fn() },
      membership: { findMany: vi.fn(), findUnique: vi.fn(), upsert: vi.fn() },
      auditLog: { create: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
      notification: { create: vi.fn() },
      providerAssignmentEvent: { create: vi.fn() },
      intervention: { findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
      maintenanceRequest: { update: vi.fn() },
      householdMaintenance: { findFirst: vi.fn(), update: vi.fn() },
      $transaction: vi.fn(async callback => callback(prisma)),
    };
    notifications = { createNotificationInTransaction: vi.fn() };
    service = new ProvidersService(prisma, notifications);
  });

  it('upserts only the authenticated account profile', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 'u1' });
    prisma.providerProfile.upsert.mockResolvedValue({ id: 'p1', userId: 'u1' });
    const profile = await service.saveProfile('u1', { displayName: ' Provider ', contactName: 'Contact', phone: '+123456789', serviceCategories: ['PLUMBING'] });
    expect(profile.userId).toBe('u1');
    expect(prisma.providerProfile.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'u1' }, create: expect.objectContaining({ userId: 'u1', displayName: 'Provider' }) }));
  });

  it('returns only reviews received by the authenticated provider account', async () => {
    prisma.serviceProvider.findUnique = vi.fn().mockResolvedValue({ id: 'sp-1' });
    prisma.providerReview.findMany.mockResolvedValue([{ id: 'review-1', serviceProviderId: 'sp-1' }]);
    await expect(service.myReviews('provider-user')).resolves.toEqual([{ id: 'review-1', serviceProviderId: 'sp-1' }]);
    expect(prisma.providerReview.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { serviceProviderId: 'sp-1' } }));
  });

  it('limits discovery to active opt-in workspaces and safe fields', async () => {
    prisma.workspace.count.mockResolvedValue(1);
    prisma.workspace.findMany.mockResolvedValue([{ id: 'w1', name: 'Building', description: null, building: { workspaceId: 'w1' }, household: null }]);
    const result = await service.discoverWorkspaces({ type: 'BUILDING', page: 1, limit: 200 });
    expect(prisma.workspace.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ status: 'ACTIVE', isDiscoverable: true, allowProviderAssignments: true, building: { isNot: null } }), take: 50 }));
    expect(result.workspaces[0]).toEqual({ id: 'w1', name: 'Building', description: null, type: 'BUILDING' });
  });

  it('discovers both Living and Building workspaces when no type filter is supplied', async () => {
    prisma.workspace.count.mockResolvedValue(2);
    prisma.workspace.findMany.mockResolvedValue([
      { id: 'living-1', name: 'Living', description: null, building: null, household: { workspaceId: 'living-1' } },
      { id: 'building-1', name: 'Building', description: null, building: { workspaceId: 'building-1' }, household: null },
    ]);
    const result = await service.discoverWorkspaces({ page: 1, limit: 50 });
    expect(prisma.workspace.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: 'ACTIVE', isDiscoverable: true, allowProviderAssignments: true, OR: expect.any(Array) }),
    }));
    expect(result.workspaces.map((workspace: any) => workspace.type)).toEqual(['LIVING', 'BUILDING']);
  });

  it('submits a pending assignment without creating membership and records audit and notification', async () => {
    prisma.providerProfile.findFirst.mockResolvedValue({ id: 'p1', displayName: 'Provider' });
    prisma.workspace.findFirst.mockResolvedValue({ id: 'w1', name: 'Building' });
    prisma.providerAssignment.findFirst.mockResolvedValue(null);
    prisma.providerAssignment.create.mockResolvedValue({ id: 'a1', status: 'PENDING', workspaceId: 'w1' });
    prisma.membership.findMany.mockResolvedValue([{ userId: 'owner1' }]);
    const result = await service.submit('u1', 'w1', {});
    expect(result.id).toBe('a1');
    expect(prisma.membership.findMany).toHaveBeenCalled();
    expect(prisma.providerAssignmentEvent.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ assignmentId: 'a1', actorId: 'u1', status: 'PENDING' }) }));
    expect(prisma.membership.create).toBeUndefined();
    expect(notifications.createNotificationInTransaction).toHaveBeenCalled();
  });

  it('allows independent requests to different workspaces but prevents a duplicate pending request', async () => {
    prisma.providerProfile.findFirst.mockResolvedValue({ id: 'p1', displayName: 'Provider' });
    prisma.workspace.findFirst.mockImplementation(async ({ where }: any) => ({ id: where.id, name: where.id }));
    prisma.providerAssignment.findFirst.mockResolvedValue(null);
    prisma.providerAssignment.create
      .mockResolvedValueOnce({ id: 'a1', status: 'PENDING', workspaceId: 'living-1' })
      .mockResolvedValueOnce({ id: 'a2', status: 'PENDING', workspaceId: 'building-1' });
    prisma.membership.findMany.mockResolvedValue([]);
    await service.submit('u1', 'living-1', {});
    await service.submit('u1', 'building-1', {});
    expect(prisma.providerAssignment.create).toHaveBeenCalledTimes(2);
    expect(prisma.providerAssignment.create.mock.calls.map(([input]: any[]) => input.data.workspaceId)).toEqual(['living-1', 'building-1']);

    prisma.providerAssignment.findFirst.mockResolvedValue({ id: 'a1' });
    await expect(service.submit('u1', 'living-1', {})).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.providerAssignment.create).toHaveBeenCalledTimes(2);
  });

  it('grants a Living PROVIDER membership only after approval', async () => {
    prisma.workspace.findUnique.mockResolvedValue({ id: 'living-1', status: 'ACTIVE' });
    prisma.household.findUnique.mockResolvedValue({ workspaceId: 'living-1' });
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER', permissions: [] } });
    prisma.providerAssignment.findFirst.mockResolvedValue({
      id: 'a1', workspaceId: 'living-1', status: 'PENDING', providerProfile: { isActive: true, user: { id: 'provider1', isActive: true } },
      workspace: { status: 'ACTIVE', allowProviderAssignments: true },
    });
    prisma.providerAssignment.updateMany.mockResolvedValue({ count: 1 });
    prisma.providerAssignment.findUniqueOrThrow.mockResolvedValue({ id: 'a1', workspaceId: 'living-1', status: 'APPROVED' });
    await service.decide('living-1', 'a1', 'owner1', 'APPROVED', {}, false);
    expect(prisma.providerAssignment.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'a1', workspaceId: 'living-1', status: 'PENDING' },
      data: expect.objectContaining({ status: 'APPROVED' }),
    }));
    expect(prisma.membership.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId_workspaceId: { userId: 'provider1', workspaceId: 'living-1' } },
      create: expect.objectContaining({ roleId: 'provider-role', status: 'ACTIVE' }),
    }));
  });

  it('registers an approved Building provider in the existing service-provider directory', async () => {
    prisma.workspace.findUnique.mockResolvedValue({ id: 'building-1', status: 'ACTIVE' });
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER', permissions: [] } });
    prisma.providerAssignment.findFirst.mockResolvedValue({
      id: 'assignment-1', workspaceId: 'building-1', status: 'PENDING',
      providerProfile: {
        id: 'profile-1', displayName: 'Lift Works', companyName: 'Lift Works Ltd',
        contactName: 'Sam Tech', phone: '+21670000000', isActive: true,
        user: { id: 'provider-user-1', isActive: true, email: 'tech@example.test' },
      },
      workspace: { status: 'ACTIVE', allowProviderAssignments: true, building: { workspaceId: 'building-1' } },
    });
    prisma.providerAssignment.updateMany.mockResolvedValue({ count: 1 });
    prisma.providerAssignment.findUniqueOrThrow.mockResolvedValue({ id: 'assignment-1', status: 'APPROVED' });

    await service.decide('building-1', 'assignment-1', 'owner-1', 'APPROVED', {}, false);

    expect(prisma.serviceProvider.findFirst).toHaveBeenCalledWith({
      where: { email: { equals: 'tech@example.test', mode: 'insensitive' } }, select: { id: true, userId: true },
    });
    expect(prisma.serviceProvider.create).toHaveBeenCalledWith({
      data: {
        userId: 'provider-user-1', companyName: 'Lift Works Ltd', contactName: 'Sam Tech',
        phone: '+21670000000', email: 'tech@example.test',
      },
    });
  });

  it('links a matching unlinked directory entry instead of creating a duplicate provider', async () => {
    prisma.workspace.findUnique.mockResolvedValue({ id: 'building-1', status: 'ACTIVE' });
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER', permissions: [] } });
    prisma.providerAssignment.findFirst.mockResolvedValue({
      id: 'assignment-1', workspaceId: 'building-1', status: 'PENDING',
      providerProfile: {
        id: 'profile-1', displayName: 'Lift Works', companyName: null,
        contactName: 'Sam Tech', phone: '+21670000000', isActive: true,
        user: { id: 'provider-user-1', isActive: true, email: 'tech@example.test' },
      },
      workspace: { status: 'ACTIVE', allowProviderAssignments: true, building: { workspaceId: 'building-1' } },
    });
    prisma.providerAssignment.updateMany.mockResolvedValue({ count: 1 });
    prisma.providerAssignment.findUniqueOrThrow.mockResolvedValue({ id: 'assignment-1', status: 'APPROVED' });
    prisma.serviceProvider.findFirst.mockResolvedValue({ id: 'provider-record-existing', userId: null });

    await service.decide('building-1', 'assignment-1', 'owner-1', 'APPROVED', {}, false);

    expect(prisma.serviceProvider.update).toHaveBeenCalledWith({
      where: { id: 'provider-record-existing' },
      data: {
        userId: 'provider-user-1', companyName: 'Lift Works', contactName: 'Sam Tech',
        phone: '+21670000000', email: 'tech@example.test',
      },
    });
    expect(prisma.serviceProvider.create).not.toHaveBeenCalled();
  });

  it('rejects only the requested workspace assignment and leaves other requests untouched', async () => {
    prisma.workspace.findUnique.mockResolvedValue({ id: 'building-1', status: 'ACTIVE' });
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER', permissions: [] } });
    prisma.providerAssignment.findFirst.mockResolvedValue({
      id: 'a2', workspaceId: 'building-1', status: 'PENDING', providerProfile: { isActive: true, user: { id: 'provider1', isActive: true } },
      workspace: { status: 'ACTIVE', allowProviderAssignments: true },
    });
    prisma.providerAssignment.updateMany.mockResolvedValue({ count: 1 });
    prisma.providerAssignment.findUniqueOrThrow.mockResolvedValue({ id: 'a2', workspaceId: 'building-1', status: 'REJECTED' });
    await service.decide('building-1', 'a2', 'building-owner', 'REJECTED', { rejectionReason: 'Not in our service area' }, false);
    expect(prisma.providerAssignment.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'a2', workspaceId: 'building-1' } }));
    expect(prisma.providerAssignment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'a2', workspaceId: 'building-1', status: 'PENDING' }, data: expect.objectContaining({ status: 'REJECTED' }) }));
    expect(prisma.providerAssignment.updateMany.mock.calls[0][0].where).not.toHaveProperty('providerProfileId');
  });

  it('does not expose intervention data without an approved active assignment', async () => {
    prisma.providerAssignment.findFirst.mockResolvedValue(null);
    await expect(service.operations('u1', 'a1')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.intervention.findMany).not.toHaveBeenCalled();
  });

  it('hides another user assignment detail', async () => {
    prisma.providerAssignment.findFirst.mockResolvedValue(null);
    await expect(service.getMyAssignment('u2', 'a1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('does not grant assignment review to every MANAGER', async () => {
    prisma.workspace.findUnique.mockResolvedValue({ id: 'w1', status: 'ACTIVE' });
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'MANAGER', permissions: [{ code: 'workspace:view' }] } });
    await expect(service.listWorkspaceRequests('w1', 'manager1', false)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows a MANAGER with the explicit review permission', async () => {
    prisma.workspace.findUnique.mockResolvedValue({ id: 'w1', status: 'ACTIVE' });
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'MANAGER', permissions: [{ code: 'provider_assignments:review' }] } });
    prisma.providerAssignment.findMany.mockResolvedValue([]);
    await expect(service.listWorkspaceRequests('w1', 'manager1', false)).resolves.toEqual([]);
  });

  it('lists approved provider assignments only when explicitly requested', async () => {
    prisma.workspace.findUnique.mockResolvedValue({ id: 'living-1', status: 'ACTIVE' });
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER', permissions: [] } });
    prisma.providerAssignment.findMany.mockResolvedValue([]);
    await service.listWorkspaceRequests('living-1', 'owner1', false, 'APPROVED');
    expect(prisma.providerAssignment.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { workspaceId: 'living-1', status: 'APPROVED' },
    }));
  });

  it('lets an assigned Living provider start work then marks done as awaiting owner confirmation', async () => {
    const activeAssignment = { id: 'assignment-1', workspaceId: 'living-1', status: 'APPROVED', workspace: { household: { workspaceId: 'living-1' } } };
    prisma.providerAssignment.findFirst.mockResolvedValue(activeAssignment);
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'PROVIDER', permissions: [{ code: 'living:maintenance:view_assigned' }, { code: 'living:maintenance:update_assigned' }] } });
    prisma.householdMaintenance.findFirst.mockResolvedValue({ id: 'request-1', householdId: 'living-1', providerAssignmentId: 'assignment-1', status: 'SUBMITTED' });
    prisma.householdMaintenance.update.mockResolvedValue({ id: 'request-1', status: 'IN_PROGRESS' });
    await service.updateLivingRequest('provider-1', 'assignment-1', 'request-1', 'IN_PROGRESS');
    expect(prisma.householdMaintenance.update).toHaveBeenLastCalledWith(expect.objectContaining({ data: { status: 'IN_PROGRESS', resolvedAt: null } }));

    prisma.householdMaintenance.findFirst.mockResolvedValue({ id: 'request-1', householdId: 'living-1', providerAssignmentId: 'assignment-1', status: 'IN_PROGRESS' });
    prisma.householdMaintenance.update.mockResolvedValue({ id: 'request-1', status: 'AWAITING_OWNER_CONFIRMATION' });
    const done = await service.updateLivingRequest('provider-1', 'assignment-1', 'request-1', 'RESOLVED');
    expect(done.status).toBe('AWAITING_OWNER_CONFIRMATION');
    expect(prisma.householdMaintenance.update).toHaveBeenLastCalledWith(expect.objectContaining({ data: { status: 'AWAITING_OWNER_CONFIRMATION', resolvedAt: expect.any(Date) } }));
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'LIVING_SERVICE_WORK_DONE', userId: 'provider-1' }) }));
  });

  it('does not let provider mark work done before starting or update another assignment’s request', async () => {
    prisma.providerAssignment.findFirst.mockResolvedValue({ id: 'assignment-1', workspaceId: 'living-1', status: 'APPROVED', workspace: { household: { workspaceId: 'living-1' } } });
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'PROVIDER', permissions: [{ code: 'living:maintenance:view_assigned' }, { code: 'living:maintenance:update_assigned' }] } });
    prisma.householdMaintenance.findFirst.mockResolvedValue({ id: 'request-1', householdId: 'living-1', providerAssignmentId: 'assignment-1', status: 'SUBMITTED' });
    await expect(service.updateLivingRequest('provider-1', 'assignment-1', 'request-1', 'RESOLVED')).rejects.toBeInstanceOf(BadRequestException);
    prisma.householdMaintenance.findFirst.mockResolvedValue(null);
    await expect(service.updateLivingRequest('provider-1', 'assignment-1', 'foreign-request', 'IN_PROGRESS')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.householdMaintenance.update).not.toHaveBeenCalled();
  });

  it('keeps building work awaiting owner confirmation after the provider completes it', async () => {
    prisma.providerAssignment.findFirst.mockResolvedValue({
      id: 'assignment-1', workspaceId: 'building-1', status: 'APPROVED', workspace: { household: null },
    });
    prisma.intervention.findFirst.mockResolvedValue({
      id: 'intervention-1', maintenanceRequestId: 'request-1', status: 'IN_PROGRESS', progress: 45,
    });
    prisma.intervention.update.mockResolvedValue({ id: 'intervention-1', status: 'COMPLETED', progress: 100 });

    const result = await service.updateOperation('provider-1', 'assignment-1', 'intervention-1', { status: 'COMPLETED', progress: 100 });

    expect(result.status).toBe('COMPLETED');
    expect(prisma.maintenanceRequest.update).toHaveBeenCalledWith({ where: { id: 'request-1' }, data: { status: 'IN_PROGRESS' } });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'INTERVENTION_STATUS_IN_PROGRESS_TO_COMPLETED' }),
    }));
  });

  it('does not let an assigned Building provider complete work before starting it', async () => {
    prisma.providerAssignment.findFirst.mockResolvedValue({
      id: 'assignment-1', workspaceId: 'building-1', status: 'APPROVED', workspace: { household: null },
    });
    prisma.intervention.findFirst.mockResolvedValue({ id: 'intervention-1', status: 'SCHEDULED', progress: 0 });
    await expect(service.updateOperation('provider-1', 'assignment-1', 'intervention-1', { status: 'COMPLETED', progress: 100 }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.intervention.update).not.toHaveBeenCalled();
  });
});
