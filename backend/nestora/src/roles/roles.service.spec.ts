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
        count: vi.fn(),
      },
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
        { id: 'r1', name: 'OWNER', workspaceId: null, permissions: [] },
        { id: 'r2', name: 'CUSTOM_ROLE', workspaceId: 'ws-1', permissions: [] },
      ]);

      const result = await service.getAvailableRoles('ws-1');
      expect(result).toHaveLength(2);
      expect(mockPrisma.role.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [{ workspaceId: null }, { workspaceId: 'ws-1' }],
          },
        }),
      );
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

