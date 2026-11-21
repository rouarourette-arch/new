import { PlatformAdminService } from './admin.service.js';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('PlatformAdminService', () => {
  let service: PlatformAdminService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      user: {
        count: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      workspace: {
        count: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      building: {
        count: vi.fn(),
      },
      household: {
        count: vi.fn(),
      },
      householdExpense: {
        count: vi.fn().mockResolvedValue(5),
      },
      buildingExpense: {
        count: vi.fn().mockResolvedValue(5),
      },
      maintenanceRequest: {
        count: vi.fn(),
      },
      auditLog: {
        count: vi.fn(),
        create: vi.fn(),
      },
      role: {
        findMany: vi.fn(),
      },
    };

    service = new PlatformAdminService(mockPrisma);
  });

  it('aggregates platform metrics and monitoring overview', async () => {
    mockPrisma.user.count.mockResolvedValueOnce(50).mockResolvedValueOnce(45);
    mockPrisma.workspace.count.mockResolvedValueOnce(20).mockResolvedValueOnce(18).mockResolvedValueOnce(2);
    mockPrisma.building.count.mockResolvedValue(10);
    mockPrisma.household.count.mockResolvedValue(10);
    mockPrisma.maintenanceRequest.count.mockResolvedValue(3);
    mockPrisma.auditLog.count.mockResolvedValue(120);

    const stats = await service.getStats();

    expect(stats.users.total).toBe(50);
    expect(stats.users.active).toBe(45);
    expect(stats.users.inactive).toBe(5);
    expect(stats.workspaces.buildings).toBe(10);
    expect(stats.workspaces.households).toBe(10);
    expect(stats.operations.pendingMaintenanceRequests).toBe(3);
    expect(stats.operations.totalAuditEventsLogged).toBe(120);
  });

  it('lists platform users with search and pagination', async () => {
    mockPrisma.user.findMany.mockResolvedValue([
      {
        id: 'u-1',
        fullName: 'Alice Smith',
        email: 'alice@example.com',
        phone: null,
        isActive: true,
        createdAt: new Date(),
        platformAdmin: null,
        _count: { memberships: 2 },
      },
    ]);
    mockPrisma.user.count.mockResolvedValue(1);

    const res = await service.findAllUsers({ search: 'Alice' });

    expect(res.items.length).toBe(1);
    expect(res.items[0].fullName).toBe('Alice Smith');
    expect(res.items[0].isPlatformAdmin).toBe(false);
  });

  it('prevents platform administrator from suspending their own account', async () => {
    await expect(
      service.updateUserStatus('admin-1', 'admin-1', { isActive: false }),
    ).rejects.toThrow(BadRequestException);
  });

  it('activates or suspends a regular user account and records audit event', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'u-2', email: 'user2@example.com' });
    mockPrisma.user.update.mockResolvedValue({ id: 'u-2', email: 'user2@example.com', isActive: false });

    const res = await service.updateUserStatus('admin-1', 'u-2', { isActive: false });

    expect(res.isActive).toBe(false);
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'PLATFORM_USER_STATUS_UPDATED',
          entityId: 'u-2',
          userId: 'admin-1',
        }),
      }),
    );
  });

  it('updates workspace status and records audit log', async () => {
    mockPrisma.workspace.findUnique.mockResolvedValue({ id: 'ws-1', status: 'ACTIVE' });
    mockPrisma.workspace.update.mockResolvedValue({ id: 'ws-1', status: 'SUSPENDED' });

    const res = await service.updateWorkspaceStatus('admin-1', 'ws-1', { status: 'SUSPENDED' });

    expect(res.status).toBe('SUSPENDED');
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'PLATFORM_WORKSPACE_STATUS_UPDATED',
          entityId: 'ws-1',
          userId: 'admin-1',
        }),
      }),
    );
  });
});

