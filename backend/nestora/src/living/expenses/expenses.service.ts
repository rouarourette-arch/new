import {
  BadRequestException,
  ConflictException,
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

    if (dto.creationRequestId) {
      const existing = await this.prisma.householdExpense.findUnique({
        where: { creationRequestId: dto.creationRequestId },
        include: {
          createdBy: { select: { id: true, fullName: true } },
          shares: { include: { user: { select: { id: true, fullName: true, email: true } } } },
          debts: { include: { debtor: { select: { id: true, fullName: true } }, creditor: { select: { id: true, fullName: true } } } },
        },
      });
      if (existing) {
        if (existing.householdId !== householdId || existing.createdById !== currentUserId) {
          throw new ConflictException('This expense request ID has already been used');
        }
        return this.withPaymentStatus(existing);
      }
    }

    const payerId = dto.payerUserId || currentUserId;

    await this.validateActiveHouseholdMembers(
      this.prisma,
      householdId,
      [...dto.participants.map((p) => p.userId), payerId],
    );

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
          createdById: currentUserId,
          ...(dto.creationRequestId ? { creationRequestId: dto.creationRequestId } : {}),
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
              householdId,
              source: 'EXPENSE',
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

      const createdExpense = await tx.householdExpense.findUnique({
        where: { id: expense.id },
        include: {
          createdBy: {
            select: { id: true, fullName: true },
          },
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
      return createdExpense ? this.withPaymentStatus(createdExpense) : createdExpense;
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

    const expenses = await this.prisma.householdExpense.findMany({
      where,
      include: {
        createdBy: {
          select: { id: true, fullName: true },
        },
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
    return expenses.map((expense) => this.withPaymentStatus(expense));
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
        createdBy: {
          select: { id: true, fullName: true },
        },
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

    return this.withPaymentStatus(expense);
  }

  /**
   * Update expense details and recalculate shares/debts if required
   */
  async update(
    householdId: string,
    expenseId: string,
    currentUserId: string,
    dto: UpdateExpenseDto,
    canEditAll = false,
  ) {
    const expense = await this.prisma.householdExpense.findFirst({
      where: { id: expenseId, householdId },
      include: { debts: { include: { settlements: true } } },
    });

    if (!expense) {
      throw new NotFoundException(`Expense ${expenseId} not found`);
    }

    if (!canEditAll && expense.createdById !== currentUserId) {
      throw new ForbiddenException('You can only edit expenses you created');
    }

    const financialChangeRequested =
      dto.amount !== undefined ||
      dto.payerUserId !== undefined ||
      dto.participants !== undefined ||
      dto.splitMethod !== undefined;

    if (financialChangeRequested) {
      const financialFields: Array<[string, unknown]> = [
        ['amount', dto.amount],
        ['payerUserId', dto.payerUserId],
        ['participants', dto.participants],
        ['splitMethod', dto.splitMethod],
      ];
      const missingFinancialFields = financialFields
        .filter(([, value]) => value === undefined)
        .map(([name]) => name);

      if (missingFinancialFields.length > 0) {
        throw new BadRequestException(
          `Financial expense updates require a complete split: ${missingFinancialFields.join(', ')} must be provided`,
        );
      }
    }

    // Check if any debt has recorded settlements
    const hasSettlements = expense.debts.some((d) => d.settlements.length > 0);
    if (hasSettlements && financialChangeRequested) {
      throw new BadRequestException(
        'Cannot modify amounts or participants for an expense that already has recorded settlements',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // Any change to amount, payer, split method, or participants replaces the
      // full financial allocation. Validate membership before changing records.
      if (financialChangeRequested) {
        const finalAmount = dto.amount!;
        const payerId = dto.payerUserId!;
        const participants = dto.participants!;
        const splitMethod = dto.splitMethod!;

        await this.validateActiveHouseholdMembers(
          tx,
          householdId,
          [...participants.map((p) => p.userId), payerId],
        );

        // Calculate first so invalid allocations cannot touch existing records.
        const shares = SplitEngine.calculateShares(
          finalAmount,
          splitMethod,
          participants,
        );

        // The settlement check above protects existing settlement history.
        // These replacements and the expense update share one transaction.
        await tx.debt.deleteMany({ where: { expenseId } });
        await tx.expenseShare.deleteMany({ where: { expenseId } });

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
                householdId,
                source: 'EXPENSE',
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
          createdBy: {
            select: { id: true, fullName: true },
          },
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

      await tx.auditLog.create({
        data: {
          action: 'EXPENSE_UPDATED',
          entityType: 'EXPENSE',
          entityId: expenseId,
          userId: currentUserId,
          workspaceId: householdId,
        },
      });

      return this.withPaymentStatus(updated);
    });
  }

  private withPaymentStatus<T extends { shares: any[]; debts: any[] }>(expense: T) {
    const debtRecords = expense.debts ?? [];
    const shares = (expense.shares ?? []).map((share) => {
      const debt = debtRecords.find((item) => item.debtorId === share.userId);
      const shareAmount = Number(share.shareAmount);
      const debtAmount = debt ? Number(debt.amount) : 0;
      const remainingAmount = debt ? Number(debt.remainingAmount) : 0;
      const paidAmount = debt
        ? Math.max(0, Math.round((debtAmount - remainingAmount) * 100) / 100)
        : Number(share.isPaid ? share.shareAmount : 0);
      const paymentStatus = debt
        ? remainingAmount <= 0
          ? 'PAID'
          : paidAmount > 0
            ? 'PARTIALLY_PAID'
            : 'UNPAID'
        : share.isPaid
          ? 'PAID'
          : 'UNPAID';

      return {
        ...share,
        debtId: debt?.id ?? null,
        paymentStatus,
        paidAmount,
        remainingAmount: debt ? remainingAmount : 0,
      };
    });
    const paymentStatus = debtRecords.length === 0
      ? 'PAID'
      : debtRecords.every((debt) => Number(debt.remainingAmount) <= 0)
        ? 'PAID'
        : debtRecords.some((debt) => Number(debt.remainingAmount) < Number(debt.amount))
          ? 'PARTIALLY_PAID'
          : 'UNPAID';

    return { ...expense, shares, paymentStatus };
  }

  private async validateActiveHouseholdMembers(
    client: Pick<PrismaService, 'membership'>,
    householdId: string,
    userIds: string[],
  ) {
    const requiredUserIds = Array.from(new Set(userIds));
    const activeMembers = await client.membership.findMany({
      where: {
        workspaceId: householdId,
        userId: { in: requiredUserIds },
        status: 'ACTIVE',
      },
      include: {
        role: true,
      },
    });

    if (activeMembers.length !== requiredUserIds.length) {
      throw new BadRequestException(
        'Payer and all participants must have an active membership in this household',
      );
    }

    const providerMember = activeMembers.find((m) => m.role?.name === 'PROVIDER');
    if (providerMember) {
      throw new BadRequestException(
        'PROVIDER members cannot be selected as payer or participant in household expenses',
      );
    }

    const ineligibleMember = activeMembers.find(
      (m) => m.role?.name && !['OWNER', 'ROOMMATE'].includes(m.role.name),
    );
    if (ineligibleMember) {
      throw new BadRequestException(
        'Payer and all participants must be eligible household members (OWNER or ROOMMATE)',
      );
    }
  }

  /**
   * Delete an expense (if no settlements exist)
   */
  async delete(
    householdId: string,
    expenseId: string,
    currentUserId: string,
  ) {
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: currentUserId, workspaceId: householdId } },
      include: { role: { select: { name: true } } },
    });
    if (membership?.status !== 'ACTIVE' || membership.role.name !== 'OWNER') {
      throw new ForbiddenException('Only an active household owner can delete expenses');
    }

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

