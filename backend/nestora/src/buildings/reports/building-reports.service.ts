import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

const FINANCIAL_CATEGORIES = ['RENT', 'WATER', 'ELECTRICITY', 'MAINTENANCE', 'REPAIRS', 'CLEANING'];
const FINANCIAL_CATEGORY_SET = new Set(FINANCIAL_CATEGORIES);
const CONTRIBUTION_CATEGORY_SET = new Set([...FINANCIAL_CATEGORIES, 'MONTHLY DUES']);
const SHARED_CATEGORIES = new Set(['MAINTENANCE', 'REPAIRS', 'CLEANING']);
const NON_OPERATING_CATEGORIES = new Set(['RENT', 'WATER', 'ELECTRICITY', 'MONTHLY DUES']);
const normalizeCategory = (category: string) => category.trim().toUpperCase();
const categoryKey = (category: string) => {
  const normalized = normalizeCategory(category);
  if (normalized === 'RENT') return 'rent';
  if (normalized === 'WATER') return 'water';
  if (normalized === 'ELECTRICITY') return 'electricity';
  if (normalized === 'MONTHLY DUES') return 'monthlyDues';
  return SHARED_CATEGORIES.has(normalized) ? 'shared' : null;
};

type ReportAccess = { role: string; userId: string; permissions?: string[] };
type DateRange = { start?: Date; endExclusive?: Date };

function parseDateRange(startDate?: string, endDate?: string): DateRange {
  const parse = (value: string | undefined, label: string) => {
    if (!value) return undefined;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException(`${label} must use YYYY-MM-DD`);
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
      throw new BadRequestException(`${label} is not a valid date`);
    }
    return date;
  };
  const start = parse(startDate, 'startDate');
  const end = parse(endDate, 'endDate');
  if (start && end && start > end) throw new BadRequestException('startDate must not be after endDate');
  const endExclusive = end ? new Date(end.getTime() + 24 * 60 * 60 * 1000) : undefined;
  return { start, endExclusive };
}

function money(value: number) { return Number(value.toFixed(2)); }

@Injectable()
export class BuildingReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async getFinancialReport(buildingId: string, access: ReportAccess, startDate?: string, endDate?: string) {
    const role = access.role.toUpperCase();
    const management = ['OWNER', 'MANAGER', 'WORKSPACE_OWNER', 'WORKSPACE_MANAGER', 'PLATFORM_ADMIN'].includes(role);
    const resident = role === 'RESIDENT';
    if (!management && !resident) throw new ForbiddenException('Building financial reports are not available to this workspace role');
    if (management && role !== 'OWNER' && role !== 'WORKSPACE_OWNER' && role !== 'PLATFORM_ADMIN'
      && !access.permissions?.includes('reports:export')) {
      throw new ForbiddenException('Financial report permission is required');
    }
    if (!access.userId && role !== 'PLATFORM_ADMIN') throw new ForbiddenException('An authenticated workspace member is required');

    const range = parseDateRange(startDate, endDate);
    const building = await this.prisma.building.findUnique({ where: { workspaceId: buildingId } });
    if (!building) throw new NotFoundException(`Building ${buildingId} not found`);

    const apartments = await this.prisma.apartment.findMany({
      where: {
        buildingId,
        ...(resident ? { residencies: { some: { userId: access.userId, endDate: null } } } : {}),
      },
      select: { id: true, number: true, floor: true, area: true },
      orderBy: [{ floor: 'asc' }, { number: 'asc' }],
    });
    const apartmentIds = apartments.map((apartment) => apartment.id);
    const dateFilter = range.start || range.endExclusive
      ? { gte: range.start, lt: range.endExclusive }
      : undefined;
    const expenseWhere = {
      buildingId,
      ...(resident ? { contributions: { some: { apartmentId: { in: apartmentIds } } } } : {}),
      ...(dateFilter ? { expenseDate: dateFilter } : {}),
    };
    const contributionWhere = {
      apartment: {
        buildingId,
        ...(resident ? { id: { in: apartmentIds } } : {}),
      },
      expense: {
        ...(dateFilter ? { expenseDate: dateFilter } : {}),
      },
    };
    const paymentDateFilter = dateFilter ? { paymentDate: dateFilter } : {};

