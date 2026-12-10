import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateBuildingExpenseDto, UpdateBuildingExpenseDto } from './dto/create-building-expense.dto.js';
import { Prisma } from '../../../../generated/prisma/client.js';

@Injectable()
export class BuildingExpensesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Record individual bills immediately; shared operating costs feed monthly dues generation.
   */
  async create(
    buildingId: string,
    userId: string,
    dto: CreateBuildingExpenseDto,
  ) {
    await this.assertExpenseManager(buildingId, userId);
    const category = dto.category.trim().toUpperCase();
    const isIndividualBill = ['RENT', 'WATER', 'ELECTRICITY'].includes(category);
    const isSharedOperatingExpense = ['MAINTENANCE', 'REPAIRS', 'CLEANING'].includes(category);
    const requestedIds = dto.apartmentIds;
    if (isIndividualBill && (!requestedIds || requestedIds.length !== 1)) {
      throw new BadRequestException('Rent, water, and electricity bills must be assigned to exactly one apartment');
    }
    if (isSharedOperatingExpense && requestedIds?.length) {
      throw new BadRequestException('Shared operating expenses are allocated monthly across occupied apartments');
    }
    if (!isSharedOperatingExpense && !isIndividualBill) {
      throw new BadRequestException('Unsupported building expense category');
    }
    const apartments = isSharedOperatingExpense ? [] : await this.prisma.apartment.findMany({
      where: { buildingId, id: { in: requestedIds } },
      orderBy: { number: 'asc' },
    });
    if (!isSharedOperatingExpense && apartments.length !== new Set(requestedIds ?? []).size) {
      throw new BadRequestException('One or more selected apartments do not belong to this building');
    }
    const totalAmount = Number(dto.amount);
    const sharesInCents = isIndividualBill
      ? [{ apartmentId: apartments[0].id, cents: Math.round(totalAmount * 100) }]
      : [];
    const expenseDate = new Date(dto.expenseDate);
    const dueDate = dto.dueDate
      ? new Date(dto.dueDate)
      : new Date(expenseDate.getTime() + 30 * 24 * 60 * 60 * 1000);

    return this.prisma.$transaction(async (tx) => {
      if (isSharedOperatingExpense) {
        await tx.$queryRaw`SELECT "workspaceId" FROM buildings WHERE "workspaceId" = ${buildingId}::uuid FOR UPDATE`;
        const billingMonth = expenseDate.toISOString().slice(0, 7);
        const finalized = await tx.buildingExpense.findFirst({ where: { buildingId, category: 'MONTHLY DUES', billingMonth } });
        if (finalized) throw new BadRequestException('This billing month already has finalized dues; use an auditable adjustment workflow.');
      }
      const expense = await tx.buildingExpense.create({
        data: {
          buildingId,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          amount: new Prisma.Decimal(totalAmount.toFixed(2)),
          category,
          expenseDate,
          status: 'ALLOCATED',
        },
      });

      for (const share of sharesInCents) {
        const shareAmount = (share.cents / 100).toFixed(2);
        await tx.contribution.create({
          data: {
            expenseId: expense.id,
            apartmentId: share.apartmentId,
            amount: new Prisma.Decimal(shareAmount),
            paidAmount: new Prisma.Decimal('0.00'),
            remainingAmount: new Prisma.Decimal(shareAmount),
            status: 'UNPAID',
            dueDate,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          action: 'BUILDING_EXPENSE_CREATED',
          entityType: 'BUILDING_EXPENSE',
          entityId: expense.id,
          userId,
          workspaceId: buildingId,
        },
      });

      return tx.buildingExpense.findUnique({
        where: { id: expense.id },
        include: {
          contributions: {
            include: {
              apartment: {
                select: {
                  id: true,
                  number: true,
                  floor: true,
                  area: true,
                },
              },
            },
          },
        },
      });
    });
  }

  /**
   * Find all building expenses with summary
   */
  async findAll(buildingId: string, userId: string) {
    await this.assertExpenseManager(buildingId, userId);
    const expenses = await this.prisma.buildingExpense.findMany({
      where: { buildingId },
      include: {
        contributions: {
          select: {
            id: true,
            amount: true,
            paidAmount: true,
            remainingAmount: true,
            status: true,
          },
        },
      },
      orderBy: { expenseDate: 'desc' },
    });

    return expenses.map((exp) => {
      const totalPaid = exp.contributions.reduce(
        (sum, c) => sum + Number(c.paidAmount),
        0,
      );
      const totalRemaining = exp.contributions.reduce(
        (sum, c) => sum + Number(c.remainingAmount),
        0,
      );

      return {
        id: exp.id,
        title: exp.title,
        description: exp.description,
        amount: exp.amount,
        category: exp.category,
        expenseDate: exp.expenseDate,
        status: exp.status,
        contributionsCount: exp.contributions.length,
        totalPaid: Number(totalPaid.toFixed(2)),
        totalRemaining: Number(totalRemaining.toFixed(2)),
      };
    });
  }

  /**
   * Get single expense with full contribution breakdown
   */
  async findOne(buildingId: string, expenseId: string, userId: string) {
    await this.assertExpenseManager(buildingId, userId);
    const expense = await this.prisma.buildingExpense.findFirst({
      where: { id: expenseId, buildingId },
      include: {
        contributions: {
          include: {
            apartment: {
              select: {
                id: true,
                number: true,
                floor: true,
                area: true,
              },
            },
            payments: {
              select: {
                id: true,
                amount: true,
                paymentDate: true,
                method: true,
              },
            },
          },
          orderBy: {
            apartment: { number: 'asc' },
          },
        },
      },
    });

    if (!expense) {
      throw new NotFoundException(`Building expense ${expenseId} not found`);
    }
    return expense;
  }

  /**
   * Update expense metadata
   */
  async update(
    buildingId: string,
    expenseId: string,
    userId: string,
    dto: UpdateBuildingExpenseDto,
  ) {
    await this.assertExpenseManager(buildingId, userId);
    const expense = await this.prisma.buildingExpense.findFirst({
      where: { id: expenseId, buildingId },
      include: { contributions: { include: { payments: { select: { id: true } } } } },
    });

    if (!expense) {
      throw new NotFoundException(`Building expense ${expenseId} not found`);
    }

    if (expense.billingMonth) {
      throw new BadRequestException('Finalized monthly dues are immutable; record an auditable adjustment to correct them.');
    }
    const requestedCategory = dto.category?.trim().toUpperCase();
    if (requestedCategory && requestedCategory !== expense.category.toUpperCase()) {
      throw new BadRequestException('A financial record category cannot change after apartment contributions have been created');
    }

    if (dto.amount !== undefined && expense.contributions.some((contribution) =>
      Number(contribution.paidAmount) > 0 || (contribution.payments?.length ?? 0) > 0)) {
      throw new BadRequestException('Cannot revise an allocated amount after payments have been recorded');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.amount !== undefined && ['MAINTENANCE', 'REPAIRS', 'CLEANING'].includes(expense.category?.trim().toUpperCase() ?? '')) {
        await tx.$queryRaw`SELECT "workspaceId" FROM buildings WHERE "workspaceId" = ${buildingId}::uuid FOR UPDATE`;
        const month = expense.expenseDate.toISOString().slice(0, 7);
        const finalized = await tx.buildingExpense.findFirst({ where: { buildingId, category: 'MONTHLY DUES', billingMonth: month } });
        if (finalized) throw new BadRequestException('This expense month has finalized dues; changing the source amount would rewrite history.');
      }
      const data = {
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.category ? { category: dto.category.trim().toUpperCase() } : {}),
        ...(dto.amount !== undefined ? { amount: new Prisma.Decimal(dto.amount.toFixed(2)) } : {}),
      };
      await tx.buildingExpense.update({ where: { id: expenseId }, data });
      if (dto.amount !== undefined && expense.contributions.length > 0) {
        const revisedCents = Math.round(dto.amount * 100);
        const priorTotal = expense.contributions.reduce((sum, contribution) => sum + Number(contribution.amount), 0);
        const weighted = expense.contributions.map((contribution) => {
          const exact = priorTotal > 0
            ? (Number(contribution.amount) / priorTotal) * revisedCents
            : revisedCents / expense.contributions.length;
          return { contribution, cents: Math.floor(exact), remainder: exact - Math.floor(exact) };
        });
        let remainder = revisedCents - weighted.reduce((sum, item) => sum + item.cents, 0);
        weighted.sort((left, right) => right.remainder - left.remainder);
        for (let index = 0; index < remainder; index += 1) weighted[index % weighted.length].cents += 1;
        for (const item of weighted) {
          const amount = new Prisma.Decimal((item.cents / 100).toFixed(2));
          await tx.contribution.update({
            where: { id: item.contribution.id },
            data: {
              amount,
              remainingAmount: amount,
              ...(dto.dueDate ? { dueDate: new Date(dto.dueDate) } : {}),
            },
          });
        }
      } else if (dto.dueDate) {
        await tx.contribution.updateMany({
          where: { expenseId },
          data: { dueDate: new Date(dto.dueDate) },
        });
      }
      await tx.auditLog.create({
        data: {
        action: 'BUILDING_EXPENSE_UPDATED',
        entityType: 'BUILDING_EXPENSE',
        entityId: expenseId,
        userId,
        workspaceId: buildingId,
        },
      });

      return tx.buildingExpense.findUnique({
        where: { id: expenseId },
        include: {
          contributions: {
            include: {
              apartment: { select: { id: true, number: true, floor: true, area: true } },
              payments: { select: { id: true, amount: true, paymentDate: true, method: true, proofUrl: true } },
            },
          },
        },
      });
    });

    return updated;
  }

  /**
   * Delete expense
   */
  async delete(buildingId: string, expenseId: string, userId: string) {
    await this.assertExpenseManager(buildingId, userId);
    const expense = await this.prisma.buildingExpense.findFirst({
      where: { id: expenseId, buildingId },
      include: {
        contributions: { include: { payments: { select: { id: true } } } },
      },
    });

    if (!expense) {
      throw new NotFoundException(`Building expense ${expenseId} not found`);
    }

    if (expense.billingMonth) {
      throw new BadRequestException('Finalized monthly dues are immutable; record an auditable adjustment to correct them.');
    }
    const hasPayments = expense.contributions.some(
      (c) => Number(c.paidAmount) > 0 || (c.payments?.length ?? 0) > 0,
    );

    if (hasPayments) {
      throw new BadRequestException(
        'Cannot delete building expense with recorded contribution payments',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      if (['MAINTENANCE', 'REPAIRS', 'CLEANING'].includes(expense.category?.trim().toUpperCase() ?? '')) {
        await tx.$queryRaw`SELECT "workspaceId" FROM buildings WHERE "workspaceId" = ${buildingId}::uuid FOR UPDATE`;
        const month = expense.expenseDate.toISOString().slice(0, 7);
        const finalized = await tx.buildingExpense.findFirst({ where: { buildingId, category: 'MONTHLY DUES', billingMonth: month } });
        if (finalized) throw new BadRequestException('This expense month has finalized dues; source expenses cannot be removed.');
      }
      await tx.buildingExpense.delete({ where: { id: expenseId } });
      await tx.auditLog.create({ data: { action: 'BUILDING_EXPENSE_DELETED', entityType: 'BUILDING_EXPENSE', entityId: expenseId, userId, workspaceId: buildingId } });
    });

    return { message: 'Building expense deleted successfully' };
  }

  private async assertExpenseManager(buildingId: string, userId?: string) {
    if (!userId) throw new ForbiddenException('Building manager membership is required');
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId: buildingId } },
      include: { role: { select: { name: true } } },
    });
    if (membership?.status !== 'ACTIVE' || !['OWNER', 'MANAGER'].includes(membership?.role?.name?.toUpperCase() ?? '')) {
      throw new ForbiddenException('Only building owners and managers can access expense management');
    }
  }
}

