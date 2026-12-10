import { RolesService } from './roles.service.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

describe('RolesService', () => {
  let service: RolesService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      permission: {
        findMany: vi.fn(),
      },
      role: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      membership: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
      },
      workspace: { findUnique: vi.fn() },
      notification: { createMany: vi.fn() },
      auditLog: {
        create: vi.fn(),
      },
    };

    service = new RolesService(mockPrisma);
    mockPrisma.workspace.findUnique.mockResolvedValue({ building: { workspaceId: 'ws-1' }, household: null });
  });

  describe('getAllPermissions', () => {
    it('returns all system permissions', async () => {
      mockPrisma.permission.findMany.mockResolvedValue([
        { id: 'p1', code: 'workspace:view' },
        { id: 'p2', code: 'workspace:edit' },
      ]);

      const result = await service.getAllPermissions();
      expect(result).toHaveLength(2);
      expect(result[0].code).toBe('workspace:view');
    });
  });

  describe('getAvailableRoles', () => {
    it('returns global predefined and workspace-specific roles', async () => {
      mockPrisma.role.findMany.mockResolvedValue([
        { id: 'r1', name: 'MANAGER', workspaceId: null, permissions: [] },
        { id: 'r2', name: 'CUSTOM_ROLE', workspaceId: 'ws-1', permissions: [] },
        { id: 'r3', name: 'RESIDENT', workspaceId: null, permissions: [] },
      ]);
      mockPrisma.workspace.findUnique.mockResolvedValue({ building: { workspaceId: 'ws-1' }, household: null });
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER', permissions: [] } });

      const result = await service.getAvailableRoles('ws-1', 'owner-id');
      expect(result).toHaveLength(3);
      expect(result.map((role) => role.name)).not.toContain('OWNER');
      expect(mockPrisma.role.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [{ workspaceId: null }, { workspaceId: 'ws-1' }],
          },
        }),
      );
    });

    it('returns no assignable roles to a default MANAGER without roles:assign', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({ building: { workspaceId: 'ws-1' }, household: null });
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'MANAGER', permissions: [{ code: 'roles:view' }] } });
      await expect(service.getAvailableRoles('ws-1', 'manager-id')).resolves.toEqual([]);
      expect(mockPrisma.role.findMany).not.toHaveBeenCalled();
    });

    it('offers MANAGER in Building and excludes it in Living while keeping each member role type-specific', async () => {
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER', permissions: [] } });
      mockPrisma.role.findMany.mockResolvedValue([
        { id: 'manager', name: 'MANAGER', workspaceId: null, permissions: [] },
        { id: 'resident', name: 'RESIDENT', workspaceId: null, permissions: [] },
        { id: 'roommate', name: 'ROOMMATE', workspaceId: null, permissions: [] },
      ]);
      mockPrisma.workspace.findUnique.mockResolvedValue({ building: { workspaceId: 'ws-1' }, household: null });
      const buildingRoles = await service.getAvailableRoles('ws-1', 'owner-id');
      expect(buildingRoles.map((role) => role.name)).toEqual(['MANAGER', 'RESIDENT']);

      mockPrisma.workspace.findUnique.mockResolvedValue({ building: null, household: { workspaceId: 'ws-1' } });
      const livingRoles = await service.getAvailableRoles('ws-1', 'owner-id');
      expect(livingRoles.map((role) => role.name)).toEqual(['ROOMMATE']);
    });
  });

  describe('getInvitationRoles', () => {
    it('filters invitation choices by workspace type and excludes privileged roles', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({ building: { workspaceId: 'ws-1' }, household: null });
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER', permissions: [] } });
      mockPrisma.role.findMany.mockResolvedValue([
        { id: 'owner', name: 'OWNER', workspaceId: null, permissions: [] },
        { id: 'manager', name: 'MANAGER', workspaceId: null, permissions: [] },
        { id: 'provider', name: 'PROVIDER', workspaceId: null, permissions: [] },
        { id: 'resident', name: 'RESIDENT', workspaceId: null, permissions: [] },
        { id: 'roommate', name: 'ROOMMATE', workspaceId: null, permissions: [] },
        { id: 'custom', name: 'BUILDING_HELPER', isCustom: true, workspaceId: 'ws-1', permissions: [] },
      ]);
      const roles = await service.getInvitationRoles('ws-1', 'owner1');
      expect(roles.map(role => role.name)).toEqual(['RESIDENT', 'BUILDING_HELPER']);
    });
  });

  describe('createCustomRole', () => {
    it('creates custom role when requested by OWNER', async () => {
      mockPrisma.role.findFirst.mockResolvedValue(null); // No duplicate
      mockPrisma.permission.findMany.mockResolvedValue([
        { id: 'p1', code: 'maintenance:view' },
        { id: 'p2', code: 'maintenance:process' },
      ]);
      mockPrisma.membership.findUnique.mockResolvedValue({
        status: 'ACTIVE',
        role: { name: 'OWNER', permissions: [] },
      });
      mockPrisma.role.create.mockResolvedValue({
        id: 'r-custom',
        name: 'MAINTENANCE_SUPERVISOR',
        isCustom: true,
        workspaceId: 'ws-1',
        permissions: [{ code: 'maintenance:view' }, { code: 'maintenance:process' }],
      });
      mockPrisma.auditLog.create.mockResolvedValue({ id: 'audit-1' });

      const result = await service.createCustomRole(
        'ws-1',
        'owner-user-id',
        {
          name: 'Maintenance_Supervisor',
          description: 'Supervisor role',
          permissionCodes: ['maintenance:view', 'maintenance:process'],
        },
        false,
      );

      expect(result.id).toBe('r-custom');
      expect(result.name).toBe('MAINTENANCE_SUPERVISOR');
      expect(mockPrisma.auditLog.create).toHaveBeenCalled();
    });

    it('rejects duplicate role name within workspace', async () => {
      mockPrisma.role.findFirst.mockResolvedValue({ id: 'existing-role' });

      await expect(
        service.createCustomRole('ws-1', 'user-1', {
          name: 'OWNER',
          permissionCodes: ['workspace:view'],
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects platform-only names and permissions on workspace roles', async () => {
      await expect(
        service.createCustomRole('ws-1', 'owner-id', {
          name: 'PLATFORM_ADMIN', permissionCodes: ['workspace:view'],
        }, true),
      ).rejects.toThrow(BadRequestException);

      mockPrisma.role.findFirst.mockResolvedValue(null);
      mockPrisma.permission.findMany.mockResolvedValue([
        { id: 'admin-permission', code: 'admin:configure' },
      ]);
      await expect(
        service.createCustomRole('ws-1', 'admin-id', {
          name: 'PLATFORM_ACCESS', permissionCodes: ['admin:configure'],
        }, true),
      ).rejects.toThrow(BadRequestException);
    });

    it('prevents privilege escalation when non-owner grants unheld permissions', async () => {
      mockPrisma.role.findFirst.mockResolvedValue(null);
      mockPrisma.permission.findMany.mockResolvedValue([
        { id: 'p1', code: 'workspace:view' },
        { id: 'p2', code: 'workspace:edit' },
      ]);
      mockPrisma.membership.findUnique.mockResolvedValue({
        status: 'ACTIVE',
        role: {
          name: 'RESIDENT',
          permissions: [{ code: 'workspace:view' }], // only has view, lacks edit
        },
      });

      await expect(
        service.createCustomRole('ws-1', 'resident-id', {
          name: 'ELEVATED_ROLE',
          permissionCodes: ['workspace:view', 'workspace:edit'],
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects Building-only permissions in Living and accepts shared permissions in both types', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({ building: null, household: { workspaceId: 'ws-1' } });
      mockPrisma.role.findFirst.mockResolvedValue(null);
      mockPrisma.permission.findMany.mockResolvedValue([{ id: 'p1', code: 'maintenance:view' }]);
      await expect(service.createCustomRole('ws-1', 'owner-id', {
        name: 'LIVING_BUILDING_PERMISSION', permissionCodes: ['maintenance:view'],
      }, true)).rejects.toThrow(/incompatible with LIVING.*maintenance:view/);

      mockPrisma.workspace.findUnique.mockResolvedValue({ building: { workspaceId: 'ws-1' }, household: null });
      mockPrisma.permission.findMany.mockResolvedValue([{ id: 'p3', code: 'tasks:create' }]);
      await expect(service.createCustomRole('ws-1', 'owner-id', {
        name: 'BUILDING_LIVING_PERMISSION', permissionCodes: ['tasks:create'],
      }, true)).rejects.toThrow(/incompatible with BUILDING.*tasks:create/);

      mockPrisma.workspace.findUnique.mockResolvedValue({ building: null, household: { workspaceId: 'ws-1' } });
      mockPrisma.permission.findMany.mockResolvedValue([{ id: 'p2', code: 'workspace:view' }]);
      mockPrisma.role.create.mockResolvedValue({ id: 'r1', name: 'LIVING_SHARED', isCustom: true, workspaceId: 'ws-1', permissions: [] });
      mockPrisma.auditLog.create.mockResolvedValue({});
      await expect(service.createCustomRole('ws-1', 'owner-id', {
        name: 'LIVING_SHARED', permissionCodes: ['workspace:view'],
      }, true)).resolves.toMatchObject({ name: 'LIVING_SHARED' });

      mockPrisma.workspace.findUnique.mockResolvedValue({ building: { workspaceId: 'ws-1' }, household: null });
      mockPrisma.role.create.mockResolvedValue({ id: 'r2', name: 'BUILDING_SHARED', isCustom: true, workspaceId: 'ws-1', permissions: [] });
      await expect(service.createCustomRole('ws-1', 'owner-id', {
        name: 'BUILDING_SHARED', permissionCodes: ['workspace:view'],
      }, true)).resolves.toMatchObject({ name: 'BUILDING_SHARED' });
    });
  });

  describe('updateCustomRole', () => {
    it('audits and notifies active users when role permissions change', async () => {
      mockPrisma.role.findUnique.mockResolvedValue({
        id: 'custom-role', name: 'CUSTOM', isCustom: true, workspaceId: 'ws-1',
        permissions: [{ id: 'old', code: 'maintenance:view' }],
      });
      mockPrisma.permission.findMany.mockResolvedValue([
        { id: 'new', code: 'maintenance:process' },
      ]);
      mockPrisma.membership.findUnique.mockResolvedValue({
        status: 'ACTIVE', role: { name: 'OWNER', permissions: [] },
      });
      mockPrisma.role.update.mockResolvedValue({ id: 'custom-role', name: 'CUSTOM', permissions: [] });
      mockPrisma.membership.findMany.mockResolvedValue([{ userId: 'member-1' }]);

      await service.updateCustomRole('ws-1', 'custom-role', 'owner-1', {
        permissionCodes: ['maintenance:process'],
      });
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ action: 'ROLE_PERMISSIONS_UPDATED' }),
      }));
      expect(mockPrisma.notification.createMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.arrayContaining([expect.objectContaining({ userId: 'member-1', type: 'ROLE_PERMISSIONS_UPDATED' })]),
      }));
    });

    it('rejects modifying predefined global roles', async () => {
      mockPrisma.role.findUnique.mockResolvedValue({
        id: 'global-owner',
        isCustom: false,
        workspaceId: null,
      });

      await expect(
        service.updateCustomRole('ws-1', 'global-owner', 'user-1', {
          name: 'HACKED_OWNER',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it.each([
      ['LIVING', { building: null, household: { workspaceId: 'ws-1' } }, 'documents:manage', 'Building'],
      ['BUILDING', { building: { workspaceId: 'ws-1' }, household: null }, 'tasks:create', 'Living'],
    ])('rejects %s-incompatible permissions when updating a custom role', async (_type, workspace, code, _label) => {
      mockPrisma.workspace.findUnique.mockResolvedValue(workspace);
      mockPrisma.role.findUnique.mockResolvedValue({
        id: 'custom-role', name: 'CUSTOM', isCustom: true, workspaceId: 'ws-1', permissions: [],
      });
      mockPrisma.permission.findMany.mockResolvedValue([{ id: 'p1', code }]);
      await expect(service.updateCustomRole('ws-1', 'custom-role', 'owner-id', {
        permissionCodes: [code],
      }, true)).rejects.toThrow(new RegExp(`incompatible with ${_type}.*${code}`));
      expect(mockPrisma.role.update).not.toHaveBeenCalled();
    });
  });

  describe('deleteCustomRole', () => {
    it('deletes custom role when no active members are assigned', async () => {
      mockPrisma.role.findUnique.mockResolvedValue({
        id: 'custom-r1',
        name: 'UNUSED_ROLE',
        isCustom: true,
        workspaceId: 'ws-1',
      });
      mockPrisma.membership.count.mockResolvedValue(0);
      mockPrisma.role.delete.mockResolvedValue({});
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.deleteCustomRole('ws-1', 'custom-r1', 'user-1');
      expect(result.message).toContain('deleted successfully');
      expect(mockPrisma.role.delete).toHaveBeenCalledWith({
        where: { id: 'custom-r1' },
      });
    });

    it('rejects deletion of a role that is currently in active use', async () => {
      mockPrisma.role.findUnique.mockResolvedValue({
        id: 'custom-r1',
        name: 'ACTIVE_ROLE',
        isCustom: true,
        workspaceId: 'ws-1',
      });
      mockPrisma.membership.count.mockResolvedValue(3);

      await expect(
        service.deleteCustomRole('ws-1', 'custom-r1', 'user-1'),
      ).rejects.toThrow(BadRequestException);
    });
  });
});

