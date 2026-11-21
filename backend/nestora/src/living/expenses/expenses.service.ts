import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateExpenseDto } from './dto/create-expense.dto.js';
import { UpdateExpenseDto } from './dto/update-expense.dto.js';
import { SplitEngine, SplitMethod } from './split-engine.js';
import { Prisma } from '../../../../generated/prisma/client.js';

@Injectable()
export class ExpensesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create shared expense, compute participant shares, and generate debts
   */
  async createExpense(
    householdId: string,
    currentUserId: string,
    dto: CreateExpenseDto,
  ) {
    const household = await this.prisma.household.findUnique({
      where: { workspaceId: householdId },
    });

    if (!household) {
      throw new NotFoundException(`Household ${householdId} not found`);
    }

    const payerId = dto.payerUserId || currentUserId;

    // Validate all participants and payer belong to household
    const requiredUserIds = Array.from(
      new Set([...dto.participants.map((p) => p.userId), payerId]),
    );

    const activeMembers = await this.prisma.membership.findMany({
      where: {
        workspaceId: householdId,
        userId: { in: requiredUserIds },
        status: 'ACTIVE',
      },
    });

    if (activeMembers.length !== requiredUserIds.length) {
      throw new BadRequestException(
        'Payer and all participants must have an active membership in this household',
      );
    }

    // Calculate shares using SplitEngine
    const shares = SplitEngine.calculateShares(
      dto.amount,
      dto.splitMethod,
      dto.participants,
    );

    return this.prisma.$transaction(async (tx) => {
      // 1. Create HouseholdExpense
      const expense = await tx.householdExpense.create({
        data: {
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          amount: new Prisma.Decimal(dto.amount.toFixed(2)),
          category: dto.category.trim().toUpperCase(),
          expenseDate: dto.expenseDate ? new Date(dto.expenseDate) : new Date(),
          householdId,
        },
      });

      // 2. Create ExpenseShare for each participant
      for (const share of shares) {
        const isPayer = share.userId === payerId;
        await tx.expenseShare.create({
          data: {
            expenseId: expense.id,
            userId: share.userId,
            shareAmount: share.shareAmount,
            sharePercentage: share.sharePercentage,
            isPaid: isPayer,
          },
        });

        // 3. Generate Debt if participant is not the payer and owes an amount > 0
        if (!isPayer && Number(share.shareAmount) > 0) {
          await tx.debt.create({
            data: {
              expenseId: expense.id,
              debtorId: share.userId,
              creditorId: payerId,
              amount: share.shareAmount,
              remainingAmount: share.shareAmount,
              status: 'PENDING',
            },
          });
        }
      }

      // 4. AuditLog
      await tx.auditLog.create({
        data: {
          action: 'EXPENSE_CREATED',
          entityType: 'EXPENSE',
          entityId: expense.id,
          userId: currentUserId,
          workspaceId: householdId,
        },
      });

      return tx.householdExpense.findUnique({
        where: { id: expense.id },
        include: {
          shares: {
            include: {
              user: {
                select: { id: true, fullName: true, email: true },
              },
            },
          },
          debts: {
            include: {
              debtor: { select: { id: true, fullName: true } },
              creditor: { select: { id: true, fullName: true } },
            },
          },
        },
      });
    });
  }

  /**
   * List all shared expenses of a household
   */
  async findAll(
    householdId: string,
    filters?: { category?: string; fromDate?: string; toDate?: string },
  ) {
    const where: Prisma.HouseholdExpenseWhereInput = {
      householdId,
      ...(filters?.category
        ? { category: filters.category.trim().toUpperCase() }
        : {}),
      ...(filters?.fromDate || filters?.toDate
        ? {
            expenseDate: {
              ...(filters.fromDate ? { gte: new Date(filters.fromDate) } : {}),
              ...(filters.toDate ? { lte: new Date(filters.toDate) } : {}),
            },
          }
        : {}),
    };

    return this.prisma.householdExpense.findMany({
      where,
      include: {
        shares: {
          include: {
            user: {
              select: { id: true, fullName: true, email: true },
            },
          },
        },
        debts: {
          select: {
            id: true,
            debtorId: true,
            creditorId: true,
            amount: true,
            remainingAmount: true,
            status: true,
          },
        },
      },
      orderBy: { expenseDate: 'desc' },
    });
  }

  /**
   * Get single expense details
   */
  async findOne(householdId: string, expenseId: string) {
    const expense = await this.prisma.householdExpense.findFirst({
      where: {
        id: expenseId,
        householdId,
      },
      include: {
        shares: {
          include: {
            user: {
              select: { id: true, fullName: true, email: true, avatar: true },
            },
          },
        },
        debts: {
          include: {
            debtor: { select: { id: true, fullName: true, email: true } },
            creditor: { select: { id: true, fullName: true, email: true } },
            settlements: true,
          },
        },
      },
    });

    if (!expense) {
      throw new NotFoundException(`Expense ${expenseId} not found`);
    }

    return expense;
  }

  /**
   * Update expense details and recalculate shares/debts if required
   */
  async update(
    householdId: string,
    expenseId: string,
    currentUserId: string,
    dto: UpdateExpenseDto,
    isPlatformAdmin = false,
  ) {
    const expense = await this.prisma.householdExpense.findFirst({
      where: { id: expenseId, householdId },
      include: { debts: { include: { settlements: true } } },
    });

    if (!expense) {
      throw new NotFoundException(`Expense ${expenseId} not found`);
    }

    // Check if any debt has recorded settlements
    const hasSettlements = expense.debts.some((d) => d.settlements.length > 0);
    if (hasSettlements && (dto.amount || dto.participants || dto.splitMethod)) {
      throw new BadRequestException(
        'Cannot modify amounts or participants for an expense that already has recorded settlements',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      let finalAmount = Number(expense.amount);
      if (dto.amount !== undefined) {
        finalAmount = dto.amount;
      }

      // If financial parameters changed, recompute shares & debts
      if (dto.participants && dto.splitMethod) {
        const payerId = dto.payerUserId || currentUserId;

        // Delete old debts and shares
        await tx.debt.deleteMany({ where: { expenseId } });
        await tx.expenseShare.deleteMany({ where: { expenseId } });

        // Calculate new shares
        const shares = SplitEngine.calculateShares(
          finalAmount,
          dto.splitMethod,
          dto.participants,
        );

        for (const share of shares) {
          const isPayer = share.userId === payerId;
          await tx.expenseShare.create({
            data: {
              expenseId,
              userId: share.userId,
              shareAmount: share.shareAmount,
              sharePercentage: share.sharePercentage,
              isPaid: isPayer,
            },
          });

          if (!isPayer && Number(share.shareAmount) > 0) {
            await tx.debt.create({
              data: {
                expenseId,
                debtorId: share.userId,
                creditorId: payerId,
                amount: share.shareAmount,
                remainingAmount: share.shareAmount,
                status: 'PENDING',
              },
            });
          }
        }
      }

      // Update expense metadata
      const updated = await tx.householdExpense.update({
        where: { id: expenseId },
        data: {
          ...(dto.title ? { title: dto.title.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description?.trim() || null }
            : {}),
          ...(dto.amount !== undefined
            ? { amount: new Prisma.Decimal(dto.amount.toFixed(2)) }
            : {}),
          ...(dto.category ? { category: dto.category.trim().toUpperCase() } : {}),
          ...(dto.expenseDate ? { expenseDate: new Date(dto.expenseDate) } : {}),
        },
        include: {
          shares: true,
          debts: true,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'EXPENSE_UPDATED',
          entityType: 'EXPENSE',
          entityId: expenseId,
          userId: currentUserId,
          workspaceId: householdId,
        },
      });

      return updated;
    });
  }

  /**
   * Delete an expense (if no settlements exist)
   */
  async delete(
    householdId: string,
    expenseId: string,
    currentUserId: string,
    isPlatformAdmin = false,
  ) {
    const expense = await this.prisma.householdExpense.findFirst({
      where: { id: expenseId, householdId },
      include: { debts: { include: { settlements: true } } },
    });

    if (!expense) {
      throw new NotFoundException(`Expense ${expenseId} not found`);
    }

    const hasSettlements = expense.debts.some((d) => d.settlements.length > 0);
    if (hasSettlements) {
      throw new BadRequestException(
        'Cannot delete an expense that already has recorded settlements',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.debt.deleteMany({ where: { expenseId } });
      await tx.expenseShare.deleteMany({ where: { expenseId } });
      await tx.householdExpense.delete({ where: { id: expenseId } });

      await tx.auditLog.create({
        data: {
          action: 'EXPENSE_DELETED',
          entityType: 'EXPENSE',
          entityId: expenseId,
          userId: currentUserId,
          workspaceId: householdId,
        },
      });
    });

    return { message: 'Expense deleted successfully' };
  }
}

