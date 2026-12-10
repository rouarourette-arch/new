import { HouseholdsService } from './households.service.js';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

describe('HouseholdsService', () => {
  let service: HouseholdsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      $transaction: vi.fn(async (cb) => cb(mockPrisma)),
      household: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      workspace: {
        update: vi.fn(),
      },
      membership: {
        count: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn().mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } }),
      },
      auditLog: {
        create: vi.fn(),
      },
    };

    service = new HouseholdsService(mockPrisma);
  });

  describe('getHousehold', () => {
    it('returns household overview with counts and active members', async () => {
      mockPrisma.household.findUnique.mockResolvedValue({
        workspaceId: 'hh-1',
        name: 'Shared Flat',
        description: 'Flat description',
        address: 'Tunis',
        createdAt: new Date(),
        workspace: { status: 'ACTIVE' },
        _count: { expenses: 5, tasks: 3, shoppingLists: 2 },
      });
      mockPrisma.membership.count.mockResolvedValue(3);

      const result = await service.getHousehold('hh-1', 'user-1');
      expect(result.id).toBe('hh-1');
      expect(result.name).toBe('Shared Flat');
      expect(result.memberCount).toBe(3);
      expect(result.counts.expenses).toBe(5);
    });

    it('throws NotFoundException if household does not exist', async () => {
      mockPrisma.household.findUnique.mockResolvedValue(null);

      await expect(service.getHousehold('non-existent', 'user-1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('denies household administration details to PROVIDER members', async () => {
      mockPrisma.household.findUnique.mockResolvedValue({ workspaceId: 'hh-1', workspace: {}, _count: {} });
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'PROVIDER' } });
      await expect(service.getHousehold('hh-1', 'provider-1')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('updateHousehold', () => {
    it('updates household details and syncs parent workspace', async () => {
      mockPrisma.household.findUnique.mockResolvedValue({
        workspaceId: 'hh-1',
      });
      mockPrisma.membership.findUnique.mockResolvedValue({
        status: 'ACTIVE',
        role: { name: 'OWNER', permissions: [] },
      });
      mockPrisma.household.update.mockResolvedValue({
        workspaceId: 'hh-1',
        name: 'Updated Name',
      });
      mockPrisma.workspace.update.mockResolvedValue({});
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.updateHousehold('hh-1', 'user-1', {
        name: 'Updated Name',
      });

      expect(result.name).toBe('Updated Name');
      expect(mockPrisma.workspace.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'hh-1' },
          data: expect.objectContaining({ name: 'Updated Name' }),
        }),
      );
      expect(mockPrisma.auditLog.create).toHaveBeenCalled();
    });

    it('rejects a PROVIDER even if a role has workspace:edit', async () => {
      mockPrisma.household.findUnique.mockResolvedValue({ workspaceId: 'hh-1' });
      mockPrisma.membership.findUnique.mockResolvedValue({
        status: 'ACTIVE',
        role: { name: 'PROVIDER', permissions: [{ code: 'workspace:edit' }] },
      });

      await expect(service.updateHousehold('hh-1', 'provider-1', { name: 'Changed' }))
        .rejects.toThrow(ForbiddenException);
      expect(mockPrisma.household.update).not.toHaveBeenCalled();
    });
  });

  describe('getMembers', () => {
    it('returns active household members with roles and permissions', async () => {
      mockPrisma.household.findUnique.mockResolvedValue({ workspaceId: 'hh-1' });
      mockPrisma.membership.findMany.mockResolvedValue([
        {
          id: 'mem-1',
          userId: 'u1',
          joinedAt: new Date(),
          user: { id: 'u1', fullName: 'Alice' },
          role: {
            name: 'ROOMMATE',
            permissions: [{ code: 'expenses:create' }],
          },
        },
      ]);

      const result = await service.getMembers('hh-1');
      expect(result).toHaveLength(1);
      expect(result[0].user.fullName).toBe('Alice');
      expect(result[0].role).toBe('ROOMMATE');
      expect(result[0].permissions).toContain('expenses:create');
    });
  });
});

