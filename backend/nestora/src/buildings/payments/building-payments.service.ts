import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RecordPaymentDto } from './dto/record-payment.dto.js';
import { Prisma, ContributionStatus } from '../../../../generated/prisma/client.js';

@Injectable()
export class BuildingPaymentsService {
  private recorderColumnSupport: Promise<boolean> | null = null;

  constructor(private readonly prisma: PrismaService) { }

  /**
   * Record external payment against an apartment contribution
   * Enforces exact balance decrement, overpayment prevention, and atomic status transition
   */
  async recordPayment(
    buildingId: string,
    contributionId: string,
    userId: string,
    dto: RecordPaymentDto,
  ) {
    await this.assertPaymentManager(buildingId, userId);
    const payAmount = Number(dto.amount);
    if (payAmount <= 0) {
      throw new BadRequestException('Payment amount must be strictly greater than zero');
    }

    return this.prisma.$transaction(async (tx) => {
      const contribution = await tx.contribution.findFirst({
        where: { id: contributionId, apartment: { buildingId } },
        include: { apartment: true },
      });
      if (!contribution) {
        throw new NotFoundException(`Contribution ${contributionId} not found in this building`);
      }
      const remaining = Number(contribution.remainingAmount);
      if (payAmount > remaining + 0.0001) {
        throw new BadRequestException(
          `Payment amount (${payAmount.toFixed(2)}) exceeds outstanding remaining balance (${remaining.toFixed(2)})`,
        );
      }
      const payment = await tx.buildingPayment.create({
        data: {
          contributionId,
          recordedById: userId,
          amount: new Prisma.Decimal(payAmount.toFixed(2)),
          paymentDate: new Date(dto.paymentDate),
          method: dto.method.trim().toUpperCase(),
          proofUrl: dto.proofUrl?.trim() || null,
        },
      });

      const newPaid = Number(contribution.paidAmount) + payAmount;
      const newRemaining = Math.max(0, remaining - payAmount);
      const newStatus: ContributionStatus =
        newRemaining <= 0.0001 ? ContributionStatus.PAID : ContributionStatus.PARTIALLY_PAID;

      const updatedContribution = await tx.contribution.update({
        where: { id: contributionId },
        data: {
          paidAmount: new Prisma.Decimal(newPaid.toFixed(2)),
          remainingAmount: new Prisma.Decimal(newRemaining.toFixed(2)),
          status: newStatus,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'BUILDING_PAYMENT_RECORDED',
          entityType: 'BUILDING_PAYMENT',
          entityId: payment.id,
          userId,
          workspaceId: buildingId,
        },
      });

      return {
        payment,
        contribution: updatedContribution,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  /**
   * List payments made for a specific contribution or entire building
   */
  async findAll(buildingId: string, contributionId?: string, userId?: string) {
    const role = await this.assertFinancialMember(buildingId, userId);
    const hasRecorderColumn = await this.hasRecorderColumn();
    const whereClause: any = {
      contribution: {
        apartment: {
          buildingId,
          ...(role === 'RESIDENT'
            ? { residencies: { some: { userId, endDate: null } } }
            : {}),
        },
      },
    };

    if (contributionId) {
      whereClause.contributionId = contributionId;
    }

    return this.prisma.buildingPayment.findMany({
      where: whereClause,
      select: {
        id: true,
        amount: true,
        paymentDate: true,
        method: true,
        proofUrl: true,
        contributionId: true,
        contribution: {
          select: {
            id: true,
            amount: true,
            paidAmount: true,
            remainingAmount: true,
            status: true,
            apartment: {
              select: { id: true, number: true, floor: true },
            },
            expense: {
              select: { id: true, title: true, category: true },
            },
          },
        },
        ...(hasRecorderColumn
          ? { recordedBy: { select: { id: true, fullName: true, email: true } } }
          : {}),
      },
      orderBy: { paymentDate: 'desc' },
    });
  }

  /**
   * Get single payment detail
   */
  async findOne(buildingId: string, paymentId: string, userId?: string) {
    const role = await this.assertFinancialMember(buildingId, userId);
    const hasRecorderColumn = await this.hasRecorderColumn();
    const payment = await this.prisma.buildingPayment.findFirst({
      where: {
        id: paymentId,
        contribution: {
          apartment: {
            buildingId,
            ...(role === 'RESIDENT'
              ? { residencies: { some: { userId, endDate: null } } }
              : {}),
          },
        },
      },
      select: {
        id: true,
        amount: true,
        paymentDate: true,
        method: true,
        proofUrl: true,
        contributionId: true,
        contribution: {
          include: { apartment: true, expense: true },
        },
        ...(hasRecorderColumn
          ? { recordedBy: { select: { id: true, fullName: true, email: true } } }
          : {}),
      },
    });

    if (!payment) {
      throw new NotFoundException(`Payment ${paymentId} not found`);
    }

    return payment;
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

  private hasRecorderColumn(): Promise<boolean> {
    if (!this.recorderColumnSupport) {
      this.recorderColumnSupport = this.prisma.$queryRaw<Array<{ exists: boolean }>>`
        SELECT EXISTS (
          SELECT 1
          FROM information_schema.columns
          WHERE table_schema = current_schema()
            AND table_name = 'building_payments'
            AND column_name = 'recordedById'
        ) AS "exists"
      `.then((rows) => rows[0]?.exists === true);
    }
    return this.recorderColumnSupport;
  }

  private async assertPaymentManager(buildingId: string, userId: string) {
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId: buildingId } },
      include: { role: { select: { name: true } } },
    });
    if (membership?.status !== 'ACTIVE' || !['OWNER', 'MANAGER'].includes(membership?.role?.name?.toUpperCase() ?? '')) {
      throw new ForbiddenException('Only building owners and managers can record payments');
    }
  }
}

