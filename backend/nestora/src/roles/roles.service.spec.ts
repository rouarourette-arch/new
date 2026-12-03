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

