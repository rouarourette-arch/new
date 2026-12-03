import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ProvidersService } from './providers.service.js';

describe('ProvidersService', () => {
  let service: ProvidersService;
  let prisma: any;
  let notifications: any;

  beforeEach(() => {
    prisma = {
      user: { findFirst: vi.fn() },
      providerProfile: { findUnique: vi.fn(), findFirst: vi.fn(), upsert: vi.fn() },
      workspace: { count: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn() },
      providerAssignment: { findFirst: vi.fn(), create: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), updateMany: vi.fn() },
      membership: { findMany: vi.fn(), findUnique: vi.fn() },
      auditLog: { create: vi.fn() },
      notification: { create: vi.fn() },
      providerAssignmentEvent: { create: vi.fn() },
      intervention: { findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
      maintenanceRequest: { update: vi.fn() },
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

  it('decides a request only within its own workspace and creates no membership', async () => {
    prisma.workspace.findUnique.mockResolvedValue({ id: 'living-1', status: 'ACTIVE' });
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
    expect(prisma.membership.create).toBeUndefined();
    expect(prisma.membership.update).toBeUndefined();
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
});
