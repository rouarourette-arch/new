import { WorkspacesService } from './workspaces.service.js';
import { WorkspaceType } from './dto/create-workspace.dto.js';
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
        findMany: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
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
      });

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
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('creates a HOUSEHOLD workspace with optional address', async () => {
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
      });

      expect(result.id).toBe('ws-h-1');
      expect(result.type).toBe('HOUSEHOLD');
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
    });
  });

  describe('findOne', () => {
    it('returns workspace details if user is an active member', async () => {
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'ws-1',
        name: 'Building One',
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
  });

  describe('update', () => {
    it('updates workspace metadata when user has workspace:edit permission', async () => {
      mockPrisma.membership.findUnique.mockResolvedValue({
        status: 'ACTIVE',
        role: mockOwnerRole,
      });
      mockPrisma.workspace.findUnique.mockResolvedValue({
        id: 'ws-1',
        name: 'Old Name',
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
  });

  describe('transferOwnership', () => {
    it('transfers ownership from current owner to target active member', async () => {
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
        });

      mockPrisma.role.findFirst
        .mockResolvedValueOnce(mockOwnerRole)
        .mockResolvedValueOnce(mockManagerRole);

      mockPrisma.membership.update
        .mockResolvedValueOnce({
          // demote owner to manager
          userId: 'owner-id',
          roleId: mockManagerRole.id,
        })
        .mockResolvedValueOnce({
          // promote target to owner
          userId: 'target-id',
          roleId: mockOwnerRole.id,
          role: { name: 'OWNER' },
        });

      mockPrisma.auditLog.create.mockResolvedValue({ id: 'audit-xfer' });

      const result = await service.transferOwnership('ws-1', 'owner-id', 'target-id');

      expect(result.newOwnerId).toBe('target-id');
      expect(mockPrisma.membership.update).toHaveBeenCalledTimes(2);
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
  });
});

