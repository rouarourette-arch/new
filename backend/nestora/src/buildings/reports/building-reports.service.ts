import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class BuildingReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Aggregate building financial summary, collection rate, and outstanding unit dues
   */
  async getFinancialReport(buildingId: string) {
    const building = await this.prisma.building.findUnique({
      where: { workspaceId: buildingId },
    });

    if (!building) {
      throw new NotFoundException(`Building ${buildingId} not found`);
    }

    const [expenses, contributions, apartments, recentPayments] =
      await Promise.all([
        this.prisma.buildingExpense.findMany({
          where: { buildingId },
          select: { id: true, amount: true, category: true },
        }),
        this.prisma.contribution.findMany({
          where: { apartment: { buildingId } },
          select: {
            id: true,
            apartmentId: true,
            amount: true,
            paidAmount: true,
            remainingAmount: true,
            status: true,
          },
        }),
        this.prisma.apartment.findMany({
          where: { buildingId },
          select: { id: true, number: true, floor: true, area: true },
          orderBy: [{ floor: 'asc' }, { number: 'asc' }],
        }),
        this.prisma.buildingPayment.findMany({
          where: { contribution: { apartment: { buildingId } } },
          include: {
            contribution: {
              select: {
                apartment: { select: { number: true } },
                expense: { select: { title: true } },
              },
            },
          },
          orderBy: { paymentDate: 'desc' },
          take: 10,
        }),
      ]);

    const totalExpenses = expenses.reduce(
      (sum, e) => sum + Number(e.amount),
      0,
    );
    const totalBilled = contributions.reduce(
      (sum, c) => sum + Number(c.amount),
      0,
    );
    const totalCollected = contributions.reduce(
      (sum, c) => sum + Number(c.paidAmount),
      0,
    );
    const totalOutstanding = contributions.reduce(
      (sum, c) => sum + Number(c.remainingAmount),
      0,
    );

    const collectionRate =
      totalBilled > 0
        ? Number(((totalCollected / totalBilled) * 100).toFixed(2))
        : 100.0;

    // Category breakdown
    const categoryMap = new Map<string, { totalAmount: number; count: number }>();
    for (const exp of expenses) {
      const cat = exp.category;
      const current = categoryMap.get(cat) || { totalAmount: 0, count: 0 };
      categoryMap.set(cat, {
        totalAmount: current.totalAmount + Number(exp.amount),
        count: current.count + 1,
      });
    }

    const categoryBreakdown = Array.from(categoryMap.entries()).map(
      ([category, stats]) => ({
        category,
        totalAmount: Number(stats.totalAmount.toFixed(2)),
        total: Number(stats.totalAmount.toFixed(2)),
        expenseCount: stats.count,
      }),
    );

    // Unit balances
    const unitBalances = apartments.map((apt) => {
      const aptContributions = contributions.filter(
        (c) => c.apartmentId === apt.id,
      );
      const billed = aptContributions.reduce(
        (sum, c) => sum + Number(c.amount),
        0,
      );
      const paid = aptContributions.reduce(
        (sum, c) => sum + Number(c.paidAmount),
        0,
      );
      const outstanding = aptContributions.reduce(
        (sum, c) => sum + Number(c.remainingAmount),
        0,
      );
      const unpaidCount = aptContributions.filter(
        (c) => c.status !== 'PAID',
      ).length;

      return {
        apartmentId: apt.id,
        number: apt.number,
        unitNumber: apt.number,
        floor: apt.floor,
        area: apt.area,
        totalBilled: Number(billed.toFixed(2)),
        totalDue: Number(billed.toFixed(2)),
        totalPaid: Number(paid.toFixed(2)),
        totalOutstanding: Number(outstanding.toFixed(2)),
        balance: Number(outstanding.toFixed(2)),
        status: unpaidCount === 0 ? 'SETTLED' : 'PENDING',
        unpaidContributionsCount: unpaidCount,
      };
    });

    return {
      buildingId,
      // Top-level aliases for convenience (matches summary fields)
      totalExpenses: Number(totalExpenses.toFixed(2)),
      totalBilled: Number(totalBilled.toFixed(2)),
      totalCollected: Number(totalCollected.toFixed(2)),
      totalOutstanding: Number(totalOutstanding.toFixed(2)),
      collectionRate,
      summary: {
        totalExpenses: Number(totalExpenses.toFixed(2)),
        totalBilled: Number(totalBilled.toFixed(2)),
        totalCollected: Number(totalCollected.toFixed(2)),
        totalOutstanding: Number(totalOutstanding.toFixed(2)),
        collectionRate,
      },
      categoryBreakdown,
      unitBalances,
      recentPayments: recentPayments.map((p) => ({
        id: p.id,
        amount: p.amount,
        paymentDate: p.paymentDate,
        method: p.method,
        apartmentNumber: p.contribution.apartment.number,
        expenseTitle: p.contribution.expense.title,
      })),
    };
  }
}

