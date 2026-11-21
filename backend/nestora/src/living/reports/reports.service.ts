import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { Prisma } from '../../../../generated/prisma/client.js';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Aggregate spending analytics, category breakdowns, and participant shares
   */
  async getSpendingReport(
    householdId: string,
    filters?: { fromDate?: string; toDate?: string },
  ) {
    const where: Prisma.HouseholdExpenseWhereInput = {
      householdId,
      ...(filters?.fromDate || filters?.toDate
        ? {
            expenseDate: {
              ...(filters.fromDate ? { gte: new Date(filters.fromDate) } : {}),
              ...(filters.toDate ? { lte: new Date(filters.toDate) } : {}),
            },
          }
        : {}),
    };

    const expenses = await this.prisma.householdExpense.findMany({
      where,
      include: {
        shares: {
          include: {
            user: { select: { id: true, fullName: true } },
          },
        },
        debts: {
          include: {
            settlements: true,
          },
        },
      },
      orderBy: { expenseDate: 'asc' },
    });

    let totalSpending = 0;
    const categoryTotals: Record<string, { total: number; count: number }> = {};
    const participantTotals: Record<string, { user: any; totalShare: number }> = {};
    let totalSettled = 0;
    let totalUnsettled = 0;

    expenses.forEach((expense) => {
      const amount = Number(expense.amount);
      totalSpending += amount;

      // Category breakdown
      const cat = expense.category;
      if (!categoryTotals[cat]) {
        categoryTotals[cat] = { total: 0, count: 0 };
      }
      categoryTotals[cat].total += amount;
      categoryTotals[cat].count += 1;

      // Participant breakdown
      expense.shares.forEach((share) => {
        const uId = share.userId;
        const sAmt = Number(share.shareAmount);
        if (!participantTotals[uId]) {
          participantTotals[uId] = { user: share.user, totalShare: 0 };
        }
        participantTotals[uId].totalShare += sAmt;
      });

      // Debts & Settlements
      expense.debts.forEach((debt) => {
        const remaining = Number(debt.remainingAmount);
        totalUnsettled += remaining;

        debt.settlements.forEach((s) => {
          totalSettled += Number(s.amount);
        });
      });
    });

    const categoryBreakdown = Object.entries(categoryTotals).map(
      ([category, data]) => ({
        category,
        total: Math.round(data.total * 100) / 100,
        count: data.count,
        percentage:
          totalSpending > 0
            ? Math.round((data.total / totalSpending) * 10000) / 100
            : 0,
      }),
    );

    const participantBreakdown = Object.values(participantTotals).map(
      (entry) => ({
        user: entry.user,
        totalShare: Math.round(entry.totalShare * 100) / 100,
        percentage:
          totalSpending > 0
            ? Math.round((entry.totalShare / totalSpending) * 10000) / 100
            : 0,
      }),
    );

    return {
      period: {
        fromDate: filters?.fromDate || null,
        toDate: filters?.toDate || null,
      },
      summary: {
        totalExpensesCount: expenses.length,
        totalSpending: Math.round(totalSpending * 100) / 100,
        totalSettled: Math.round(totalSettled * 100) / 100,
        totalUnsettled: Math.round(totalUnsettled * 100) / 100,
      },
      categoryBreakdown,
      participantBreakdown,
    };
  }
}

