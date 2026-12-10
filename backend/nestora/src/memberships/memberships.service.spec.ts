import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { MembershipsService } from './memberships.service.js';

describe('MembershipsService', () => {
  let service: MembershipsService;
  let tx: any;
  let prisma: any;

  const resident = { id: 'role-resident', name: 'RESIDENT', workspaceId: null, isCustom: false, permissions: [{ id: 'p1', code: 'workspace:view' }] };
  const manager = { id: 'role-manager', name: 'MANAGER', workspaceId: null, isCustom: false, permissions: [{ id: 'p2', code: 'workspace:view' }] };
  const member = (role = resident, status = 'ACTIVE', userId = 'member-id') => ({
    id: 'membership-id', userId, workspaceId: 'workspace-id', roleId: role.id,
    status, joinedAt: new Date(), role, user: { isActive: true },
  });
  const returned = (role = resident, status = 'ACTIVE', userId = 'member-id') => ({
    id: 'membership-id', userId, status, joinedAt: new Date(),
    user: { id: userId, fullName: 'Member', email: 'member@example.com', avatar: null, phone: null, emergencyContactName: null, emergencyContactRelation: null, emergencyContactPhone: null },
    role: { id: role.id, name: role.name, isCustom: role.isCustom, permissions: role.permissions },
  });

  beforeEach(() => {
    tx = {
      workspace: { findUnique: vi.fn().mockResolvedValue({ status: 'ACTIVE', building: { workspaceId: 'workspace-id' }, household: null }) },
      membership: {
        findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn(), count: vi.fn().mockResolvedValue(1),
      },
      role: { findFirst: vi.fn() },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
      notification: { create: vi.fn().mockResolvedValue({}) },
    };
    prisma = {
      ...tx,
      $transaction: vi.fn(async (callback: (client: any) => unknown) => callback(tx)),
    };
    service = new MembershipsService(prisma);
  });

  it('lists members with assigned role and effective permissions', async () => {
    tx.membership.findMany.mockResolvedValue([{
      ...returned(resident),
      user: { id: 'member-id', fullName: 'Member', email: 'member@example.com', avatar: 'data:image/jpeg;base64,/9j/', phone: '+21600000000', emergencyContactName: 'Sam', emergencyContactRelation: 'Sibling', emergencyContactPhone: '+21600000001' },
    }]);
    const result = await service.findAll('workspace-id');
    expect(result[0].role.name).toBe('RESIDENT');
    expect(result[0].role.permissions).toContain('workspace:view');
    expect(result[0].user).toMatchObject({
      avatar: 'data:image/jpeg;base64,/9j/',
      phone: '+21600000000',
      emergencyContactName: 'Sam',
      emergencyContactRelation: 'Sibling',
      emergencyContactPhone: '+21600000001',
    });
  });

  it('promotes an active RESIDENT to MANAGER for the OWNER and audits/notifies', async () => {
    tx.membership.findFirst.mockResolvedValue(member());
    tx.membership.findUnique.mockResolvedValue({
      status: 'ACTIVE', role: { name: 'OWNER', permissions: [] },
    });
    tx.role.findFirst.mockResolvedValue(manager);
    tx.membership.update.mockResolvedValue(returned(manager));
    const result = await service.update('workspace-id', 'membership-id', 'owner-id', { roleId: manager.id });
    expect(result.role.name).toBe('MANAGER');
    expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'MEMBERSHIP_PROMOTED_TO_MANAGER' }) }));
    expect(tx.notification.create).toHaveBeenCalled();
  });

  it('rejects MANAGER and RESIDENT in Living and ROOMMATE in Building at assignment time', async () => {
    tx.workspace.findUnique.mockResolvedValue({ status: 'ACTIVE', building: null, household: { workspaceId: 'workspace-id' } });
    tx.membership.findFirst.mockResolvedValue(member());
    tx.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER', permissions: [] } });
    tx.role.findFirst.mockResolvedValue(manager);
    await expect(service.update('workspace-id', 'membership-id', 'owner-id', { roleId: manager.id }))
      .rejects.toThrow('MANAGER is only valid in a BUILDING workspace');

    const buildingResident = { ...resident, id: 'role-building-resident', name: 'RESIDENT' };
    tx.role.findFirst.mockResolvedValue(buildingResident);
    await expect(service.update('workspace-id', 'membership-id', 'owner-id', { roleId: buildingResident.id }))
      .rejects.toThrow('RESIDENT is only valid in a BUILDING workspace');

    tx.workspace.findUnique.mockResolvedValue({ status: 'ACTIVE', building: { workspaceId: 'workspace-id' }, household: null });
    const livingRoommate = { ...resident, id: 'role-roommate', name: 'ROOMMATE' };
    tx.role.findFirst.mockResolvedValue(livingRoommate);
    await expect(service.update('workspace-id', 'membership-id', 'owner-id', { roleId: livingRoommate.id }))
      .rejects.toThrow('ROOMMATE is only valid in a LIVING workspace');
    expect(tx.membership.update).not.toHaveBeenCalled();
  });

  it('does not let a default MANAGER assign MANAGER or another role without roles:assign', async () => {
    tx.membership.findFirst.mockResolvedValue(member());
    tx.membership.findUnique.mockResolvedValue({
      status: 'ACTIVE', role: { name: 'MANAGER', permissions: [{ code: 'members:update_status' }] },
    });
    await expect(service.update('workspace-id', 'membership-id', 'manager-id', { roleId: manager.id }))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.membership.update).not.toHaveBeenCalled();
  });

  it('blocks self-promotion, direct OWNER assignment and platform-role assignment', async () => {
    tx.membership.findFirst.mockResolvedValue(member(resident, 'ACTIVE', 'operator-id'));
    await expect(service.update('workspace-id', 'membership-id', 'operator-id', { roleId: manager.id }))
      .rejects.toBeInstanceOf(BadRequestException);

    tx.membership.findFirst.mockResolvedValue(member());
    tx.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER', permissions: [] } });
    tx.role.findFirst.mockResolvedValue({ ...manager, name: 'OWNER' });
    await expect(service.update('workspace-id', 'membership-id', 'owner-id', { roleId: manager.id }))
      .rejects.toBeInstanceOf(BadRequestException);

    tx.role.findFirst.mockResolvedValue({ ...manager, name: 'PLATFORM_ADMIN' });
    await expect(service.update('workspace-id', 'membership-id', 'owner-id', { roleId: manager.id }))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('demotes a MANAGER only to the workspace default role', async () => {
    tx.membership.findFirst.mockResolvedValue(member(manager));
    tx.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER', permissions: [] } });
    tx.role.findFirst.mockResolvedValue(resident);
    tx.membership.update.mockResolvedValue(returned(resident));
    const result = await service.update('workspace-id', 'membership-id', 'owner-id', { roleId: resident.id });
    expect(result.role.name).toBe('RESIDENT');
    expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'MEMBERSHIP_DEMOTED_FROM_MANAGER' }) }));
  });

  it('refuses to restore LEFT membership or assign roles to inactive accounts', async () => {
    tx.membership.findFirst.mockResolvedValue(member(resident, 'LEFT'));
    await expect(service.update('workspace-id', 'membership-id', 'owner-id', { status: 'ACTIVE' }))
      .rejects.toBeInstanceOf(ConflictException);

    tx.membership.findFirst.mockResolvedValue({ ...member(), user: { isActive: false } });
    tx.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER', permissions: [] } });
    await expect(service.update('workspace-id', 'membership-id', 'owner-id', { roleId: manager.id }))
      .rejects.toBeInstanceOf(ConflictException);
  });
});
