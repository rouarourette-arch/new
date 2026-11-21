import { MembershipsService } from './memberships.service.js';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

describe('MembershipsService', () => {
  let service: MembershipsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      membership: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      role: {
        findFirst: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
    };

    service = new MembershipsService(mockPrisma);
  });

  describe('findAll', () => {
    it('returns all workspace members with user profile and role details', async () => {
      mockPrisma.membership.findMany.mockResolvedValue([
        {
          id: 'mem-1',
          userId: 'u1',
          status: 'ACTIVE',
          joinedAt: new Date(),
          user: { id: 'u1', fullName: 'Alice', email: 'alice@test.com' },
          role: {
            id: 'r1',
            name: 'OWNER',
            isCustom: false,
            permissions: [{ id: 'p1', code: 'workspace:view' }],
          },
        },
      ]);

      const result = await service.findAll('ws-1');
      expect(result).toHaveLength(1);
      expect(result[0].user.fullName).toBe('Alice');
      expect(result[0].role.name).toBe('OWNER');
      expect(result[0].role.permissions).toContain('workspace:view');
    });
  });

  describe('update', () => {
    it('updates member status successfully', async () => {
      mockPrisma.membership.findFirst.mockResolvedValue({
        id: 'mem-2',
        workspaceId: 'ws-1',
        role: { name: 'RESIDENT' },
      });
      mockPrisma.membership.update.mockResolvedValue({
        id: 'mem-2',
        userId: 'u2',
        status: 'SUSPENDED',
        joinedAt: new Date(),
        user: { id: 'u2', fullName: 'Bob', email: 'bob@test.com' },
        role: { id: 'r2', name: 'RESIDENT', isCustom: false, permissions: [] },
      });
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.update(
        'ws-1',
        'mem-2',
        'operator-id',
        { status: 'SUSPENDED' },
        false,
      );

      expect(result.status).toBe('SUSPENDED');
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'MEMBERSHIP_UPDATED',
          }),
        }),
      );
    });

    it('rejects changing status or role of workspace OWNER', async () => {
      mockPrisma.membership.findFirst.mockResolvedValue({
        id: 'mem-owner',
        workspaceId: 'ws-1',
        roleId: 'owner-role-id',
        role: { name: 'OWNER' },
      });

      await expect(
        service.update('ws-1', 'mem-owner', 'op-id', { status: 'SUSPENDED' }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.update('ws-1', 'mem-owner', 'op-id', { roleId: 'other-role' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects assigning OWNER role directly via membership update', async () => {
      mockPrisma.membership.findFirst.mockResolvedValue({
        id: 'mem-resident',
        workspaceId: 'ws-1',
        roleId: 'resident-role-id',
        role: { name: 'RESIDENT' },
      });
      mockPrisma.role.findFirst.mockResolvedValue({
        id: 'owner-role-id',
        name: 'OWNER',
        permissions: [],
      });

      await expect(
        service.update('ws-1', 'mem-resident', 'op-id', {
          roleId: 'owner-role-id',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('prevents privilege escalation when operator assigns a role with permissions they lack', async () => {
      mockPrisma.membership.findFirst.mockResolvedValue({
        id: 'mem-target',
        workspaceId: 'ws-1',
        roleId: 'resident-role-id',
        role: { name: 'RESIDENT' },
      });
      mockPrisma.role.findFirst.mockResolvedValue({
        id: 'elevated-role-id',
        name: 'CUSTOM_ADMIN',
        permissions: [{ code: 'admin:configure' }],
      });
      mockPrisma.membership.findUnique.mockResolvedValue({
        // Operator membership
        role: {
          name: 'MANAGER',
          permissions: [{ code: 'members:update_status' }], // lacks admin:configure
        },
      });

      await expect(
        service.update('ws-1', 'mem-target', 'operator-id', {
          roleId: 'elevated-role-id',
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('remove', () => {
    it('marks member status as LEFT', async () => {
      mockPrisma.membership.findFirst.mockResolvedValue({
        id: 'mem-target',
        workspaceId: 'ws-1',
        role: { name: 'RESIDENT' },
      });
      mockPrisma.membership.update.mockResolvedValue({});
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.remove('ws-1', 'mem-target', 'operator-id');
      expect(result.message).toContain('successfully removed');
      expect(mockPrisma.membership.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: 'LEFT' },
        }),
      );
    });

    it('rejects removing workspace OWNER', async () => {
      mockPrisma.membership.findFirst.mockResolvedValue({
        id: 'mem-owner',
        workspaceId: 'ws-1',
        role: { name: 'OWNER' },
      });

      await expect(
        service.remove('ws-1', 'mem-owner', 'op-id'),
      ).rejects.toThrow(BadRequestException);
    });
  });
});

