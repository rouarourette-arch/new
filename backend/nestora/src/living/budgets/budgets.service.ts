import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateBudgetDto, UpdateBudgetDto } from './dto/create-budget.dto.js';
import { Prisma } from '../../../../generated/prisma/client.js';

@Injectable()
export class BudgetsService {
  constructor(private readonly prisma: PrismaService) {}

  private normalizeCategory(value: string) {
    return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  private isHouseholdWideCap(name: string) {
    const normalized = this.normalizeCategory(name);
    return normalized.includes('HOUSEHOLDBUDGET') || normalized.includes('ALLCATEGORIES') || normalized === 'TOTALSPENDING';
  }

  private dateOnly(value: Date) {
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  }

  private todayInTimezone(timezone: string) {
    let parts: Record<string, string>;
    try {
      parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        year: 'numeric', month: '2-digit', day: '2-digit',
      }).formatToParts(new Date()).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
    } catch {
      parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
        timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit',
      }).formatToParts(new Date()).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
    }
    return new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
  }

  private calculationRange(budget: { period: string; startDate: Date; endDate: Date }, today: Date) {
    const storedStart = this.dateOnly(budget.startDate);
    const storedEnd = this.dateOnly(budget.endDate);
    const active = today >= storedStart && today <= storedEnd;
    const anchor = active ? today : storedEnd;
    const month = anchor.getUTCMonth();
    let periodStart = storedStart;
    let periodEnd = storedEnd;
    if (budget.period.toUpperCase() === 'MONTHLY') {
      periodStart = new Date(Date.UTC(anchor.getUTCFullYear(), month, 1));
      periodEnd = new Date(Date.UTC(anchor.getUTCFullYear(), month + 1, 0));
    } else if (budget.period.toUpperCase() === 'QUARTERLY') {
      const quarterStartMonth = Math.floor(month / 3) * 3;
      periodStart = new Date(Date.UTC(anchor.getUTCFullYear(), quarterStartMonth, 1));
      periodEnd = new Date(Date.UTC(anchor.getUTCFullYear(), quarterStartMonth + 3, 0));
    }
    return {
      start: periodStart > storedStart ? periodStart : storedStart,
      end: periodEnd < storedEnd ? periodEnd : storedEnd,
    };
  }

  async create(householdId: string, userId: string, dto: CreateBudgetDto) {
    const start = new Date(dto.startDate);
    const end = new Date(dto.endDate);

    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start) {
      throw new BadRequestException('End date cannot be earlier than start date');
    }

    const budget = await this.prisma.budget.create({
      data: {
        name: dto.name.trim(),
        amount: new Prisma.Decimal(dto.amount.toFixed(2)),
        period: dto.period.trim().toUpperCase(),
        startDate: start,
        endDate: end,
        householdId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'BUDGET_CREATED',
        entityType: 'BUDGET',
        entityId: budget.id,
        userId,
        workspaceId: householdId,
      },
    });

    return budget;
  }

  /**
   * List all budgets and compute actual spending vs. limit
   */
  async findAll(householdId: string) {
    const budgets = await this.prisma.budget.findMany({
      where: { householdId },
      orderBy: { startDate: 'desc' },
    });

    if (!budgets.length) return [];

    const workspace = await this.prisma.workspace.findUnique({
      where: { id: householdId },
      select: { timezone: true },
    });
    const today = this.todayInTimezone(workspace?.timezone ?? 'Africa/Tunis');
    const ranges = budgets.map((budget) => this.calculationRange(budget, today));

    // expenseDate is PostgreSQL DATE, so the cap's persisted inclusive calendar
    // range is compared as dates (without UTC/local-time boundary shifts).
    const expenses = await this.prisma.householdExpense.findMany({
      where: {
        householdId,
        expenseDate: {
          gte: ranges.reduce((min, range) => range.start < min ? range.start : min, ranges[0].start),
          lte: ranges.reduce((max, range) => range.end > max ? range.end : max, ranges[0].end),
        },
      },
      select: { id: true, amount: true, category: true, expenseDate: true },
    });

    const results = budgets.map((budget, index) => {
      const householdWide = this.isHouseholdWideCap(budget.name);
      const category = this.normalizeCategory(budget.name);
      const range = ranges[index];
      const actualSpent = expenses.reduce((sum, expense) => {
        const expenseDate = this.dateOnly(expense.expenseDate);
        if (expenseDate < range.start || expenseDate > range.end) return sum;
        if (!householdWide && this.normalizeCategory(expense.category) !== category) return sum;
        return sum + Number(expense.amount);
      }, 0);
      const budgetAmount = Number(budget.amount);
      const remaining = Math.max(0, budgetAmount - actualSpent);
      const utilization =
        budgetAmount > 0 ? (actualSpent / budgetAmount) * 100 : 0;

      return {
        id: budget.id,
        name: budget.name,
        amount: budget.amount,
        period: budget.period,
        startDate: budget.startDate,
        endDate: budget.endDate,
        actualSpent: Math.round(actualSpent * 100) / 100,
        remaining: Math.round(remaining * 100) / 100,
        utilizationPercentage: Math.round(utilization * 100) / 100,
        isOverBudget: actualSpent > budgetAmount,
      };
    });

    return results;
  }

  async update(
    householdId: string,
    budgetId: string,
    userId: string,
    dto: UpdateBudgetDto,
  ) {
    const budget = await this.prisma.budget.findFirst({
      where: { id: budgetId, householdId },
    });

    if (!budget) {
      throw new NotFoundException(`Budget ${budgetId} not found`);
    }

    const start = dto.startDate ? new Date(dto.startDate) : budget.startDate;
    const end = dto.endDate ? new Date(dto.endDate) : budget.endDate;

    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start) {
      throw new BadRequestException('End date cannot be earlier than start date');
    }

    const updated = await this.prisma.budget.update({
      where: { id: budgetId },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.amount !== undefined
          ? { amount: new Prisma.Decimal(dto.amount.toFixed(2)) }
          : {}),
        ...(dto.period ? { period: dto.period.trim().toUpperCase() } : {}),
        ...(dto.startDate ? { startDate: start } : {}),
        ...(dto.endDate ? { endDate: end } : {}),
      },
    });

    await this.prisma.auditLog.create({
      data: { action: 'BUDGET_UPDATED', entityType: 'BUDGET', entityId: budgetId, userId, workspaceId: householdId },
    });

    return updated;
  }

  async delete(householdId: string, budgetId: string, userId: string) {
    const budget = await this.prisma.budget.findFirst({
      where: { id: budgetId, householdId },
    });

    if (!budget) {
      throw new NotFoundException(`Budget ${budgetId} not found`);
    }

    await this.prisma.budget.delete({
      where: { id: budgetId },
    });

    await this.prisma.auditLog.create({
      data: { action: 'BUDGET_DELETED', entityType: 'BUDGET', entityId: budgetId, userId, workspaceId: householdId },
    });

    return { message: 'Budget deleted successfully' };
  }
}

