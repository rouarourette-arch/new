import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ContributionStatus } from '../../../../generated/prisma/client.js';
import { Prisma } from '../../../../generated/prisma/client.js';
import { AdjustMonthlyDuesDto } from './dto/adjust-monthly-dues.dto.js';

@Injectable()
export class ContributionsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Finalize one month's shared building dues. Partial-month residency counts
   * when an apartment was occupied for at least one calendar day in that month.
   */
  async generateMonthlyDues(buildingId: string, userId: string, month: string) {
    const role = await this.assertFinancialMember(buildingId, userId);
    if (!['OWNER', 'MANAGER', 'WORKSPACE_OWNER', 'WORKSPACE_MANAGER'].includes(role ?? '')) throw new ForbiddenException('Only building owners and managers can generate monthly dues');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new BadRequestException('Billing month must use YYYY-MM');

    const monthStart = new Date(`${month}-01T00:00:00.000Z`);
    const nextMonth = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 1));
    const monthEnd = new Date(nextMonth.getTime() - 24 * 60 * 60 * 1000);

    const finalize = () => this.prisma.$transaction(async (tx) => {
      // Serialize finalization per building and use a unique (building, month) key
      // as a second line of defense against concurrent requests.
      await tx.$queryRaw`SELECT "workspaceId" FROM buildings WHERE "workspaceId" = ${buildingId}::uuid FOR UPDATE`;
      const [expenses, residencyRows] = await Promise.all([
        tx.buildingExpense.findMany({
          where: {
            buildingId,
            OR: [
              { expenseDate: { gte: monthStart, lt: nextMonth } },
              { category: { equals: 'MONTHLY DUES', mode: 'insensitive' }, billingMonth: month },
            ],
          },
          include: { contributions: { select: { id: true, apartmentId: true } } },
        }),
        tx.residency.findMany({
          where: {
            startDate: { lt: nextMonth },
            OR: [{ endDate: null }, { endDate: { gte: monthStart } }],
            apartment: { buildingId },
          },
          select: { apartmentId: true, apartment: { select: { number: true } } },
        }),
      ]);
      const eligibleExpenses = expenses.filter((expense) => ['MAINTENANCE', 'REPAIRS', 'CLEANING'].includes(expense.category.trim().toUpperCase()));
      const existingDues = expenses
        .filter((expense) => expense.category.trim().toUpperCase() === 'MONTHLY DUES'
          && (expense.billingMonth === month || expense.billingMonth == null))
        .sort((left, right) => Number(right.billingMonth === month) - Number(left.billingMonth === month)
          || left.expenseDate.getTime() - right.expenseDate.getTime()
          || left.id.localeCompare(right.id));
      if (!existingDues.length && eligibleExpenses.some((expense) => (expense.contributions?.length ?? 0) > 0)) {
        return { month, generated: false, reason: 'legacy-expense-allocations' as const, eligibleExpenseCount: eligibleExpenses.length };
      }
      const occupied = [...new Map(residencyRows.map((row) => [row.apartmentId, { id: row.apartmentId, number: row.apartment.number }])).values()]
        .sort((left, right) => left.number.localeCompare(right.number));
      const primaryExistingDues = existingDues.filter((expense) => !(expense.title ?? '').toLowerCase().includes('additional occupied apartments'));
      const totalCents = eligibleExpenses.length
        ? eligibleExpenses.reduce((sum, expense) => sum + Math.round(Number(expense.amount) * 100), 0)
        : (primaryExistingDues.length ? primaryExistingDues : existingDues)
          .reduce((sum, expense) => sum + Math.round(Number(expense.amount) * 100), 0);
      if (!eligibleExpenses.length || totalCents <= 0) {
        if (!existingDues.length || totalCents <= 0) {
          return { month, generated: false, reason: !occupied.length ? 'no-occupied-apartments' as const : 'no-eligible-expenses' as const, apartmentCount: occupied.length, eligibleExpenseCount: eligibleExpenses.length };
        }
      }
      if (!occupied.length) return { month, generated: false, reason: 'no-occupied-apartments' as const, apartmentCount: 0, eligibleExpenseCount: eligibleExpenses.length };

      const priorApartmentIds = new Set(existingDues.flatMap((expense) => expense.contributions.map((contribution) => contribution.apartmentId)));
      const missingApartments = occupied.filter((apartment) => !priorApartmentIds.has(apartment.id));
      if (existingDues.length && !missingApartments.length) {
        return {
          month,
          generated: false,
          expense: existingDues[0],
          apartmentCount: occupied.length,
          totalEligibleApartmentCount: occupied.length,
          previouslyProcessedApartmentCount: occupied.length,
          newlyProcessedApartmentCount: 0,
          reason: 'already-generated' as const,
        };
      }

      const baseCents = Math.floor(totalCents / occupied.length);
      const remainder = totalCents % occupied.length;
      const contributionsFor = (apartmentsToBill: typeof occupied) => apartmentsToBill.map((apartment) => {
        const apartmentIndex = occupied.findIndex((item) => item.id === apartment.id);
        const cents = baseCents + (apartmentIndex < remainder ? 1 : 0);
        const amount = new Prisma.Decimal((cents / 100).toFixed(2));
        return { apartmentId: apartment.id, amount, paidAmount: new Prisma.Decimal('0.00'), remainingAmount: amount, status: 'UNPAID' as const, dueDate: monthEnd };
      });
      if (existingDues.length) {
        const newContributions = contributionsFor(missingApartments);
        const existingMonthlyBatch = existingDues.find((expense) => expense.billingMonth === month);
        if (!existingMonthlyBatch) {
          // Legacy finalized dues have no billingMonth. Keep that historical
          // batch and its balances intact; record the late-assigned apartments
          // in a month-keyed supplemental batch with a matching amount.
          const additionalAmount = newContributions.reduce((sum, row) => sum.add(row.amount), new Prisma.Decimal(0));
          const expense = await tx.buildingExpense.create({
            data: {
              buildingId,
              billingMonth: month,
              title: `Monthly shared building dues · ${month} · additional occupied apartments`,
              description: `Equal monthly allocation for ${missingApartments.length} apartments not present in the previously finalized legacy batch. Existing dues and payments were preserved.`,
              amount: additionalAmount,
              category: 'MONTHLY DUES',
              expenseDate: monthStart,
              status: 'ALLOCATED',
              contributions: { create: newContributions },
            },
            include: { contributions: { orderBy: { apartment: { number: 'asc' } } } },
          });
          await tx.auditLog.create({ data: { action: 'MONTHLY_DUES_APARTMENTS_ADDED', entityType: 'BUILDING_EXPENSE', entityId: expense.id, userId, workspaceId: buildingId } });
          return {
            month,
            generated: true,
            extended: true,
            expense,
            apartmentCount: missingApartments.length,
            totalEligibleApartmentCount: occupied.length,
            previouslyProcessedApartmentCount: priorApartmentIds.size,
            newlyProcessedApartmentCount: missingApartments.length,
            eligibleExpenseCount: eligibleExpenses.length,
          };
        }

        const targetExpense = existingMonthlyBatch;
        await tx.contribution.createMany({ data: newContributions.map((row) => ({ ...row, expenseId: targetExpense.id })) });
        await tx.auditLog.create({ data: { action: 'MONTHLY_DUES_APARTMENTS_ADDED', entityType: 'BUILDING_EXPENSE', entityId: targetExpense.id, userId, workspaceId: buildingId } });
        const expense = await tx.buildingExpense.findUnique({
          where: { id: targetExpense.id },
          include: { contributions: { orderBy: { apartment: { number: 'asc' } } } },
        });
        return {
          month,
          generated: true,
          extended: true,
          expense,
          apartmentCount: missingApartments.length,
          totalEligibleApartmentCount: occupied.length,
          previouslyProcessedApartmentCount: priorApartmentIds.size,
          newlyProcessedApartmentCount: missingApartments.length,
          eligibleExpenseCount: eligibleExpenses.length,
        };
      }

      const expense = await tx.buildingExpense.create({
        data: {
          buildingId,
          billingMonth: month,
          title: `Monthly shared building dues · ${month}`,
          description: `Equal allocation of ${eligibleExpenses.length} shared operating expense(s); partial-month occupancy counts when present for at least one calendar day.`,
          amount: new Prisma.Decimal((totalCents / 100).toFixed(2)),
          category: 'MONTHLY DUES',
          expenseDate: monthStart,
          status: 'ALLOCATED',
          contributions: {
            create: contributionsFor(occupied),
          },
        },
        include: { contributions: { orderBy: { apartment: { number: 'asc' } } } },
      });
      await tx.auditLog.create({ data: { action: 'MONTHLY_DUES_GENERATED', entityType: 'BUILDING_EXPENSE', entityId: expense.id, userId, workspaceId: buildingId } });
      return {
        month,
        generated: true,
        expense,
        apartmentCount: occupied.length,
        totalEligibleApartmentCount: occupied.length,
        previouslyProcessedApartmentCount: 0,
        newlyProcessedApartmentCount: occupied.length,
        eligibleExpenseCount: eligibleExpenses.length,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    try {
      return await finalize();
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'P2002' || code === 'P2034') {
        const existing = await this.prisma.buildingExpense.findFirst({
          where: {
            buildingId,
            category: { equals: 'MONTHLY DUES', mode: 'insensitive' },
            OR: [
              { billingMonth: month },
              { billingMonth: null, expenseDate: { gte: monthStart, lt: nextMonth } },
            ],
          },
          include: { contributions: { orderBy: { apartment: { number: 'asc' } } } },
        });
        if (existing) return { month, generated: false, expense: existing, apartmentCount: existing.contributions.length, reason: 'already-generated' as const };
      }
      throw error;
    }
  }

  async adjustMonthlyDues(buildingId: string, contributionId: string, userId: string, dto: AdjustMonthlyDuesDto) {
    const role = await this.assertFinancialMember(buildingId, userId);
    if (!['OWNER', 'MANAGER', 'WORKSPACE_OWNER', 'WORKSPACE_MANAGER'].includes(role ?? '')) {
      throw new ForbiddenException('Only building owners and managers can adjust monthly dues');
    }
    if (!dto.reason.trim()) throw new BadRequestException('An adjustment reason is required');
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "workspaceId" FROM buildings WHERE "workspaceId" = ${buildingId}::uuid FOR UPDATE`;
      const contribution = await tx.contribution.findFirst({
        where: { id: contributionId, apartment: { buildingId }, expense: { category: { in: ['MONTHLY DUES', 'Monthly Dues'] }, billingMonth: { not: null } } },
      });
      if (!contribution) throw new NotFoundException('Finalized monthly dues contribution not found');
      const newAmount = Number(contribution.amount) + dto.amount;
      const newRemaining = Number(contribution.remainingAmount) + dto.amount;
      if (newAmount < 0 || newRemaining < 0) throw new BadRequestException('Adjustment cannot reduce the obligation below zero or below the amount already paid');

      const adjustment = await tx.contributionAdjustment.create({ data: {
        contributionId,
        amount: new Prisma.Decimal(dto.amount.toFixed(2)),
        reason: dto.reason.trim(),
        createdById: userId,
      } });
      const updated = await tx.contribution.update({ where: { id: contributionId }, data: {
        amount: new Prisma.Decimal(newAmount.toFixed(2)),
        remainingAmount: new Prisma.Decimal(newRemaining.toFixed(2)),
        status: newRemaining === 0 ? ContributionStatus.PAID : Number(contribution.paidAmount) > 0 ? ContributionStatus.PARTIALLY_PAID : ContributionStatus.UNPAID,
      } });
      await tx.auditLog.create({ data: { action: 'MONTHLY_DUES_ADJUSTED', entityType: 'CONTRIBUTION_ADJUSTMENT', entityId: adjustment.id, userId, workspaceId: buildingId } });
      return { adjustment, contribution: updated };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  /** Generate rent bills only for apartments with an explicitly configured rent and occupancy in that month. */
  async generateMonthlyRent(buildingId: string, userId: string, month: string) {
    const role = await this.assertFinancialMember(buildingId, userId);
    if (!['OWNER', 'MANAGER', 'WORKSPACE_OWNER', 'WORKSPACE_MANAGER'].includes(role ?? '')) throw new ForbiddenException('Only building owners and managers can generate rent bills');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new BadRequestException('Billing month must use YYYY-MM');
    const start = new Date(`${month}-01T00:00:00.000Z`);
    const nextMonth = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
    const dueDate = new Date(nextMonth.getTime() - 24 * 60 * 60 * 1000);
    const execute = () => this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "workspaceId" FROM buildings WHERE "workspaceId" = ${buildingId}::uuid FOR UPDATE`;
      const existing = await tx.buildingExpense.findFirst({ where: { buildingId, category: 'RENT', billingMonth: month }, include: { contributions: true } });
      if (existing) return { generated: false, reason: 'already-generated' as const, expense: existing };
      const existingRentRows = await tx.buildingExpense.findMany({
        where: { buildingId, category: { in: ['RENT', 'Rent'] }, expenseDate: { gte: start, lt: nextMonth } },
        include: { contributions: { select: { apartmentId: true } } },
      });
      const alreadyBilledApartmentIds = new Set(existingRentRows.flatMap((expense) => expense.contributions.map((contribution) => contribution.apartmentId)));
      const occupied = await tx.apartment.findMany({
        where: { buildingId, monthlyRent: { not: null }, residencies: { some: { startDate: { lt: nextMonth }, OR: [{ endDate: null }, { endDate: { gte: start } }] } } },
        select: { id: true, number: true, monthlyRent: true }, orderBy: { number: 'asc' },
      });
      const apartments = occupied.filter((apt) => apt.monthlyRent != null && Number(apt.monthlyRent) >= 0 && !alreadyBilledApartmentIds.has(apt.id));
      if (!apartments.length) return { generated: false, reason: 'no-rented-occupied-apartments' as const };
      const total = apartments.reduce((sum, apt) => sum + Number(apt.monthlyRent), 0);
      const expense = await tx.buildingExpense.create({ data: {
        buildingId, category: 'RENT', billingMonth: month, title: `Monthly apartment rent · ${month}`,
        description: 'Rent bills generated only for occupied apartments with an explicitly configured monthly rent.',
        amount: new Prisma.Decimal(total.toFixed(2)), expenseDate: start, status: 'ALLOCATED',
        contributions: { create: apartments.map((apt) => {
          const amount = new Prisma.Decimal(Number(apt.monthlyRent).toFixed(2));
          return { apartmentId: apt.id, amount, paidAmount: new Prisma.Decimal('0.00'), remainingAmount: amount, status: 'UNPAID', dueDate };
        }) },
      }, include: { contributions: { orderBy: { apartment: { number: 'asc' } } } } });
      await tx.auditLog.create({ data: { action: 'MONTHLY_RENT_GENERATED', entityType: 'BUILDING_EXPENSE', entityId: expense.id, userId, workspaceId: buildingId } });
      return { generated: true, expense, apartmentCount: apartments.length };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    try { return await execute(); } catch (error) {
      if (['P2002', 'P2034'].includes((error as { code?: string }).code ?? '')) {
        const existing = await this.prisma.buildingExpense.findFirst({ where: { buildingId, category: 'RENT', billingMonth: month }, include: { contributions: true } });
        if (existing) return { generated: false, reason: 'already-generated' as const, expense: existing };
      }
      throw error;
    }
  }

  /**
   * List all building contributions with optional status and apartment filters
   */
  async findAll(
    buildingId: string,
    filters?: { status?: ContributionStatus; apartmentId?: string },
    userId?: string,
  ) {
    const role = await this.assertFinancialMember(buildingId, userId);
    const whereClause: any = {
      apartment: { buildingId },
    };

    if (role === 'RESIDENT') {
      whereClause.apartment.residencies = { some: { userId, endDate: null } };
      whereClause.expense = { category: { in: ['MONTHLY DUES', 'Monthly Dues', 'RENT', 'Rent'] } };
    }

    if (filters?.status) {
      whereClause.status = filters.status;
    }

    if (filters?.apartmentId) {
      whereClause.apartmentId = filters.apartmentId;
    }

    const contributions = await this.prisma.contribution.findMany({
      where: whereClause,
      include: {
        apartment: {
          include: {
            ownerships: {
              where: { endDate: null },
              include: { user: { select: { id: true, fullName: true } } },
            },
          },
        },
        expense: {
          select: {
            id: true,
            title: true,
            category: true,
            expenseDate: true,
          },
        },
        payments: {
          select: {
            id: true,
            amount: true,
            paymentDate: true,
            method: true,
            proofUrl: true,
          },
        },
      },
      orderBy: [{ dueDate: 'asc' }, { apartment: { number: 'asc' } }],
    });
    const today = new Date().toISOString().slice(0, 10);
    return contributions.map((contribution) => ({
      ...contribution,
      status: contribution.remainingAmount.toNumber() === 0
        ? ContributionStatus.PAID
        : contribution.dueDate.toISOString().slice(0, 10) < today
          ? 'OVERDUE'
          : contribution.status,
    }));
  }

  /**
   * Property owner / resident unit contribution inquiry (B-US06)
   * Retrieves contributions for apartments the current user owns or inhabits
   */
  async findMyContributions(buildingId: string, userId: string) {
    const role = await this.assertFinancialMember(buildingId, userId);
    // 1. Find all apartment IDs owned or occupied by user
    const [ownerships, residencies] = await Promise.all([
      role === 'RESIDENT' ? Promise.resolve([]) : this.prisma.apartmentOwnership.findMany({
        where: {
          userId,
          endDate: null,
          apartment: { buildingId },
        },
        select: { apartmentId: true },
      }),
      this.prisma.residency.findMany({
        where: {
          userId,
          endDate: null,
          apartment: { buildingId },
        },
        select: { apartmentId: true },
      }),
    ]);

    const apartmentIds = Array.from(
      new Set([
        ...ownerships.map((o) => o.apartmentId),
        ...residencies.map((r) => r.apartmentId),
      ]),
    );

    if (apartmentIds.length === 0) {
      return [];
    }

    return this.prisma.contribution.findMany({
      where: {
        apartmentId: { in: apartmentIds },
      },
      include: {
        apartment: {
          select: {
            id: true,
            number: true,
            floor: true,
            area: true,
          },
        },
        expense: {
          select: {
            id: true,
            title: true,
            category: true,
            expenseDate: true,
          },
        },
        payments: {
          select: {
            id: true,
            amount: true,
            paymentDate: true,
            method: true,
            proofUrl: true,
          },
          orderBy: { paymentDate: 'desc' },
        },
      },
      orderBy: { dueDate: 'asc' },
    });
  }

  /**
   * Get single contribution detail
   */
  async findOne(buildingId: string, contributionId: string, userId?: string) {
    const role = await this.assertFinancialMember(buildingId, userId);
    const contribution = await this.prisma.contribution.findFirst({
      where: {
        id: contributionId,
        apartment: { buildingId },
        ...(role === 'RESIDENT'
          ? { apartment: { buildingId, residencies: { some: { userId, endDate: null } } } }
          : {}),
      },
      include: {
        apartment: {
          include: {
            ownerships: {
              where: { endDate: null },
              include: {
                user: { select: { id: true, fullName: true, email: true } },
              },
            },
            residencies: {
              where: { endDate: null },
              include: {
                user: { select: { id: true, fullName: true, email: true } },
              },
            },
          },
        },
        expense: true,
        payments: {
          orderBy: { paymentDate: 'desc' },
        },
      },
    });

    if (!contribution) {
      throw new NotFoundException(`Contribution ${contributionId} not found`);
    }

    return contribution;
  }

  private async assertFinancialMember(buildingId: string, userId?: string) {
    if (!userId) throw new ForbiddenException('Building membership is required');
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId: buildingId } },
      include: { role: { select: { name: true } } },
    });
    const role = membership?.role?.name?.toUpperCase();
    if (membership?.status !== 'ACTIVE' || !['OWNER', 'MANAGER', 'RESIDENT'].includes(role ?? '')) {
      throw new ForbiddenException('Financial data is unavailable to this workspace role');
    }
    return role;
  }
}