    const [expenses, contributions, payments] = await Promise.all([
      this.prisma.buildingExpense.findMany({
        where: expenseWhere,
        select: { id: true, amount: true, category: true, expenseDate: true },
        orderBy: { expenseDate: 'asc' },
      }),
      this.prisma.contribution.findMany({
        where: contributionWhere,
        select: {
          id: true, apartmentId: true, amount: true, paidAmount: true, remainingAmount: true, status: true, dueDate: true,
          expense: { select: { title: true, category: true, expenseDate: true } },
        },
      }),
      this.prisma.buildingPayment.findMany({
        where: {
          contribution: {
            apartment: { buildingId, ...(resident ? { id: { in: apartmentIds } } : {}) },
          },
          ...paymentDateFilter,
        },
        select: {
          id: true, amount: true, paymentDate: true, method: true,
          contribution: { select: { expense: { select: { title: true, category: true } }, apartment: { select: { id: true, number: true } } } },
        },
        orderBy: { paymentDate: 'desc' },
      }),
    ]);

    // Historic rows use display casing (for example "Maintenance" and
    // "Cleaning"), while newer writes store canonical uppercase values.
    // Normalize after querying by workspace so both formats are included.
    const filteredExpenses = expenses.filter((expense) => FINANCIAL_CATEGORY_SET.has(normalizeCategory(expense.category)));
    const filteredContributions = contributions.filter((contribution) => CONTRIBUTION_CATEGORY_SET.has(normalizeCategory(contribution.expense.category)));
    const filteredPayments = payments.filter((payment) => CONTRIBUTION_CATEGORY_SET.has(normalizeCategory(payment.contribution.expense.category)));

    const scopedExpenseRows = resident
      ? filteredContributions.map((contribution) => ({
        category: contribution.expense.category,
        amount: contribution.amount,
        expenseDate: contribution.expense.expenseDate,
      }))
      : filteredExpenses;
    // Rent and monthly dues are collections, not incurred expenses. Preserve
    // monthly dues in contribution balances while keeping them out of operating costs.
    const totalExpenses = scopedExpenseRows.reduce((sum, expense) =>
      sum + (NON_OPERATING_CATEGORIES.has(normalizeCategory(expense.category)) ? 0 : Number(expense.amount)), 0);
    const totalBilled = filteredContributions.reduce((sum, contribution) => sum + Number(contribution.amount), 0);
    const totalCollected = filteredContributions.reduce((sum, contribution) => sum + Number(contribution.paidAmount), 0);
    const totalOutstanding = filteredContributions.reduce((sum, contribution) => sum + Number(contribution.remainingAmount), 0);
    const overdueCutoff = new Date();
    overdueCutoff.setUTCHours(0, 0, 0, 0);
    const totalOverdue = filteredContributions.reduce((sum, contribution) =>
      sum + (contribution.dueDate < overdueCutoff && Number(contribution.remainingAmount) > 0 ? Number(contribution.remainingAmount) : 0), 0);
    const collectionRate = totalBilled > 0 ? money((totalCollected / totalBilled) * 100) : 0;

    const expenseByCategory = new Map<string, { totalAmount: number; count: number }>();
    const emptyMonth = () => ({ expenses: 0, rentPayments: 0, monthlyDuesPayments: 0, sharedPayments: 0, utilityPayments: 0 });
    const monthly = new Map<string, ReturnType<typeof emptyMonth>>();
    for (const expense of scopedExpenseRows) {
      const category = normalizeCategory(expense.category);
      if (NON_OPERATING_CATEGORIES.has(category)) continue;
      const current = expenseByCategory.get(category) ?? { totalAmount: 0, count: 0 };
      expenseByCategory.set(category, { totalAmount: current.totalAmount + Number(expense.amount), count: current.count + 1 });
      const month = expense.expenseDate.toISOString().slice(0, 7);
      const entry = monthly.get(month) ?? emptyMonth();
      if (!NON_OPERATING_CATEGORIES.has(normalizeCategory(expense.category))) entry.expenses += Number(expense.amount);
      monthly.set(month, entry);
    }
    for (const payment of filteredPayments) {
      const month = payment.paymentDate.toISOString().slice(0, 7);
      const entry = monthly.get(month) ?? emptyMonth();
      const key = categoryKey(payment.contribution.expense.category);
      if (key === 'rent') entry.rentPayments += Number(payment.amount);
      else if (key === 'monthlyDues') entry.monthlyDuesPayments += Number(payment.amount);
      else if (key === 'shared') entry.sharedPayments += Number(payment.amount);
      else if (key === 'water' || key === 'electricity') entry.utilityPayments += Number(payment.amount);
      monthly.set(month, entry);
    }
    const categoryBreakdown = [...expenseByCategory.entries()].map(([category, totals]) => ({
      category, totalAmount: money(totals.totalAmount), total: money(totals.totalAmount), expenseCount: totals.count,
    }));

