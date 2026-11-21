import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateSettlementDto } from '../expenses/dto/create-settlement.dto.js';
import { Prisma } from '../../../../generated/prisma/client.js';

@Injectable()
export class DebtsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * List all debts in the household
   */
  async findAll(
    householdId: string,
    filters?: { status?: string; debtorId?: string; creditorId?: string },
  ) {
    return this.prisma.debt.findMany({
      where: {
        expense: { householdId },
        ...(filters?.status ? { status: filters.status } : {}),
        ...(filters?.debtorId ? { debtorId: filters.debtorId } : {}),
        ...(filters?.creditorId ? { creditorId: filters.creditorId } : {}),
      },
      include: {
        debtor: { select: { id: true, fullName: true, email: true, avatar: true } },
        creditor: { select: { id: true, fullName: true, email: true, avatar: true } },
        expense: { select: { id: true, title: true, category: true, expenseDate: true } },
        settlements: true,
      },
      orderBy: { expense: { expenseDate: 'desc' } },
    });
  }

  /**
   * Get single debt details
   */
  async findOne(householdId: string, debtId: string) {
    const debt = await this.prisma.debt.findFirst({
      where: {
        id: debtId,
        expense: { householdId },
      },
      include: {
        debtor: { select: { id: true, fullName: true, email: true, avatar: true } },
        creditor: { select: { id: true, fullName: true, email: true, avatar: true } },
        expense: { select: { id: true, title: true, category: true, amount: true, expenseDate: true } },
        settlements: {
          include: {
            user: { select: { id: true, fullName: true } },
          },
          orderBy: { settlementDate: 'desc' },
        },
      },
    });

    if (!debt) {
      throw new NotFoundException(`Debt ${debtId} not found`);
    }

    return debt;
  }

  /**
   * List all settlement records for a household
   */
  async findAllSettlements(householdId: string) {
    return this.prisma.settlement.findMany({
      where: { debt: { expense: { householdId } } },
      include: {
        debt: {
          include: {
            debtor: { select: { id: true, fullName: true, email: true, avatar: true } },
            creditor: { select: { id: true, fullName: true, email: true, avatar: true } },
            expense: { select: { id: true, title: true, category: true, amount: true, expenseDate: true } },
          },
        },
        user: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { settlementDate: 'desc' },
    });
  }

  /**
   * Record a settlement payment towards a debt
   */
  async recordSettlement(
    householdId: string,
    debtId: string,
    userId: string,
    dto: CreateSettlementDto,
  ) {
    const debt = await this.prisma.debt.findFirst({
      where: {
        id: debtId,
        expense: { householdId },
      },
      include: {
        debtor: true,
        creditor: true,
      },
    });

    if (!debt) {
      throw new NotFoundException(`Debt ${debtId} not found`);
    }

    if (debt.status === 'PAID' || Number(debt.remainingAmount) <= 0) {
      throw new BadRequestException('This debt has already been fully settled');
    }

    const paymentAmount = Number(dto.amount);
    const remaining = Number(debt.remainingAmount);

    if (paymentAmount > remaining) {
      throw new BadRequestException(
        `Settlement amount (${paymentAmount.toFixed(2)}) exceeds remaining debt (${remaining.toFixed(2)})`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Create Settlement record
      const settlement = await tx.settlement.create({
        data: {
          amount: new Prisma.Decimal(paymentAmount.toFixed(2)),
          settlementDate: dto.settlementDate
            ? new Date(dto.settlementDate)
            : new Date(),
          method: dto.method.trim().toUpperCase(),
          note: dto.note?.trim() || null,
          debtId,
          userId,
        },
      });

      // 2. Calculate remaining balance
      const newRemainingNum = Math.max(
        0,
        Math.round((remaining - paymentAmount) * 100) / 100,
      );
      const isFullySettled = newRemainingNum === 0;

      // 3. Update Debt status and remainingAmount
      const updatedDebt = await tx.debt.update({
        where: { id: debtId },
        data: {
          remainingAmount: new Prisma.Decimal(newRemainingNum.toFixed(2)),
          status: isFullySettled ? 'PAID' : 'PARTIALLY_PAID',
        },
      });

      // 4. If fully paid, update debtor's ExpenseShare
      if (isFullySettled) {
        await tx.expenseShare.updateMany({
          where: {
            expenseId: debt.expenseId,
            userId: debt.debtorId,
          },
          data: {
            isPaid: true,
          },
        });
      }

      // 5. AuditLog
      await tx.auditLog.create({
        data: {
          action: 'SETTLEMENT_RECORDED',
          entityType: 'SETTLEMENT',
          entityId: settlement.id,
          userId,
          workspaceId: householdId,
        },
      });

      return {
        settlement,
        debt: {
          id: updatedDebt.id,
          remainingAmount: updatedDebt.remainingAmount,
          status: updatedDebt.status,
        },
      };
    });
  }

  /**
   * Aggregate net financial balance matrix for household
   */
  async getHouseholdBalanceSummary(householdId: string, currentUserId: string) {
    const activeDebts = await this.prisma.debt.findMany({
      where: {
        expense: { householdId },
        status: { in: ['PENDING', 'PARTIALLY_PAID'] },
      },
      include: {
        debtor: { select: { id: true, fullName: true, avatar: true } },
        creditor: { select: { id: true, fullName: true, avatar: true } },
      },
    });

    let totalIOwe = 0;
    let totalOwedToMe = 0;
    const balanceWithUser: Record<
      string,
      { user: any; amountOwedToMe: number; amountIOwe: number; net: number }
    > = {};

    activeDebts.forEach((debt) => {
      const remaining = Number(debt.remainingAmount);

      if (debt.debtorId === currentUserId) {
        totalIOwe += remaining;
        const otherId = debt.creditorId;
        if (!balanceWithUser[otherId]) {
          balanceWithUser[otherId] = {
            user: debt.creditor,
            amountOwedToMe: 0,
            amountIOwe: 0,
            net: 0,
          };
        }
        balanceWithUser[otherId].amountIOwe += remaining;
      } else if (debt.creditorId === currentUserId) {
        totalOwedToMe += remaining;
        const otherId = debt.debtorId;
        if (!balanceWithUser[otherId]) {
          balanceWithUser[otherId] = {
            user: debt.debtor,
            amountOwedToMe: 0,
            amountIOwe: 0,
            net: 0,
          };
        }
        balanceWithUser[otherId].amountOwedToMe += remaining;
      }
    });

    // Compute net per user
    Object.values(balanceWithUser).forEach((entry) => {
      entry.amountOwedToMe = Math.round(entry.amountOwedToMe * 100) / 100;
      entry.amountIOwe = Math.round(entry.amountIOwe * 100) / 100;
      entry.net = Math.round((entry.amountOwedToMe - entry.amountIOwe) * 100) / 100;
    });

    return {
      totalIOwe: Math.round(totalIOwe * 100) / 100,
      totalOwedToMe: Math.round(totalOwedToMe * 100) / 100,
      netBalance: Math.round((totalOwedToMe - totalIOwe) * 100) / 100,
      breakdown: Object.values(balanceWithUser),
    };
  }
}

