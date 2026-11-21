import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RecordPaymentDto } from './dto/record-payment.dto.js';
import { Prisma, ContributionStatus } from '../../../../generated/prisma/client.js';

@Injectable()
export class BuildingPaymentsService {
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
    const contribution = await this.prisma.contribution.findFirst({
      where: {
        id: contributionId,
        apartment: { buildingId },
      },
      include: {
        apartment: true,
      },
    });

    if (!contribution) {
      throw new NotFoundException(`Contribution ${contributionId} not found in this building`);
    }

    const payAmount = Number(dto.amount);
    const remaining = Number(contribution.remainingAmount);

    if (payAmount <= 0) {
      throw new BadRequestException('Payment amount must be strictly greater than zero');
    }

    if (payAmount > remaining + 0.0001) {
      throw new BadRequestException(
        `Payment amount (${payAmount.toFixed(2)}) exceeds outstanding remaining balance (${remaining.toFixed(2)})`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.buildingPayment.create({
        data: {
          contributionId,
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
    });
  }

  /**
   * List payments made for a specific contribution or entire building
   */
  async findAll(buildingId: string, contributionId?: string) {
    const whereClause: any = {
      contribution: {
        apartment: { buildingId },
      },
    };

    if (contributionId) {
      whereClause.contributionId = contributionId;
    }

    return this.prisma.buildingPayment.findMany({
      where: whereClause,
      include: {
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
      },
      orderBy: { paymentDate: 'desc' },
    });
  }

  /**
   * Get single payment detail
   */
  async findOne(buildingId: string, paymentId: string) {
    const payment = await this.prisma.buildingPayment.findFirst({
      where: {
        id: paymentId,
        contribution: {
          apartment: { buildingId },
        },
      },
      include: {
        contribution: {
          include: {
            apartment: true,
            expense: true,
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException(`Payment ${paymentId} not found`);
    }

    return payment;
  }

  /**
   * Reverse a recorded payment safely, updating contribution balances
   */
  async reversePayment(buildingId: string, paymentId: string, userId: string) {
    const payment = await this.prisma.buildingPayment.findFirst({
      where: {
        id: paymentId,
        contribution: {
          apartment: { buildingId },
        },
      },
      include: {
        contribution: true,
      },
    });

    if (!payment) {
      throw new NotFoundException(`Payment ${paymentId} not found in this building`);
    }

    let contribution: any = payment.contribution;
    if (!contribution && payment.contributionId) {
      contribution = await this.prisma.contribution.findUnique({
        where: { id: payment.contributionId },
      });
    }

    if (!contribution) {
      throw new NotFoundException(`Associated contribution for payment ${paymentId} not found`);
    }

    const paymentAmount = Number(payment.amount);

    return this.prisma.$transaction(async (tx) => {
      await tx.buildingPayment.delete({
        where: { id: paymentId },
      });

      const newPaid = Math.max(0, Number(contribution.paidAmount) - paymentAmount);
      const newRemaining = Math.min(Number(contribution.amount), Number(contribution.remainingAmount) + paymentAmount);
      const newStatus: ContributionStatus =
        newPaid <= 0.0001
          ? ContributionStatus.UNPAID
          : newRemaining <= 0.0001
            ? ContributionStatus.PAID
            : ContributionStatus.PARTIALLY_PAID;

      const updatedContribution = await tx.contribution.update({
        where: { id: contribution.id },
        data: {
          paidAmount: new Prisma.Decimal(newPaid.toFixed(2)),
          remainingAmount: new Prisma.Decimal(newRemaining.toFixed(2)),
          status: newStatus,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'BUILDING_PAYMENT_REVERSED',
          entityType: 'BUILDING_PAYMENT',
          entityId: paymentId,
          userId,
          workspaceId: buildingId,
        },
      });

      return {
        message: 'Payment reversed successfully',
        contribution: updatedContribution,
      };
    });
  }
}

