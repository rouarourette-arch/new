import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateSettlementDto } from '../expenses/dto/create-settlement.dto.js';
import { CreateManualDebtDto } from './dto/create-manual-debt.dto.js';
import { DebtStatus, Prisma } from '../../../../generated/prisma/client.js';
import { ContributionPointsService } from '../contribution-points/contribution-points.service.js';

@Injectable()
export class DebtsService {
  private readonly pointsService: ContributionPointsService;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() contributionPoints?: ContributionPointsService,
  ) {
    this.pointsService = contributionPoints ?? new ContributionPointsService(prisma);
  }

  /**
   * List all debts in the household
   */
  async findAll(
    householdId: string,
    userId: string,
    filters?: { status?: string; debtorId?: string; creditorId?: string },
  ) {
    const role = await this.assertFinancialAccess(householdId, userId);
    const roommateScope = role === 'ROOMMATE'
      ? await this.getEligibleFinancialMemberIds(householdId)
      : undefined;
    const validStatuses = ['PENDING', 'PARTIALLY_PAID', 'PAID'];
    if (filters?.status && !validStatuses.includes(filters.status)) {
      throw new BadRequestException(`Unsupported debt status: ${filters.status}`);
    }
    return this.prisma.debt.findMany({
      where: {
        householdId,
        ...(roommateScope ? {
          AND: [
            { debtorId: { in: [...roommateScope] }, creditorId: { in: [...roommateScope] } },
            { OR: [{ debtorId: userId }, { creditorId: userId }] },
          ],
        } : {}),
        ...(filters?.status ? { status: filters.status as DebtStatus } : {}),
        ...(filters?.debtorId ? { debtorId: filters.debtorId } : {}),
        ...(filters?.creditorId ? { creditorId: filters.creditorId } : {}),
      },
      include: {
        debtor: { select: { id: true, fullName: true, email: true, avatar: true } },
        creditor: { select: { id: true, fullName: true, email: true, avatar: true } },
        expense: { select: { id: true, title: true, category: true, expenseDate: true } },
        createdBy: { select: { id: true, fullName: true } },
        settlements: {
          include: { user: { select: { id: true, fullName: true } }, decisionBy: { select: { id: true, fullName: true } } },
          orderBy: { submittedAt: 'desc' },
        },
      },
      orderBy: [{ createdAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }],
    });
  }

  /**
   * Get single debt details
   */
  async findOne(householdId: string, debtId: string, userId: string) {
    const role = await this.assertFinancialAccess(householdId, userId);
    const roommateScope = role === 'ROOMMATE'
      ? await this.getEligibleFinancialMemberIds(householdId)
      : undefined;
    const debt = await this.prisma.debt.findFirst({
      where: {
        id: debtId,
        householdId,
        ...(roommateScope ? {
          debtorId: { in: [...roommateScope] },
          creditorId: { in: [...roommateScope] },
          OR: [{ debtorId: userId }, { creditorId: userId }],
        } : {}),
      },
      include: {
        debtor: { select: { id: true, fullName: true, email: true, avatar: true } },
        creditor: { select: { id: true, fullName: true, email: true, avatar: true } },
        expense: { select: { id: true, title: true, category: true, amount: true, expenseDate: true } },
        createdBy: { select: { id: true, fullName: true } },
        settlements: {
          include: {
            user: { select: { id: true, fullName: true } },
            decisionBy: { select: { id: true, fullName: true } },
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
  async findAllSettlements(householdId: string, userId: string) {
    const role = await this.assertFinancialAccess(householdId, userId);
    const roommateScope = role === 'ROOMMATE'
      ? await this.getEligibleFinancialMemberIds(householdId)
      : undefined;
    return this.prisma.settlement.findMany({
      where: {
        debt: {
          householdId,
          ...(roommateScope ? {
            debtorId: { in: [...roommateScope] },
            creditorId: { in: [...roommateScope] },
            OR: [{ debtorId: userId }, { creditorId: userId }],
          } : {}),
        },
      },
      include: {
        debt: {
          include: {
            debtor: { select: { id: true, fullName: true, email: true, avatar: true } },
            creditor: { select: { id: true, fullName: true, email: true, avatar: true } },
            expense: { select: { id: true, title: true, category: true, amount: true, expenseDate: true } },
            createdBy: { select: { id: true, fullName: true } },
          },
        },
        user: { select: { id: true, fullName: true, email: true } },
        decisionBy: { select: { id: true, fullName: true } },
      },
      orderBy: { submittedAt: 'desc' },
    });
  }

  private async getEligibleFinancialMemberIds(householdId: string): Promise<Set<string>> {
    const members = await this.prisma.membership.findMany({
      where: {
        workspaceId: householdId,
        status: 'ACTIVE',
        role: { name: { in: ['OWNER', 'ROOMMATE'] } },
      },
      select: { userId: true },
    });
    return new Set(members.map((member: { userId: string }) => member.userId));
  }

  private async assertFinancialAccess(householdId: string, userId: string): Promise<'OWNER' | 'ROOMMATE'> {
    const household = await this.prisma.household.findUnique({ where: { workspaceId: householdId }, select: { workspaceId: true } });
    if (!household) throw new NotFoundException('Living household not found');
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId: householdId } },
      include: { role: { select: { name: true } } },
    });
    if (!membership || membership.status !== 'ACTIVE') throw new ForbiddenException('Active household membership required');
    const role = membership.role.name.toUpperCase();
    if (role !== 'OWNER' && role !== 'ROOMMATE') throw new ForbiddenException('Financial records are not available to this role');
    return role;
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
    const paymentAmount = Number(dto.amount);
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      throw new BadRequestException('Settlement amount must be greater than zero');
    }
    const requestedDate = dto.settlementDate ? new Date(dto.settlementDate) : new Date();
    if (Number.isNaN(requestedDate.getTime())) throw new BadRequestException('Invalid settlement date');

    return this.prisma.$transaction(async (tx) => {
      // Re-read inside the transaction so eligibility and balance checks use current data.
      const debt = await tx.debt.findFirst({
        where: { id: debtId, householdId },
        include: {
          debtor: { select: { id: true, fullName: true } },
          creditor: { select: { id: true, fullName: true } },
          expense: { select: { title: true } },
        },
      });

      if (!debt) {
        throw new NotFoundException(`Debt ${debtId} not found`);
      }

      if (debt.debtorId !== userId) {
        throw new ForbiddenException('You can only pay your own household debt');
      }

      const membership = await tx.membership.findUnique({
        where: { userId_workspaceId: { userId, workspaceId: householdId } },
        include: { role: { select: { name: true } } },
      });
      if (
        !membership ||
        membership.status !== 'ACTIVE' ||
        !['OWNER', 'ROOMMATE'].includes(membership.role.name.toUpperCase())
      ) {
        throw new ForbiddenException('Only active household owners and roommates can record payments');
      }

      if (debt.status === 'PAID' || Number(debt.remainingAmount) <= 0) {
        throw new BadRequestException('This debt has already been fully settled');
      }

      const remainingDecimal = new Prisma.Decimal(debt.remainingAmount);
      const paymentDecimal = new Prisma.Decimal(paymentAmount.toFixed(2));
      const pending = await tx.settlement.aggregate({
        where: { debtId, status: 'PENDING', debt: { householdId } },
        _sum: { amount: true },
      });
      const available = remainingDecimal.minus(pending._sum.amount ?? 0).toDecimalPlaces(2);
      if (paymentDecimal.gt(available)) {
        throw new BadRequestException(
          `Payment claim (${paymentAmount.toFixed(2)}) exceeds the unclaimed balance (${available.toFixed(2)})`,
        );
      }

      const settlement = await tx.settlement.create({
        data: {
          amount: paymentDecimal,
          settlementDate: requestedDate,
          method: dto.method.trim().toUpperCase(),
          note: dto.note?.trim() || null,
          status: 'PENDING',
          debtId,
          userId,
        },
      });

      const debtLabel = debt.description || debt.expense?.title || 'Household debt';
      await tx.notification.create({
        data: {
          userId: debt.creditorId,
          workspaceId: householdId,
          title: `${debt.debtor.fullName} says they paid`,
          message: `${debt.debtor.fullName} submitted a ${paymentDecimal.toFixed(2)} payment for ${debtLabel}. Confirm or reject it in Debts & Balances.`,
          type: 'DEBT_PAYMENT_CONFIRMATION',
          isRead: false,
          dedupeKey: `living:debt-payment:${settlement.id}:submitted`,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'SETTLEMENT_SUBMITTED',
          entityType: 'SETTLEMENT',
          entityId: settlement.id,
          userId,
          workspaceId: householdId,
        },
      });

      return {
        settlement,
        debt: {
          id: debt.id,
          remainingAmount: debt.remainingAmount,
          status: debt.status,
        },
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async decideSettlement(
    householdId: string,
    debtId: string,
    settlementId: string,
    actorId: string,
    decision: 'CONFIRMED' | 'REJECTED',
    rejectionReason?: string,
  ) {
    await this.assertFinancialAccess(householdId, actorId);
    return this.prisma.$transaction(async (tx) => {
      const settlement = await tx.settlement.findFirst({
        where: { id: settlementId, debtId, debt: { householdId } },
        include: {
          user: { select: { id: true, fullName: true } },
          debt: {
            include: {
              debtor: { select: { id: true, fullName: true } },
              creditor: { select: { id: true, fullName: true } },
              expense: { select: { title: true } },
            },
          },
        },
      });
      if (!settlement) throw new NotFoundException('Payment confirmation not found');
      if (settlement.debt.creditorId !== actorId || settlement.userId === actorId) {
        throw new ForbiddenException('Only the creditor can respond to this payment');
      }
      if (settlement.status !== 'PENDING') throw new ConflictException('This payment has already been decided');

      const decidedAt = new Date();
      const updatedRequest = await tx.settlement.updateMany({
        where: { id: settlementId, debtId, status: 'PENDING' },
        data: {
          status: decision,
          decidedAt,
          decisionById: actorId,
          ...(decision === 'REJECTED' ? { rejectionReason: rejectionReason?.trim() || null } : {}),
        },
      });
      if (updatedRequest.count !== 1) throw new ConflictException('This payment has already been decided');

      let debtResult = {
        id: settlement.debt.id,
        remainingAmount: new Prisma.Decimal(settlement.debt.remainingAmount),
        status: settlement.debt.status,
      };
      if (decision === 'CONFIRMED') {
        const amount = new Prisma.Decimal(settlement.amount);
        const remaining = new Prisma.Decimal(settlement.debt.remainingAmount);
        if (remaining.isZero() || amount.gt(remaining)) {
          throw new ConflictException('The debt balance changed; refresh before confirming this payment');
        }
        const nextRemaining = remaining.minus(amount).toDecimalPlaces(2);
        const nextStatus = nextRemaining.isZero() ? 'PAID' : 'PARTIALLY_PAID';
        const balanceUpdate = await tx.debt.updateMany({
          where: {
            id: debtId,
            householdId,
            status: settlement.debt.status,
            remainingAmount: settlement.debt.remainingAmount,
          },
          data: { remainingAmount: nextRemaining, status: nextStatus },
        });
        if (balanceUpdate.count !== 1) throw new ConflictException('The debt balance changed; refresh before confirming this payment');
        debtResult = { id: debtId, remainingAmount: nextRemaining, status: nextStatus };

        if (nextRemaining.isZero() && settlement.debt.source === 'EXPENSE' && settlement.debt.expenseId) {
          await tx.expenseShare.updateMany({
            where: { expenseId: settlement.debt.expenseId, userId: settlement.debt.debtorId },
            data: { isPaid: true },
          });
        }
        await this.pointsService.awardProportionalPayment({
          householdId,
          userId: settlement.userId,
          actionType: 'DEBT_SETTLEMENT_PAID',
          entityType: 'DEBT',
          parentEntityId: debtId,
          paymentEntityId: settlement.id,
          paidAmount: Number(settlement.amount),
          totalAmount: Number(settlement.debt.amount),
          idempotencyKey: `DEBT_SETTLEMENT:${settlement.id}`,
        }, tx);
      }

      const decisionLabel = decision === 'CONFIRMED' ? 'confirmed' : 'rejected';
      const debtLabel = settlement.debt.description || settlement.debt.expense?.title || 'your debt';
      const amountLabel = new Prisma.Decimal(settlement.amount).toFixed(2);
      await tx.notification.create({
        data: {
          userId: settlement.userId,
          workspaceId: householdId,
          title: `Payment ${decisionLabel}`,
          message: `${settlement.debt.creditor.fullName} ${decisionLabel} your ${amountLabel} payment for ${debtLabel}.${decision === 'REJECTED' && rejectionReason?.trim() ? ` Reason: ${rejectionReason.trim()}` : ''}`,
          type: 'DEBT_PAYMENT_CONFIRMATION',
          isRead: false,
          dedupeKey: `living:debt-payment:${settlement.id}:${decision.toLowerCase()}`,
        },
      });
      await tx.auditLog.create({
        data: {
          action: decision === 'CONFIRMED' ? 'SETTLEMENT_CONFIRMED' : 'SETTLEMENT_REJECTED',
          entityType: 'SETTLEMENT',
          entityId: settlement.id,
          userId: actorId,
          workspaceId: householdId,
        },
      });
      return {
        settlement: {
          ...settlement,
          status: decision,
          decidedAt,
          decisionById: actorId,
          rejectionReason: decision === 'REJECTED' ? rejectionReason?.trim() || null : null,
        },
        debt: debtResult,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async createManualDebt(
    householdId: string,
    currentUserId: string,
    dto: CreateManualDebtDto,
  ) {
    const role = await this.assertFinancialAccess(householdId, currentUserId);
    if (dto.debtorId === dto.creditorId) {
      throw new BadRequestException('The debtor and creditor must be different household members');
    }
    if (!Number.isFinite(dto.amount) || dto.amount <= 0) {
      throw new BadRequestException('Debt amount must be greater than zero');
    }
    const description = dto.description?.trim();
    if (!description) {
      throw new BadRequestException('A description or reason is required');
    }

    const participantIds = [dto.debtorId, dto.creditorId];
    if (role === 'ROOMMATE' && !participantIds.includes(currentUserId)) {
      throw new ForbiddenException('Roommates can create debts only when they are the debtor or creditor');
    }

    return this.prisma.$transaction(async (tx) => {
      const participants = await tx.membership.findMany({
        where: {
          workspaceId: householdId,
          userId: { in: participantIds },
          status: 'ACTIVE',
          role: { name: { in: ['OWNER', 'ROOMMATE'] } },
        },
        select: { userId: true },
      });
      const activeIds = new Set(participants.map((participant) => participant.userId));
      const invalidParticipants = participantIds.filter((participantId) => !activeIds.has(participantId));
      if (invalidParticipants.length) {
        throw new BadRequestException(
          `Only active OWNER or ROOMMATE members of this household may participate: ${invalidParticipants.join(', ')}`,
        );
      }

      const amount = new Prisma.Decimal(dto.amount.toFixed(2));
      const debt = await tx.debt.create({
        data: {
          householdId,
          source: 'MANUAL',
          description,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          amount,
          remainingAmount: amount,
          status: 'PENDING',
          debtorId: dto.debtorId,
          creditorId: dto.creditorId,
          createdById: currentUserId,
        },
        include: {
          debtor: { select: { id: true, fullName: true, email: true, avatar: true } },
          creditor: { select: { id: true, fullName: true, email: true, avatar: true } },
          createdBy: { select: { id: true, fullName: true } },
          settlements: true,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'MANUAL_DEBT_CREATED',
          entityType: 'DEBT',
          entityId: debt.id,
          userId: currentUserId,
          workspaceId: householdId,
        },
      });
      return debt;
    });
  }

  /**
   * Return a personal summary for ROOMMATEs and household-wide member balances
   * for OWNERs. Role and membership are read from PostgreSQL so callers cannot
   * select a wider response by changing request parameters.
   */
  async getHouseholdBalanceSummary(householdId: string, currentUserId: string) {
    const household = await this.prisma.household.findUnique({
      where: { workspaceId: householdId },
      select: { workspaceId: true },
    });
    if (!household) {
      throw new NotFoundException(`Living household ${householdId} not found`);
    }

    const requesterMembership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: currentUserId, workspaceId: householdId } },
      include: { role: { select: { name: true } } },
    });
    if (!requesterMembership || requesterMembership.status !== 'ACTIVE') {
      throw new ForbiddenException('An active household membership is required to view balances');
    }

    const roleName = requesterMembership.role.name.toUpperCase();
    if (roleName !== 'OWNER' && roleName !== 'ROOMMATE') {
      throw new ForbiddenException('This household role cannot view financial balances');
    }

    const activeFinancialMembers = await this.prisma.membership.findMany({
      where: {
        workspaceId: householdId,
        status: 'ACTIVE',
        role: { name: { in: ['OWNER', 'ROOMMATE'] } },
      },
      include: {
        role: { select: { name: true } },
        user: { select: { id: true, fullName: true, avatar: true } },
      },
    });
    const eligibleMembers = activeFinancialMembers.filter((membership) =>
      membership.status === 'ACTIVE' &&
      ['OWNER', 'ROOMMATE'].includes(membership.role.name.toUpperCase()),
    );
    const eligibleById = new Map(eligibleMembers.map((member) => [member.userId, member]));
    if (!eligibleById.has(currentUserId)) {
      throw new ForbiddenException('Only active household owners and roommates can view financial balances');
    }

    const eligibleIds = [...eligibleById.keys()];
    const activeDebts = await this.prisma.debt.findMany({
      where: {
        householdId,
        status: { in: ['PENDING', 'PARTIALLY_PAID'] },
        ...(roleName === 'OWNER'
          ? {
              debtorId: { in: eligibleIds },
              creditorId: { in: eligibleIds },
            }
          : {
              OR: [
                { debtorId: currentUserId, creditorId: { in: eligibleIds } },
                { creditorId: currentUserId, debtorId: { in: eligibleIds } },
              ],
            }),
      },
      include: {
        debtor: { select: { id: true, fullName: true, avatar: true } },
        creditor: { select: { id: true, fullName: true, avatar: true } },
      },
    });

    const openDebts = activeDebts.filter((debt) =>
      debt.status !== 'PAID' &&
      Number(debt.remainingAmount) > 0 &&
      eligibleById.has(debt.debtorId) &&
      eligibleById.has(debt.creditorId) &&
      debt.debtorId !== debt.creditorId,
    );

    if (roleName === 'OWNER') {
      return this.buildHouseholdMemberBalances(eligibleMembers, openDebts);
    }

    return this.buildPersonalBalanceSummary(currentUserId, openDebts);
  }

  private buildHouseholdMemberBalances(members: any[], debts: any[]) {
    const totals = new Map(members.map((member) => [member.userId, {
      member,
      totalIOwe: new Prisma.Decimal(0),
      totalOwedToMe: new Prisma.Decimal(0),
      counterparties: new Map<string, {
        user: any;
        amountIOwe: Prisma.Decimal;
        amountOwedToMe: Prisma.Decimal;
      }>(),
    }]));

    const counterpartyFor = (balance: any, user: any) => {
      let entry = balance.counterparties.get(user.id);
      if (!entry) {
        entry = {
          user,
          amountIOwe: new Prisma.Decimal(0),
          amountOwedToMe: new Prisma.Decimal(0),
        };
        balance.counterparties.set(user.id, entry);
      }
      return entry;
    };

    for (const debt of debts) {
      const amount = new Prisma.Decimal(debt.remainingAmount);
      const debtorBalance = totals.get(debt.debtorId);
      const creditorBalance = totals.get(debt.creditorId);
      if (!debtorBalance || !creditorBalance) continue;

      debtorBalance.totalIOwe = debtorBalance.totalIOwe.plus(amount);
      creditorBalance.totalOwedToMe = creditorBalance.totalOwedToMe.plus(amount);
      counterpartyFor(debtorBalance, debt.creditor).amountIOwe =
        counterpartyFor(debtorBalance, debt.creditor).amountIOwe.plus(amount);
      counterpartyFor(creditorBalance, debt.debtor).amountOwedToMe =
        counterpartyFor(creditorBalance, debt.debtor).amountOwedToMe.plus(amount);
    }

    const asMoney = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toNumber();
    const totalOutstanding = debts.reduce(
      (total: Prisma.Decimal, debt: any) => total.plus(new Prisma.Decimal(debt.remainingAmount)),
      new Prisma.Decimal(0),
    );
    return {
      scope: 'HOUSEHOLD' as const,
      // Sum each open debt once; member balances contain both debtor and creditor sides.
      totalOutstanding: asMoney(totalOutstanding),
      balances: [...totals.values()].map(({ member, totalIOwe, totalOwedToMe, counterparties }) => ({
        userId: member.userId,
        userName: member.user.fullName,
        avatar: member.user.avatar,
        totalIOwe: asMoney(totalIOwe),
        totalOwedToMe: asMoney(totalOwedToMe),
        netBalance: asMoney(totalOwedToMe.minus(totalIOwe)),
        breakdown: [...counterparties.values()].map(({ user, amountIOwe, amountOwedToMe }) => ({
          userId: user.id,
          userName: user.fullName,
          avatar: user.avatar,
          amountIOwe: asMoney(amountIOwe),
          amountOwedToMe: asMoney(amountOwedToMe),
          net: asMoney(amountOwedToMe.minus(amountIOwe)),
        })),
      })),
    };
  }

  private buildPersonalBalanceSummary(currentUserId: string, debts: any[]) {
    let totalIOwe = new Prisma.Decimal(0);
    let totalOwedToMe = new Prisma.Decimal(0);
    const balanceWithUser = new Map<string, {
      user: any;
      amountOwedToMe: Prisma.Decimal;
      amountIOwe: Prisma.Decimal;
    }>();

    const balanceFor = (user: any) => {
      let entry = balanceWithUser.get(user.id);
      if (!entry) {
        entry = {
          user,
          amountOwedToMe: new Prisma.Decimal(0),
          amountIOwe: new Prisma.Decimal(0),
        };
        balanceWithUser.set(user.id, entry);
      }
      return entry;
    };

    for (const debt of debts) {
      const remaining = new Prisma.Decimal(debt.remainingAmount);
      if (debt.debtorId === currentUserId) {
        totalIOwe = totalIOwe.plus(remaining);
        balanceFor(debt.creditor).amountIOwe = balanceFor(debt.creditor).amountIOwe.plus(remaining);
      } else if (debt.creditorId === currentUserId) {
        totalOwedToMe = totalOwedToMe.plus(remaining);
        balanceFor(debt.debtor).amountOwedToMe = balanceFor(debt.debtor).amountOwedToMe.plus(remaining);
      }
    }

    const asMoney = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toNumber();
    return {
      scope: 'PERSONAL' as const,
      totalIOwe: asMoney(totalIOwe),
      totalOwedToMe: asMoney(totalOwedToMe),
      netBalance: asMoney(totalOwedToMe.minus(totalIOwe)),
      breakdown: [...balanceWithUser.values()].map((entry) => ({
        user: entry.user,
        amountOwedToMe: asMoney(entry.amountOwedToMe),
        amountIOwe: asMoney(entry.amountIOwe),
        net: asMoney(entry.amountOwedToMe.minus(entry.amountIOwe)),
      })),
    };
  }
}

