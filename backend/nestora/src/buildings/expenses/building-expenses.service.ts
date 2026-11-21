import {
  BadRequestException,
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
   * Create building expense and automatically allocate contributions across all apartments
   */
  async create(
    buildingId: string,
    userId: string,
    dto: CreateBuildingExpenseDto,
  ) {
    const apartments = await this.prisma.apartment.findMany({
      where: { buildingId },
      orderBy: { area: 'desc' },
    });

    if (apartments.length === 0) {
      throw new BadRequestException(
        'Cannot create building expense: no apartments registered in this building workspace',
      );
    }

    const totalAmount = Number(dto.amount);
    const totalCents = Math.round(totalAmount * 100);
    const method = dto.allocationMethod || 'AREA_PRORATA';

    let sharesInCents: { apartmentId: string; cents: number }[] = [];

    if (method === 'AREA_PRORATA') {
      const totalArea = apartments.reduce(
        (sum, apt) => sum + Number(apt.area),
        0,
      );

      if (totalArea <= 0) {
        // Fallback to equal
        const baseShare = Math.floor(totalCents / apartments.length);
        const remainder = totalCents % apartments.length;
        sharesInCents = apartments.map((apt, index) => ({
          apartmentId: apt.id,
          cents: baseShare + (index < remainder ? 1 : 0),
        }));
      } else {
        let distributedCents = 0;
        const sharesWithFractions = apartments.map((apt) => {
          const ratio = Number(apt.area) / totalArea;
          const exactCents = ratio * totalCents;
          const floored = Math.floor(exactCents);
          distributedCents += floored;
          return {
            apartmentId: apt.id,
            cents: floored,
            fraction: exactCents - floored,
          };
        });

        let remainder = totalCents - distributedCents;
        // Sort by largest fractional remainder to distribute leftover cents
        sharesWithFractions.sort((a, b) => b.fraction - a.fraction);

        for (let i = 0; i < remainder; i++) {
          sharesWithFractions[i % sharesWithFractions.length].cents += 1;
        }

        sharesInCents = sharesWithFractions.map((s) => ({
          apartmentId: s.apartmentId,
          cents: s.cents,
        }));
      }
    } else {
      // EQUAL
      const baseShare = Math.floor(totalCents / apartments.length);
      const remainder = totalCents % apartments.length;
      sharesInCents = apartments.map((apt, index) => ({
        apartmentId: apt.id,
        cents: baseShare + (index < remainder ? 1 : 0),
      }));
    }

    const expenseDate = new Date(dto.expenseDate);
    const dueDate = dto.dueDate
      ? new Date(dto.dueDate)
      : new Date(expenseDate.getTime() + 30 * 24 * 60 * 60 * 1000);

    return this.prisma.$transaction(async (tx) => {
      const expense = await tx.buildingExpense.create({
        data: {
          buildingId,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          amount: new Prisma.Decimal(totalAmount.toFixed(2)),
          category: dto.category.trim(),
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
  async findAll(buildingId: string) {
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
  async findOne(buildingId: string, expenseId: string) {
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
    const expense = await this.prisma.buildingExpense.findFirst({
      where: { id: expenseId, buildingId },
    });

    if (!expense) {
      throw new NotFoundException(`Building expense ${expenseId} not found`);
    }

    const updated = await this.prisma.buildingExpense.update({
      where: { id: expenseId },
      data: {
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.category ? { category: dto.category.trim() } : {}),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'BUILDING_EXPENSE_UPDATED',
        entityType: 'BUILDING_EXPENSE',
        entityId: expenseId,
        userId,
        workspaceId: buildingId,
      },
    });

    return updated;
  }

  /**
   * Delete expense
   */
  async delete(buildingId: string, expenseId: string, userId: string) {
    const expense = await this.prisma.buildingExpense.findFirst({
      where: { id: expenseId, buildingId },
      include: {
        contributions: true,
      },
    });

    if (!expense) {
      throw new NotFoundException(`Building expense ${expenseId} not found`);
    }

    const hasPayments = expense.contributions.some(
      (c) => Number(c.paidAmount) > 0,
    );

    if (hasPayments) {
      throw new BadRequestException(
        'Cannot delete building expense with recorded contribution payments',
      );
    }

    await this.prisma.buildingExpense.delete({
      where: { id: expenseId },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'BUILDING_EXPENSE_DELETED',
        entityType: 'BUILDING_EXPENSE',
        entityId: expenseId,
        userId,
        workspaceId: buildingId,
      },
    });

    return { message: 'Building expense deleted successfully' };
  }
}