    const financialCategories: Record<string, { billed: number; paid: number; outstanding: number; overdue: number }> = {
      rent: { billed: 0, paid: 0, outstanding: 0, overdue: 0 },
      water: { billed: 0, paid: 0, outstanding: 0, overdue: 0 },
      electricity: { billed: 0, paid: 0, outstanding: 0, overdue: 0 },
      shared: { billed: 0, paid: 0, outstanding: 0, overdue: 0 },
      monthlyDues: { billed: 0, paid: 0, outstanding: 0, overdue: 0 },
    };
    for (const contribution of filteredContributions) {
      const key = categoryKey(contribution.expense.category);
      if (!key) continue;
      financialCategories[key].billed += Number(contribution.amount);
      financialCategories[key].paid += Number(contribution.paidAmount);
      financialCategories[key].outstanding += Number(contribution.remainingAmount);
      if (contribution.dueDate < overdueCutoff && Number(contribution.remainingAmount) > 0) {
        financialCategories[key].overdue += Number(contribution.remainingAmount);
      }
    }

    const unitBalances = apartments.map((apartment) => {
      const rows = filteredContributions.filter((contribution) => contribution.apartmentId === apartment.id);
      const billed = rows.reduce((sum, row) => sum + Number(row.amount), 0);
      const paid = rows.reduce((sum, row) => sum + Number(row.paidAmount), 0);
      const outstanding = rows.reduce((sum, row) => sum + Number(row.remainingAmount), 0);
      const overdue = rows.reduce((sum, row) => sum + (row.dueDate < overdueCutoff && Number(row.remainingAmount) > 0 ? Number(row.remainingAmount) : 0), 0);
      const unpaidCount = rows.filter((row) => Number(row.remainingAmount) > 0).length;
      return {
        apartmentId: apartment.id, number: apartment.number, unitNumber: apartment.number, floor: apartment.floor, area: apartment.area,
        totalBilled: money(billed), totalDue: money(billed), totalPaid: money(paid), totalOutstanding: money(outstanding),
        balance: money(outstanding), totalOverdue: money(overdue), status: unpaidCount === 0 ? 'SETTLED' : 'PENDING',
        hasOutstanding: outstanding > 0, unpaidContributionsCount: unpaidCount,
      };
    });
    const summary = {
      totalExpenses: money(totalExpenses), totalBilled: money(totalBilled), totalCollected: money(totalCollected),
      totalOutstanding: money(totalOutstanding), totalOverdue: money(totalOverdue), collectionRate,
    };

    return {
      buildingId, scope: resident ? 'APARTMENT' : 'BUILDING', ...summary, summary,
      dateRange: { startDate: startDate ?? null, endDate: endDate ?? null },
      categoryBreakdown,
      financialCategories: Object.fromEntries(Object.entries(financialCategories).map(([key, totals]) => [key, {
        billed: money(totals.billed), paid: money(totals.paid), outstanding: money(totals.outstanding), overdue: money(totals.overdue),
      }])),
      unitBalances,
      monthlySummary: [...monthly.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, totals]) => ({
        month,
        expenses: money(totals.expenses),
        rentPayments: money(totals.rentPayments),
        monthlyDuesPayments: money(totals.monthlyDuesPayments),
        sharedPayments: money(totals.sharedPayments),
        utilityPayments: money(totals.utilityPayments),
      })),
      recentPayments: filteredPayments.slice(0, 10).map((payment) => ({
        id: payment.id, amount: payment.amount, paymentDate: payment.paymentDate, method: payment.method,
        apartmentNumber: payment.contribution.apartment.number, expenseTitle: payment.contribution.expense.title,
      })),
    };
  }
}
