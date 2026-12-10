import { BuildingExpensesService } from './building-expenses.service.js';
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';

describe('BuildingExpensesService', () => {
  let service: BuildingExpensesService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      apartment: {
        findMany: vi.fn(),
      },
      membership: {
        findUnique: vi.fn().mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } }),
      },
      buildingExpense: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        delete: vi.fn(),
        update: vi.fn(),
      },
      contribution: {
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
      $queryRaw: vi.fn().mockResolvedValue([{ workspaceId: 'b-1' }]),
      $transaction: vi.fn(async (cb) => {
        return cb(mockPrisma);
      }),
    };

    service = new BuildingExpensesService(mockPrisma);
  });

  it('records shared operating expenses without allocating dues per expense', async () => {
    mockPrisma.buildingExpense.create.mockResolvedValue({ id: 'exp-shared' });
    mockPrisma.buildingExpense.findUnique.mockResolvedValue({ id: 'exp-shared', contributions: [] });
    await service.create('b-1', 'user-1', {
        title: 'Roof repair',
        amount: 500,
        category: 'MAINTENANCE',
        expenseDate: '2026-03-01',
      });
    expect(mockPrisma.apartment.findMany).not.toHaveBeenCalled();
    expect(mockPrisma.contribution.create).not.toHaveBeenCalled();
    expect(mockPrisma.buildingExpense.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ category: 'MAINTENANCE' }) }));
  });

  it('requires individual rent and utility bills to target exactly one apartment', async () => {
    await expect(service.create('b-1', 'owner-1', {
      title: 'Water bill · December', amount: 30, category: 'WATER', expenseDate: '2026-12-01',
      apartmentIds: ['apt-1', 'apt-2'],
    })).rejects.toThrow('exactly one apartment');
    expect(mockPrisma.apartment.findMany).not.toHaveBeenCalled();
  });

  it('allows a manager to create an individual bill scoped to one apartment', async () => {
    mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'MANAGER' } });
    mockPrisma.apartment.findMany.mockResolvedValue([{ id: 'apt-1', area: new Prisma.Decimal('90.00') }]);
    mockPrisma.buildingExpense.create.mockResolvedValue({ id: 'exp-rent' });
    mockPrisma.contribution.create.mockResolvedValue({});
    mockPrisma.buildingExpense.findUnique.mockResolvedValue({ id: 'exp-rent', contributions: [] });

    await service.create('b-1', 'manager-1', {
      title: 'Rent · December 2026', amount: 850, category: 'rent', expenseDate: '2026-12-01',
      dueDate: '2026-12-05', apartmentIds: ['apt-1'],
    });

    expect(mockPrisma.buildingExpense.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ category: 'RENT' }),
    }));
    expect(mockPrisma.contribution.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ apartmentId: 'apt-1', amount: new Prisma.Decimal('850.00') }),
    }));
  });

  it('blocks providers from expense management even when called directly', async () => {
    mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'PROVIDER' } });
    await expect(service.create('b-1', 'provider-1', {
      title: 'Restricted', amount: 25, category: 'COMMON', expenseDate: '2026-03-01',
    })).rejects.toThrow('Only building owners and managers');
    expect(mockPrisma.apartment.findMany).not.toHaveBeenCalled();
  });

  it('prevents deleting building expense if contributions have recorded payments', async () => {
    mockPrisma.buildingExpense.findFirst.mockResolvedValue({
      id: 'exp-1',
      contributions: [
        { id: 'c-1', paidAmount: new Prisma.Decimal('50.00') },
      ],
    });

    await expect(service.delete('b-1', 'exp-1', 'user-1')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('preserves payment history even if contribution totals are inconsistent', async () => {
    mockPrisma.buildingExpense.findFirst.mockResolvedValue({
      id: 'exp-1', contributions: [{ id: 'c-1', paidAmount: new Prisma.Decimal('0.00'), payments: [{ id: 'pay-1' }] }],
    });
    await expect(service.delete('b-1', 'exp-1', 'owner-1')).rejects.toThrow('recorded contribution payments');
    expect(mockPrisma.buildingExpense.delete).not.toHaveBeenCalled();
  });

  it('recalculates unpaid apartment balances when the contribution amount is edited', async () => {
    mockPrisma.buildingExpense.findFirst.mockResolvedValue({
      id: 'exp-1',
      contributions: [
        { id: 'c-1', amount: new Prisma.Decimal('60.00'), paidAmount: new Prisma.Decimal('0.00') },
        { id: 'c-2', amount: new Prisma.Decimal('40.00'), paidAmount: new Prisma.Decimal('0.00') },
      ],
    });
    mockPrisma.buildingExpense.update.mockResolvedValue({ id: 'exp-1', amount: new Prisma.Decimal('200.00') });

    await service.update('b-1', 'exp-1', 'owner-1', { amount: 200 });

    expect(mockPrisma.contribution.update).toHaveBeenCalledTimes(2);
    expect(mockPrisma.contribution.update).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: { id: 'c-1' }, data: expect.objectContaining({
        amount: new Prisma.Decimal('120.00'), remainingAmount: new Prisma.Decimal('120.00'),
      }),
    }));
  });

  it('does not allow changing an expense category after apartment allocations exist', async () => {
    mockPrisma.buildingExpense.findFirst.mockResolvedValue({
      id: 'exp-1', category: 'MAINTENANCE', contributions: [{ id: 'c-1', paidAmount: new Prisma.Decimal('0.00'), payments: [] }],
    });
    await expect(service.update('b-1', 'exp-1', 'owner-1', { category: 'RENT' })).rejects.toThrow('category cannot change');
    expect(mockPrisma.buildingExpense.update).not.toHaveBeenCalled();
  });
});

