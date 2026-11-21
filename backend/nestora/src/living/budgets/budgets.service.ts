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

  async create(householdId: string, userId: string, dto: CreateBudgetDto) {
    const start = new Date(dto.startDate);
    const end = new Date(dto.endDate);

    if (end < start) {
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

    const results = [];
    for (const budget of budgets) {
      // Aggregate expenses within budget dates
      const expenses = await this.prisma.householdExpense.findMany({
        where: {
          householdId,
          expenseDate: {
            gte: budget.startDate,
            lte: budget.endDate,
          },
        },
        select: { amount: true },
      });

      const actualSpent = expenses.reduce(
        (sum, exp) => sum + Number(exp.amount),
        0,
      );
      const budgetAmount = Number(budget.amount);
      const remaining = Math.max(0, budgetAmount - actualSpent);
      const utilization =
        budgetAmount > 0 ? (actualSpent / budgetAmount) * 100 : 0;

      results.push({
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
      });
    }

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

    if (end < start) {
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

    return { message: 'Budget deleted successfully' };
  }
}

