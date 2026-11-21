import { BuildingReportsService } from './building-reports.service.js';
import { NotFoundException } from '@nestjs/common';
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

    await expect(service.getFinancialReport('b-999')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('aggregates financial summary, collection rate, category breakdown, and unit balances accurately', async () => {
    mockPrisma.building.findUnique.mockResolvedValue({ workspaceId: 'b-1' });

    mockPrisma.buildingExpense.findMany.mockResolvedValue([
      { id: 'exp-1', amount: new Prisma.Decimal('600.00'), category: 'ELEVATOR' },
      { id: 'exp-2', amount: new Prisma.Decimal('400.00'), category: 'CLEANING' },
    ]);

    mockPrisma.contribution.findMany.mockResolvedValue([
      {
        id: 'c-1',
        apartmentId: 'apt-1',
        amount: new Prisma.Decimal('500.00'),
        paidAmount: new Prisma.Decimal('300.00'),
        remainingAmount: new Prisma.Decimal('200.00'),
        status: 'PARTIALLY_PAID',
      },
      {
        id: 'c-2',
        apartmentId: 'apt-2',
        amount: new Prisma.Decimal('500.00'),
        paidAmount: new Prisma.Decimal('500.00'),
        remainingAmount: new Prisma.Decimal('0.00'),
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
          expense: { title: 'Elevator' },
        },
      },
    ]);

    const report = await service.getFinancialReport('b-1');

    // Totals
    expect(report.summary.totalExpenses).toBe(1000.0);
    expect(report.summary.totalBilled).toBe(1000.0);
    expect(report.summary.totalCollected).toBe(800.0);
    expect(report.summary.totalOutstanding).toBe(200.0);
    expect(report.summary.collectionRate).toBe(80.0); // 800 / 1000 = 80%

    // Category breakdown
    expect(report.categoryBreakdown.length).toBe(2);
    const elevatorCat = report.categoryBreakdown.find((c) => c.category === 'ELEVATOR');
    expect(elevatorCat?.totalAmount).toBe(600.0);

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
  });

  it('handles zero-denominator case safely when no contributions are billed', async () => {
    mockPrisma.building.findUnique.mockResolvedValue({ workspaceId: 'b-1' });
    mockPrisma.buildingExpense.findMany.mockResolvedValue([]);
    mockPrisma.contribution.findMany.mockResolvedValue([]);
    mockPrisma.apartment.findMany.mockResolvedValue([
      { id: 'apt-1', number: 'A101', floor: 1, area: new Prisma.Decimal('100.00') },
    ]);
    mockPrisma.buildingPayment.findMany.mockResolvedValue([]);

    const report = await service.getFinancialReport('b-1');

    expect(report.summary.totalExpenses).toBe(0);
    expect(report.summary.totalBilled).toBe(0);
    expect(report.summary.totalCollected).toBe(0);
    expect(report.summary.totalOutstanding).toBe(0);
    expect(report.summary.collectionRate).toBe(100.0);
    expect(report.unitBalances[0].totalOutstanding).toBe(0);
  });
});

