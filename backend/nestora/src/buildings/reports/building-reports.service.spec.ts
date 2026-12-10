import { BuildingReportsService } from './building-reports.service.js';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';

describe('BuildingReportsService', () => {
  let service: BuildingReportsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      building: {
        findUnique: vi.fn(),
      },
      buildingExpense: {
        findMany: vi.fn(),
      },
      contribution: {
        findMany: vi.fn(),
      },
      apartment: {
        findMany: vi.fn(),
      },
      buildingPayment: {
        findMany: vi.fn(),
      },
    };

    service = new BuildingReportsService(mockPrisma);
  });

  it('throws NotFoundException if building is not found', async () => {
    mockPrisma.building.findUnique.mockResolvedValue(null);

    await expect(service.getFinancialReport('b-999', { role: 'OWNER', userId: 'owner' })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('aggregates financial summary, collection rate, category breakdown, and unit balances accurately', async () => {
    mockPrisma.building.findUnique.mockResolvedValue({ workspaceId: 'b-1' });

    mockPrisma.buildingExpense.findMany.mockResolvedValue([
      { id: 'exp-1', amount: new Prisma.Decimal('600.00'), category: 'Rent', expenseDate: new Date('2026-03-01T00:00:00Z') },
      { id: 'exp-2', amount: new Prisma.Decimal('400.00'), category: 'Cleaning', expenseDate: new Date('2026-03-02T00:00:00Z') },
    ]);

    mockPrisma.contribution.findMany.mockResolvedValue([
      {
        id: 'c-1',
        apartmentId: 'apt-1',
        expenseId: 'exp-1',
        expense: { category: 'Rent' },
        amount: new Prisma.Decimal('500.00'),
        paidAmount: new Prisma.Decimal('300.00'),
        remainingAmount: new Prisma.Decimal('200.00'),
        dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
        status: 'PARTIALLY_PAID',
      },
      {
        id: 'c-2',
        apartmentId: 'apt-2',
        expenseId: 'exp-2',
        expense: { category: 'Cleaning' },
        amount: new Prisma.Decimal('500.00'),
        paidAmount: new Prisma.Decimal('500.00'),
        remainingAmount: new Prisma.Decimal('0.00'),
        dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
        status: 'PAID',
      },
    ]);

    mockPrisma.apartment.findMany.mockResolvedValue([
      { id: 'apt-1', number: 'A101', floor: 1, area: new Prisma.Decimal('100.00') },
      { id: 'apt-2', number: 'A102', floor: 1, area: new Prisma.Decimal('100.00') },
    ]);

    mockPrisma.buildingPayment.findMany.mockResolvedValue([
      {
        id: 'pay-1',
        amount: new Prisma.Decimal('300.00'),
        paymentDate: new Date('2026-03-05'),
        method: 'TRANSFER',
        contribution: {
          apartment: { number: 'A101' },
          expense: { title: 'Elevator', category: 'Rent' },
        },
      },
    ]);

    const report = await service.getFinancialReport('b-1', { role: 'OWNER', userId: 'owner-1' });

    // Totals
    expect(report.summary.totalExpenses).toBe(400.0);
    expect(report.summary.totalBilled).toBe(1000.0);
    expect(report.summary.totalCollected).toBe(800.0);
    expect(report.summary.totalOutstanding).toBe(200.0);
    expect(report.summary.collectionRate).toBe(80.0); // 800 / 1000 = 80%

    // Category breakdown
    expect(report.categoryBreakdown.length).toBe(1);
    const rentCat = report.categoryBreakdown.find((c) => c.category === 'RENT');
    expect(rentCat).toBeUndefined();
    expect(report.financialCategories.rent).toEqual({ billed: 500, paid: 300, outstanding: 200, overdue: 200 });
    expect(report.financialCategories.shared).toEqual({ billed: 500, paid: 500, outstanding: 0, overdue: 0 });
    expect(report.summary.totalOverdue).toBe(200);
    expect(report.unitBalances.find((u) => u.apartmentId === 'apt-1')?.hasOutstanding).toBe(true);
    expect(report.unitBalances.find((u) => u.apartmentId === 'apt-2')?.hasOutstanding).toBe(false);

    // Unit balances
    expect(report.unitBalances.length).toBe(2);
    const apt1Bal = report.unitBalances.find((u) => u.apartmentId === 'apt-1');
    expect(apt1Bal?.totalBilled).toBe(500.0);
    expect(apt1Bal?.totalPaid).toBe(300.0);
    expect(apt1Bal?.totalOutstanding).toBe(200.0);
    expect(apt1Bal?.unpaidContributionsCount).toBe(1);

    const apt2Bal = report.unitBalances.find((u) => u.apartmentId === 'apt-2');
    expect(apt2Bal?.totalOutstanding).toBe(0.0);
    expect(apt2Bal?.unpaidContributionsCount).toBe(0);

    // Recent payments
    expect(report.recentPayments.length).toBe(1);
    expect(report.recentPayments[0].apartmentNumber).toBe('A101');
    const paymentQuery = mockPrisma.buildingPayment.findMany.mock.calls[0][0];
    expect(paymentQuery.select).toBeDefined();
    expect(paymentQuery.select).not.toHaveProperty('recordedById');
    expect(report.summary.totalOverdue).toBeGreaterThanOrEqual(0);
    expect(report.monthlySummary).toEqual([{
      month: '2026-03', expenses: 400, rentPayments: 300, monthlyDuesPayments: 0,
      sharedPayments: 0, utilityPayments: 0,
    }]);
    expect(mockPrisma.buildingExpense.findMany.mock.calls[0][0].where).not.toHaveProperty('category');
    expect(mockPrisma.contribution.findMany.mock.calls[0][0].where.expense).not.toHaveProperty('category');
  });

  it('handles zero-denominator case safely when no contributions are billed', async () => {
    mockPrisma.building.findUnique.mockResolvedValue({ workspaceId: 'b-1' });
    mockPrisma.buildingExpense.findMany.mockResolvedValue([]);
    mockPrisma.contribution.findMany.mockResolvedValue([]);
    mockPrisma.apartment.findMany.mockResolvedValue([
      { id: 'apt-1', number: 'A101', floor: 1, area: new Prisma.Decimal('100.00') },
    ]);
    mockPrisma.buildingPayment.findMany.mockResolvedValue([]);

    const report = await service.getFinancialReport('b-1', { role: 'OWNER', userId: 'owner-1' });

    expect(report.summary.totalExpenses).toBe(0);
    expect(report.summary.totalBilled).toBe(0);
    expect(report.summary.totalCollected).toBe(0);
    expect(report.summary.totalOutstanding).toBe(0);
    expect(report.summary.collectionRate).toBe(0);
    expect(report.unitBalances[0].totalOutstanding).toBe(0);
  });

  it('filters persisted expense and payment records by inclusive calendar dates', async () => {
    mockPrisma.building.findUnique.mockResolvedValue({ workspaceId: 'b-1' });
    mockPrisma.apartment.findMany.mockResolvedValue([]);
    mockPrisma.buildingExpense.findMany.mockResolvedValue([]);
    mockPrisma.contribution.findMany.mockResolvedValue([]);
    mockPrisma.buildingPayment.findMany.mockResolvedValue([]);
    await service.getFinancialReport('b-1', { role: 'MANAGER', userId: 'manager-1', permissions: ['reports:export'] }, '2026-03-01', '2026-03-31');
    expect(mockPrisma.buildingExpense.findMany.mock.calls[0][0].where.expenseDate).toEqual({
      gte: new Date('2026-03-01T00:00:00.000Z'), lt: new Date('2026-04-01T00:00:00.000Z'),
    });
    expect(mockPrisma.buildingPayment.findMany.mock.calls[0][0].where.paymentDate).toEqual({
      gte: new Date('2026-03-01T00:00:00.000Z'), lt: new Date('2026-04-01T00:00:00.000Z'),
    });
  });

  it('keeps legacy Monthly Dues in contribution balances without classifying them as operating expenses', async () => {
    mockPrisma.building.findUnique.mockResolvedValue({ workspaceId: 'b-1' });
    mockPrisma.apartment.findMany.mockResolvedValue([{ id: 'apt-1', number: '101', floor: 1, area: new Prisma.Decimal('80') }]);
    mockPrisma.buildingExpense.findMany.mockResolvedValue([{ id: 'dues-exp', category: 'Monthly Dues', amount: new Prisma.Decimal('25'), expenseDate: new Date('2026-12-01T00:00:00Z') }]);
    mockPrisma.contribution.findMany.mockResolvedValue([{
      id: 'dues-c', apartmentId: 'apt-1', amount: new Prisma.Decimal('25'), paidAmount: new Prisma.Decimal('5'),
      remainingAmount: new Prisma.Decimal('20'), dueDate: new Date('2026-12-10T00:00:00Z'), status: 'PARTIALLY_PAID',
      expense: { title: 'Monthly building dues', category: 'Monthly Dues', expenseDate: new Date('2026-12-01T00:00:00Z') },
    }]);
    mockPrisma.buildingPayment.findMany.mockResolvedValue([{
      id: 'dues-p', amount: new Prisma.Decimal('5'), paymentDate: new Date('2026-12-02T00:00:00Z'), method: 'TRANSFER',
      contribution: { expense: { title: 'Monthly building dues', category: 'Monthly Dues' }, apartment: { id: 'apt-1', number: '101' } },
    }]);
    const report = await service.getFinancialReport('b-1', { role: 'OWNER', userId: 'owner-1' });
    expect(report.totalExpenses).toBe(0);
    expect(report.totalBilled).toBe(25);
    expect(report.totalCollected).toBe(5);
    expect(report.totalOutstanding).toBe(20);
    expect(report.categoryBreakdown).toEqual([]);
    expect(report.financialCategories.monthlyDues).toMatchObject({ billed: 25, paid: 5, outstanding: 20 });
    expect(report.unitBalances[0]).toMatchObject({ totalBilled: 25, totalPaid: 5, totalOutstanding: 20 });
  });

  it('scopes resident reports and all report queries to their active apartments', async () => {
    mockPrisma.building.findUnique.mockResolvedValue({ workspaceId: 'b-1' });
    mockPrisma.apartment.findMany.mockResolvedValue([{ id: 'apt-own', number: 'A101', floor: 1, area: new Prisma.Decimal('80') }]);
    mockPrisma.buildingExpense.findMany.mockResolvedValue([{ id: 'shared', amount: new Prisma.Decimal('300'), category: 'CLEANING', expenseDate: new Date('2026-03-02T00:00:00Z') }]);
    mockPrisma.contribution.findMany.mockResolvedValue([{
      id: 'own-share', apartmentId: 'apt-own', amount: new Prisma.Decimal('75'), paidAmount: new Prisma.Decimal('25'),
      remainingAmount: new Prisma.Decimal('50'), status: 'PARTIALLY_PAID', dueDate: new Date(Date.now() + 86400000),
      expense: { title: 'Cleaning', category: 'CLEANING', expenseDate: new Date('2026-03-02T00:00:00Z') },
    }]);
    mockPrisma.buildingPayment.findMany.mockResolvedValue([]);
    const report = await service.getFinancialReport('b-1', { role: 'RESIDENT', userId: 'resident-1' });
    expect(report.scope).toBe('APARTMENT');
    expect(report.totalExpenses).toBe(75);
    expect(report.totalBilled).toBe(75);
    expect(report.totalCollected).toBe(25);
    expect(report.totalOutstanding).toBe(50);
    expect(report.unitBalances.map((unit) => unit.apartmentId)).toEqual(['apt-own']);
    expect(mockPrisma.apartment.findMany.mock.calls[0][0].where.residencies).toEqual({ some: { userId: 'resident-1', endDate: null } });
    expect(mockPrisma.contribution.findMany.mock.calls[0][0].where.apartment.id.in).toEqual(['apt-own']);
    expect(mockPrisma.buildingPayment.findMany.mock.calls[0][0].where.contribution.apartment.id.in).toEqual(['apt-own']);
  });

  it.each(['PROVIDER', 'RESIDENT_WITHOUT_ROLE'])('denies %s access to building-wide reports', async (role) => {
    await expect(service.getFinancialReport('b-1', { role, userId: 'user-1', permissions: ['reports:export'] })).rejects.toThrow(ForbiddenException);
    expect(mockPrisma.building.findUnique).not.toHaveBeenCalled();
  });

  it('requires reports:export for managers while owner access remains available', async () => {
    await expect(service.getFinancialReport('b-1', { role: 'MANAGER', userId: 'manager-1' })).rejects.toThrow(ForbiddenException);
    expect(mockPrisma.building.findUnique).not.toHaveBeenCalled();
  });
});

