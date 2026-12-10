import { WorkspacesService } from './workspaces.service.js';
import { WorkspaceType } from './dto/create-workspace.dto.js';
import {
  DiscoverWorkspacesDto,
  DiscoveryWorkspaceSort,
  DiscoveryWorkspaceType,
} from './dto/discover-workspaces.dto.js';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';

describe('WorkspacesService', () => {
  let service: WorkspacesService;
  let mockPrisma: any;

  const mockOwnerRole = {
    id: 'role-owner-id',
    name: 'OWNER',
    workspaceId: null,
    permissions: [{ code: 'workspace:view' }, { code: 'workspace:edit' }],
  };

  const mockManagerRole = {
    id: 'role-manager-id',
    name: 'MANAGER',
    workspaceId: null,
    permissions: [{ code: 'workspace:view' }],
  };

  beforeEach(() => {
    mockPrisma = {
      $transaction: vi.fn(async (cb) => cb(mockPrisma)),
      role: {
        findFirst: vi.fn(),
      },
      workspace: {
        create: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        count: vi.fn(),
      },
      building: {
        create: vi.fn(),
        update: vi.fn(),
      },
      household: {
        create: vi.fn(),
        update: vi.fn(),
      },
      membership: {
        create: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
    };

    service = new WorkspacesService(mockPrisma);
  });

  describe('create', () => {
    it('creates a BUILDING workspace with address and floors, assigns creator as OWNER', async () => {
      mockPrisma.role.findFirst.mockResolvedValue(mockOwnerRole);
      mockPrisma.workspace.create.mockResolvedValue({
        id: 'ws-b-1',
        name: 'Building A',
        description: 'Co-op building',
        status: 'ACTIVE',
        createdAt: new Date(),
        building: {
          workspaceId: 'ws-b-1',
          address: '123 Main St',
          city: 'Tunis',
          numberOfFloors: 5,
        },
        household: null,
      });
      mockPrisma.membership.create.mockResolvedValue({
        id: 'mem-1',
        userId: 'user-1',
        workspaceId: 'ws-b-1',
        role: mockOwnerRole,
        status: 'ACTIVE',
        joinedAt: new Date(),
      });
      mockPrisma.auditLog.create.mockResolvedValue({ id: 'audit-1' });

      const result = await service.create('user-1', {
        name: 'Building A',
        description: 'Co-op building',
        type: WorkspaceType.BUILDING,
        address: '123 Main St',
        city: 'Tunis',
        numberOfFloors: 5,
      }, false, 'OWNER');

      expect(result.id).toBe('ws-b-1');
      expect(result.type).toBe('BUILDING');
      expect(result.myMembership.role).toBe('OWNER');
      expect(mockPrisma.workspace.create).toHaveBeenCalled();
      expect(mockPrisma.membership.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-1',
            roleId: mockOwnerRole.id,
            status: 'ACTIVE',
          }),
        }),
      );
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'WORKSPACE_CREATED',
            entityType: 'WORKSPACE',
            entityId: 'ws-b-1',
          }),
        }),
      );
    });

    it('rejects BUILDING workspace creation if address/city/floors missing', async () => {
      await expect(
        service.create('user-1', {
          name: 'Invalid Building',
          type: WorkspaceType.BUILDING,
        }, false, 'OWNER'),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects workspace creation by a regular member journey', async () => {
      await expect(service.create('member-1', {
        name: 'Not allowed', type: WorkspaceType.LIVING,
      }, false, 'LIVING_MEMBER')).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.workspace.create).not.toHaveBeenCalled();
    });

    it('accepts LIVING and creates the Household specialization', async () => {
      mockPrisma.role.findFirst.mockResolvedValue(mockOwnerRole);
      mockPrisma.workspace.create.mockResolvedValue({
        id: 'ws-l-1',
        name: 'Shared Flat',
        description: null,
        status: 'ACTIVE',
        createdAt: new Date(),
        building: null,
        household: { workspaceId: 'ws-l-1', name: 'Shared Flat' },
      });
      mockPrisma.membership.create.mockResolvedValue({
        id: 'mem-l-1',
        status: 'ACTIVE',
        joinedAt: new Date(),
        role: mockOwnerRole,
      });
      mockPrisma.auditLog.create.mockResolvedValue({ id: 'audit-l-1' });

      const result = await service.create('user-1', {
        name: 'Shared Flat',
        type: WorkspaceType.LIVING,
      }, false, 'OWNER');

      expect(result.type).toBe('LIVING');
      expect(result.household).toBeDefined();
      expect(result.building).toBeNull();
      expect(mockPrisma.workspace.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            household: { create: expect.any(Object) },
          }),
        }),
      );
    });

    it('accepts the legacy HOUSEHOLD input and returns the LIVING API type', async () => {
      mockPrisma.role.findFirst.mockResolvedValue(mockOwnerRole);
      mockPrisma.workspace.create.mockResolvedValue({
        id: 'ws-h-1',
        name: 'Shared Flat',
        description: 'Student flat',
        status: 'ACTIVE',
        createdAt: new Date(),
        building: null,
        household: {
          workspaceId: 'ws-h-1',
          name: 'Shared Flat',
          address: '45 Lake Ave',
        },
      });
      mockPrisma.membership.create.mockResolvedValue({
        id: 'mem-2',
        userId: 'user-1',
        workspaceId: 'ws-h-1',
        role: mockOwnerRole,
        status: 'ACTIVE',
        joinedAt: new Date(),
      });
      mockPrisma.auditLog.create.mockResolvedValue({ id: 'audit-2' });

      const result = await service.create('user-1', {
        name: 'Shared Flat',
        description: 'Student flat',
        type: WorkspaceType.HOUSEHOLD,
        address: '45 Lake Ave',
      }, false, 'OWNER');

      expect(result.id).toBe('ws-h-1');
      expect(result.type).toBe('LIVING');
      expect(result.myMembership.role).toBe('OWNER');
    });
  });

  describe('findAllForUser', () => {
    it('returns formatted workspaces where user has ACTIVE membership', async () => {
      mockPrisma.membership.findMany.mockResolvedValue([
        {
          id: 'mem-1',
          status: 'ACTIVE',
          joinedAt: new Date(),
          role: { id: 'r1', name: 'OWNER' },
          workspace: {
            id: 'ws-1',
            name: 'Building One',
            description: null,
            status: 'ACTIVE',
            createdAt: new Date(),
            building: { address: 'Avenue 1', city: 'Tunis', numberOfFloors: 3 },
            household: null,
            _count: { memberships: 4 },
          },
        },
      ]);

      const result = await service.findAllForUser('user-1');
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Building One');
      expect(result[0].type).toBe('BUILDING');
      expect(result[0].memberCount).toBe(4);
      expect(result[0].myMembership.role).toBe('OWNER');
      expect(mockPrisma.membership.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId: 'user-1',
            status: 'ACTIVE',
            workspace: { status: 'ACTIVE' },
          },
        }),
      );
    });
  });

  describe('discover', () => {
    it('filters active discoverable workspaces and returns a public projection', async () => {
      mockPrisma.workspace.count.mockResolvedValue(1);
      mockPrisma.workspace.findMany.mockResolvedValue([
        {
          id: 'ws-public',
          name: 'Cedar Tower',
          description: 'A public building workspace',
          allowJoinRequests: true,
          building: { workspaceId: 'ws-public' },
          household: null,
          email: 'must-not-be-returned@example.com',
        },
      ]);

      const result = await service.discover({
        type: DiscoveryWorkspaceType.BUILDING,
        search: 'Cedar',
        page: 2,
        limit: 5,
        sort: DiscoveryWorkspaceSort.NAME_ASC,
      } as DiscoverWorkspacesDto, 'BUILDINGS_MEMBER');

      expect(mockPrisma.workspace.count).toHaveBeenCalledWith({
        where: expect.objectContaining({
          status: 'ACTIVE',
          isDiscoverable: true,
          name: { contains: 'Cedar', mode: 'insensitive' },
          building: { isNot: null },
        }),
      });
      expect(mockPrisma.workspace.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 5,
          take: 5,
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
        }),
      );
      expect(result).toEqual({
        workspaces: [
          {
            id: 'ws-public',
            name: 'Cedar Tower',
            description: 'A public building workspace',
            type: 'BUILDING',
            allowJoinRequests: true,
          },
        ],
        pagination: { page: 2, limit: 5, total: 1, totalPages: 1 },
      });
      expect(result.workspaces[0]).not.toHaveProperty('email');
      expect(result.workspaces[0]).not.toHaveProperty('building');
    });

    it('rejects a requested type that conflicts with the member journey', async () => {
      await expect(service.discover({ type: DiscoveryWorkspaceType.BUILDING } as DiscoverWorkspacesDto, 'LIVING_MEMBER'))
        .rejects.toThrow(ForbiddenException);
      expect(mockPrisma.workspace.findMany).not.toHaveBeenCalled();
    });
  });

  describe('findPublicDetails', () => {
    it('returns only the safe projection for discoverable workspaces', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'ws-public',
        name: 'Shared Cedar Home',
        description: 'Living together',
        status: 'ACTIVE',
        isDiscoverable: true,
        allowJoinRequests: false,
        building: null,
        household: { workspaceId: 'ws-public' },
      });

      const result = await service.findPublicDetails('ws-public');

      expect(result).toEqual({
        id: 'ws-public',
        name: 'Shared Cedar Home',
        description: 'Living together',
        type: 'LIVING',
        allowJoinRequests: false,
      });
      expect(result).not.toHaveProperty('household');
      expect(result).not.toHaveProperty('members');
      expect(mockPrisma.workspace.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            building: { select: { workspaceId: true } },
            household: { select: { workspaceId: true } },
          }),
        }),
      );
    });

    it('hides private workspaces from non-admins', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'ws-private',
        status: 'ACTIVE',
        isDiscoverable: false,
        allowJoinRequests: false,
        building: { workspaceId: 'ws-private' },
        household: null,
      });

      await expect(
        service.findPublicDetails('ws-private'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('findOne', () => {
    it('returns workspace details if user is an active member', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'ws-1',
        name: 'Building One',
        status: 'ACTIVE',
        createdAt: new Date(),
        building: { address: 'Avenue 1', city: 'Tunis', numberOfFloors: 3 },
        household: null,
        _count: { memberships: 4 },
      });
      mockPrisma.membership.findUnique.mockResolvedValue({
        id: 'mem-1',
        status: 'ACTIVE',
        joinedAt: new Date(),
        role: mockOwnerRole,
      });

      const result = await service.findOne('ws-1', 'user-1');
      expect(result.id).toBe('ws-1');
      expect(result.myMembership.role).toBe('OWNER');
      expect(result.myMembership.permissions).toContain('workspace:view');
    });

    it('throws ForbiddenException if user is not an active member', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'ws-1',
        name: 'Building One',
        building: null,
        household: null,
        _count: { memberships: 1 },
      });
      mockPrisma.membership.findUnique.mockResolvedValue(null);

      await expect(service.findOne('ws-1', 'stranger')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('throws NotFoundException if workspace does not exist', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue(null);

      await expect(service.findOne('non-existent', 'user-1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('requires a platform administrator to have membership before selecting a household', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'private-home',
        name: 'Private household',
        status: 'ACTIVE',
        createdAt: new Date(),
        building: null,
        household: { workspaceId: 'private-home', name: 'Private household' },
        _count: { memberships: 0 },
      });

      mockPrisma.membership.findUnique.mockResolvedValue(null);
      await expect(service.selectWorkspace('private-home', 'platform-admin', true))
        .rejects.toThrow(ForbiddenException);
      expect(mockPrisma.membership.findUnique).toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('allows an authorized MANAGER to update discovery settings', async () => {
      const workspace = {
        id: 'ws-settings',
        name: 'Settings Building',
        status: 'ACTIVE',
        isDiscoverable: false,
        allowJoinRequests: false,
        createdAt: new Date(),
        building: null,
        household: { workspaceId: 'ws-settings', name: 'Settings Building' },
        _count: { memberships: 1 },
      };
      mockPrisma.workspace.findUnique.mockResolvedValue(workspace);
      mockPrisma.membership.findUnique.mockResolvedValue({
        id: 'manager-membership',
        status: 'ACTIVE',
        role: {
          name: 'MANAGER',
          permissions: [{ code: 'workspace:edit' }],
        },
      });
      mockPrisma.workspace.update.mockResolvedValue(workspace);
      mockPrisma.auditLog.create.mockResolvedValue({ id: 'audit-settings' });

      await service.update('ws-settings', 'manager-id', {
        isDiscoverable: true,
        allowJoinRequests: true,
      });

      expect(mockPrisma.workspace.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'ws-settings' },
          data: {
            isDiscoverable: true,
            allowJoinRequests: true,
          },
        }),
      );
    });

    it('rejects enabling join requests while discovery is disabled', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'ws-settings',
        status: 'ACTIVE',
        isDiscoverable: false,
        allowJoinRequests: false,
      });
      mockPrisma.membership.findUnique.mockResolvedValue({
        status: 'ACTIVE',
        role: mockOwnerRole,
      });

      await expect(
        service.update('ws-settings', 'owner-id', {
          allowJoinRequests: true,
        }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.workspace.update).not.toHaveBeenCalled();
    });

    it('updates workspace metadata when user has workspace:edit permission', async () => {
      mockPrisma.membership.findUnique.mockResolvedValue({
        status: 'ACTIVE',
        role: mockOwnerRole,
      });
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'ws-1',
        name: 'Old Name',
        status: 'ACTIVE',
        building: { address: 'Old Addr', city: 'Tunis', numberOfFloors: 3 },
        household: null,
        _count: { memberships: 2 },
      });
      mockPrisma.workspace.update.mockResolvedValue({
        id: 'ws-1',
        name: 'New Name',
        building: { address: 'Old Addr', city: 'Tunis', numberOfFloors: 3 },
        household: null,
      });
      mockPrisma.auditLog.create.mockResolvedValue({ id: 'audit-update' });

      const result = await service.update('ws-1', 'user-1', {
        name: 'New Name',
      });

      expect(mockPrisma.workspace.update).toHaveBeenCalled();
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'WORKSPACE_UPDATED',
            entityId: 'ws-1',
          }),
        }),
      );
      expect(result.id).toBe('ws-1');
    });

    it('rejects updates from unauthorized members', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'ws-1',
        status: 'ACTIVE',
      });
      mockPrisma.membership.findUnique.mockResolvedValue({
        status: 'ACTIVE',
        role: {
          name: 'RESIDENT',
          permissions: [{ code: 'workspace:view' }], // lacks workspace:edit
        },
      });

      await expect(
        service.update('ws-1', 'resident-user', { name: 'Hack Name' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('does not let a platform administrator manage a private household without membership', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'private-home',
        status: 'ACTIVE',
        household: { workspaceId: 'private-home' },
      });

      await expect(
        service.update('private-home', 'platform-admin', { name: 'Changed' }, true),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.membership.findUnique).not.toHaveBeenCalled();
      expect(mockPrisma.workspace.update).not.toHaveBeenCalled();
    });

    it('does not let PROVIDER members edit household settings even with a workspace edit permission', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'private-home',
        status: 'ACTIVE',
        household: { workspaceId: 'private-home' },
      });
      mockPrisma.membership.findUnique.mockResolvedValue({
        status: 'ACTIVE',
        role: { name: 'PROVIDER', permissions: [{ code: 'workspace:edit' }] },
      });

      await expect(
        service.update('private-home', 'provider-user', { isDiscoverable: true }),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.workspace.update).not.toHaveBeenCalled();
    });
  });

  describe('transferOwnership', () => {
    it('transfers ownership from current owner to target active member', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'ws-1',
        status: 'ACTIVE',
      });
      mockPrisma.membership.findUnique
        .mockResolvedValueOnce({
          // Current user membership check
          userId: 'owner-id',
          workspaceId: 'ws-1',
          status: 'ACTIVE',
          role: { name: 'OWNER' },
        })
        .mockResolvedValueOnce({
          // Target user membership check
          userId: 'target-id',
          workspaceId: 'ws-1',
          status: 'ACTIVE',
          role: { name: 'RESIDENT' },
          user: { isActive: true },
        });

      mockPrisma.role.findFirst
        .mockResolvedValueOnce(mockOwnerRole)
        .mockResolvedValueOnce(mockManagerRole);

      mockPrisma.membership.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.membership.update.mockResolvedValueOnce({
          // promote target to owner
          userId: 'target-id',
          roleId: mockOwnerRole.id,
          role: { name: 'OWNER' },
        });

      mockPrisma.auditLog.create.mockResolvedValue({ id: 'audit-xfer' });

      const result = await service.transferOwnership('ws-1', 'owner-id', 'target-id');

      expect(result.newOwnerId).toBe('target-id');
      expect(mockPrisma.membership.updateMany).toHaveBeenCalledWith({
        where: {
          workspaceId: 'ws-1',
          roleId: mockOwnerRole.id,
          userId: { not: 'target-id' },
        },
        data: { roleId: mockManagerRole.id },
      });
      expect(mockPrisma.membership.update).toHaveBeenCalledTimes(1);
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'WORKSPACE_OWNERSHIP_TRANSFERRED',
            userId: 'owner-id',
          }),
        }),
      );
    });

    it('rejects self-transfer of ownership', async () => {
      await expect(
        service.transferOwnership('ws-1', 'owner-id', 'owner-id'),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects transfer if caller is not OWNER', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'ws-1',
        status: 'ACTIVE',
      });
      mockPrisma.membership.findUnique.mockResolvedValueOnce({
        userId: 'manager-id',
        workspaceId: 'ws-1',
        status: 'ACTIVE',
        role: { name: 'MANAGER' },
      });

      await expect(
        service.transferOwnership('ws-1', 'manager-id', 'target-id'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects transfer to a user whose account is inactive', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'ws-1',
        status: 'ACTIVE',
      });
      mockPrisma.membership.findUnique
        .mockResolvedValueOnce({
          status: 'ACTIVE',
          role: { name: 'OWNER' },
        })
        .mockResolvedValueOnce({
          status: 'ACTIVE',
          user: { isActive: false },
        });

      await expect(
        service.transferOwnership('ws-1', 'owner-id', 'inactive-id'),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.membership.updateMany).not.toHaveBeenCalled();
      expect(mockPrisma.membership.update).not.toHaveBeenCalled();
    });
  });
});

