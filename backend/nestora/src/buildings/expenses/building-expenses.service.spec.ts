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
      },
      auditLog: {
        create: vi.fn(),
      },
      $transaction: vi.fn(async (cb) => {
        return cb(mockPrisma);
      }),
    };

    service = new BuildingExpensesService(mockPrisma);
  });

  it('throws BadRequestException when creating expense without apartments in building', async () => {
    mockPrisma.apartment.findMany.mockResolvedValue([]);

    await expect(
      service.create('b-1', 'user-1', {
        title: 'Roof repair',
        amount: 500,
        category: 'MAINTENANCE',
        expenseDate: '2026-03-01',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('allocates contributions accurately via AREA_PRORATA with cent balancing', async () => {
    // 3 apartments: 100m², 50m², 50m² (total 200m²). Expense = 100.00 DT
    // Shares: apt-1 (50%), apt-2 (25%), apt-3 (25%) -> 50.00, 25.00, 25.00
    mockPrisma.apartment.findMany.mockResolvedValue([
      { id: 'apt-1', area: new Prisma.Decimal('100.00') },
      { id: 'apt-2', area: new Prisma.Decimal('50.00') },
      { id: 'apt-3', area: new Prisma.Decimal('50.00') },
    ]);

    mockPrisma.buildingExpense.create.mockResolvedValue({
      id: 'exp-1',
      title: 'Roof repair',
      amount: new Prisma.Decimal('100.00'),
    });

    const createdContributions: any[] = [];
    mockPrisma.contribution.create.mockImplementation(({ data }: any) => {
      createdContributions.push(data);
      return Promise.resolve(data);
    });

    mockPrisma.buildingExpense.findUnique.mockResolvedValue({
      id: 'exp-1',
      title: 'Roof repair',
      contributions: createdContributions,
    });

    await service.create('b-1', 'user-1', {
      title: 'Roof repair',
      amount: 100.0,
      category: 'MAINTENANCE',
      expenseDate: '2026-03-01',
      allocationMethod: 'AREA_PRORATA',
    });

    expect(createdContributions.length).toBe(3);
    const sum = createdContributions.reduce(
      (acc, c) => acc + Number(c.amount),
      0,
    );
    expect(sum).toBeCloseTo(100.0, 2);

    const share1 = createdContributions.find((c) => c.apartmentId === 'apt-1');
    const share2 = createdContributions.find((c) => c.apartmentId === 'apt-2');
    expect(Number(share1.amount)).toBe(50.0);
    expect(Number(share2.amount)).toBe(25.0);
  });

  it('balances odd cents without fractional loss', async () => {
    // 3 equal apartments of 100m² each. Expense = 100.00 DT.
    // 100 / 3 = 33.3333... -> 33.34, 33.33, 33.33 -> sum = 100.00
    mockPrisma.apartment.findMany.mockResolvedValue([
      { id: 'apt-1', area: new Prisma.Decimal('100.00') },
      { id: 'apt-2', area: new Prisma.Decimal('100.00') },
      { id: 'apt-3', area: new Prisma.Decimal('100.00') },
    ]);

    mockPrisma.buildingExpense.create.mockResolvedValue({
      id: 'exp-1',
      amount: new Prisma.Decimal('100.00'),
    });

    const createdContributions: any[] = [];
    mockPrisma.contribution.create.mockImplementation(({ data }: any) => {
      createdContributions.push(data);
      return Promise.resolve(data);
    });

    mockPrisma.buildingExpense.findUnique.mockResolvedValue({
      id: 'exp-1',
      contributions: createdContributions,
    });

    await service.create('b-1', 'user-1', {
      title: 'Cleaning',
      amount: 100.0,
      category: 'CLEANING',
      expenseDate: '2026-03-01',
      allocationMethod: 'AREA_PRORATA',
    });

    const sum = createdContributions.reduce(
      (acc, c) => acc + Number(c.amount),
      0,
    );
    expect(sum).toBeCloseTo(100.0, 2);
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
});

