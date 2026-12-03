import { ConflictException, ForbiddenException } from '@nestjs/common';
import { JoinRequestsService } from './join-requests.service.js';

describe('JoinRequestsService', () => {
  let service: JoinRequestsService;
  let tx: any;
  let prisma: any;

  beforeEach(() => {
    tx = {
      user: { findUnique: vi.fn().mockResolvedValue({ onboardingJourney: 'LIVING_MEMBER' }) },
      workspace: { findUnique: vi.fn() },
      membership: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn() },
      joinRequest: { create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
      role: { findFirst: vi.fn() },
      auditLog: { create: vi.fn() },
      notification: { create: vi.fn(), createMany: vi.fn() },
    };
    prisma = {
      ...tx,
      $transaction: vi.fn(async (callback: (client: any) => unknown) => callback(tx)),
    };
    service = new JoinRequestsService(prisma);
  });

  it('rejects submission when discovery or requests are disabled', async () => {
    tx.workspace.findUnique.mockResolvedValue({
      id: 'workspace-1', name: 'Private', status: 'ACTIVE',
      isDiscoverable: false, allowJoinRequests: false,
      building: null, household: { workspaceId: 'workspace-1' },
    });
    await expect(service.submit('user-1', 'workspace-1')).rejects.toBeInstanceOf(ConflictException);
    expect(tx.joinRequest.create).not.toHaveBeenCalled();
  });

  it('creates a pending LIVING request and records audit without making a membership', async () => {
    tx.user.findUnique.mockResolvedValue({ onboardingJourney: 'LIVING_MEMBER' });
    tx.workspace.findUnique.mockResolvedValue({
      id: 'workspace-1', name: 'Living', status: 'ACTIVE',
      isDiscoverable: true, allowJoinRequests: true,
      building: null, household: { workspaceId: 'workspace-1' },
    });
    tx.membership.findUnique.mockResolvedValue(null);
    tx.joinRequest.create.mockResolvedValue({
      id: 'request-1', status: 'PENDING', createdAt: new Date(),
      reviewerId: null, reviewedAt: null, rejectionReason: null, cancelledAt: null,
    });
    tx.membership.findMany.mockResolvedValue([{ userId: 'owner-1' }]);
    tx.auditLog.create.mockResolvedValue({});
    tx.notification.createMany.mockResolvedValue({ count: 1 });

    const result = await service.submit('user-1', 'workspace-1');
    expect(result.status).toBe('PENDING');
    expect(result.workspace.type).toBe('LIVING');
    expect(tx.joinRequest.create).toHaveBeenCalledWith({
      data: { requesterId: 'user-1', workspaceId: 'workspace-1' },
    });
    expect(tx.membership.create).not.toHaveBeenCalled();
    expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'JOIN_REQUEST_SUBMITTED' }),
    }));
  });

  it('rejects cross-type requests and creates no join request', async () => {
    tx.user.findUnique.mockResolvedValue({ onboardingJourney: 'LIVING_MEMBER' });
    tx.workspace.findUnique.mockResolvedValue({
      id: 'building-1', name: 'Building', status: 'ACTIVE', isDiscoverable: true,
      allowJoinRequests: true, building: { workspaceId: 'building-1' }, household: null,
    });
    await expect(service.submit('user-1', 'building-1')).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.joinRequest.create).not.toHaveBeenCalled();
    tx.user.findUnique.mockResolvedValue({ onboardingJourney: 'BUILDINGS_MEMBER' });
    tx.workspace.findUnique.mockResolvedValue({
      id: 'living-1', name: 'Living', status: 'ACTIVE', isDiscoverable: true,
      allowJoinRequests: true, building: null, household: { workspaceId: 'living-1' },
    });
    await expect(service.submit('user-2', 'living-1')).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.joinRequest.create).not.toHaveBeenCalled();
  });

  it('does not expose requests from other users in status lookup', async () => {
    tx.joinRequest.findFirst.mockResolvedValue(null);
    await expect(service.findMine('user-1', 'request-2')).rejects.toThrow('Join request not found');
    expect(tx.joinRequest.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'request-2', requesterId: 'user-1' },
    }));
  });

  it('only allows an active OWNER or a permission-bearing member to review', async () => {
    tx.workspace.findUnique.mockResolvedValue({ id: 'workspace-1' });
    tx.membership.findUnique.mockResolvedValue({
      status: 'ACTIVE', role: { name: 'MANAGER', permissions: [{ code: 'workspace:edit' }] },
    });
    await expect(service.listPending('workspace-1', 'manager-1'))
      .rejects.toBeInstanceOf(ForbiddenException);
    tx.membership.findUnique.mockResolvedValue({
      status: 'ACTIVE', role: { name: 'MANAGER', permissions: [{ code: 'members:review_join_requests' }] },
    });
    tx.joinRequest.findMany.mockResolvedValue([]);
    await expect(service.listPending('workspace-1', 'manager-1')).resolves.toEqual({ requests: [] });
  });

  it('rejects approval if membership already exists and does not reactivate it', async () => {
    tx.joinRequest.findFirst.mockResolvedValue({
      id: 'request-1', requesterId: 'user-1', status: 'PENDING', createdAt: new Date(),
      workspace: { name: 'Building', status: 'ACTIVE', isDiscoverable: true, allowJoinRequests: true,
        building: { workspaceId: 'workspace-1' }, household: null },
    });
    tx.workspace.findUnique.mockResolvedValue({ id: 'workspace-1' });
    tx.membership.findUnique
      .mockResolvedValueOnce({ status: 'ACTIVE', role: { name: 'OWNER', permissions: [] } })
      .mockResolvedValueOnce({ status: 'LEFT' });
    await expect(service.approve('workspace-1', 'request-1', 'owner-1'))
      .rejects.toBeInstanceOf(ConflictException);
    expect(tx.membership.create).not.toHaveBeenCalled();
  });
});
