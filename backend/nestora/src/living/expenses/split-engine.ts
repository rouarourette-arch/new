import { BadRequestException } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';

export enum SplitMethod {
  EQUAL = 'EQUAL',
  PERCENTAGE = 'PERCENTAGE',
  EXACT = 'EXACT',
}

export interface SplitParticipantInput {
  userId: string;
  percentage?: number;
  amount?: number;
}

export interface CalculatedShare {
  userId: string;
  shareAmount: Prisma.Decimal;
  sharePercentage: Prisma.Decimal;
}

export class SplitEngine {
  /**
   * Round a number to 2 decimal places
   */
  static round2(val: number): number {
    return Math.round(val * 100) / 100;
  }

  /**
   * Calculate shares according to chosen split method
   */
  static calculateShares(
    totalAmountNum: number,
    splitMethod: SplitMethod,
    participants: SplitParticipantInput[],
  ): CalculatedShare[] {
    if (totalAmountNum <= 0) {
      throw new BadRequestException('Expense amount must be greater than zero');
    }

    if (!participants || participants.length === 0) {
      throw new BadRequestException('At least one participant is required');
    }

    // Check for duplicate participant user IDs
    const userIds = participants.map((p) => p.userId);
    if (new Set(userIds).size !== userIds.length) {
      throw new BadRequestException('Duplicate participants are not allowed');
    }

    const n = participants.length;

    if (splitMethod === SplitMethod.EQUAL) {
      return this.calculateEqualSplit(totalAmountNum, participants);
    } else if (splitMethod === SplitMethod.PERCENTAGE) {
      return this.calculatePercentageSplit(totalAmountNum, participants);
    } else if (splitMethod === SplitMethod.EXACT) {
      return this.calculateExactSplit(totalAmountNum, participants);
    } else {
      throw new BadRequestException(`Unsupported split method: ${splitMethod}`);
    }
  }

  private static calculateEqualSplit(
    total: number,
    participants: SplitParticipantInput[],
  ): CalculatedShare[] {
    const n = participants.length;
    const baseCents = Math.floor((total * 100) / n);
    const remainderCents = Math.round(total * 100) - baseCents * n;

    const basePct = this.round2(100 / n);
    let pctSum = 0;

    return participants.map((p, idx) => {
      // First remainderCents participants get 1 extra cent
      const cents = baseCents + (idx < remainderCents ? 1 : 0);
      const amount = cents / 100;

      let pct = basePct;
      if (idx === n - 1) {
        pct = this.round2(100 - pctSum);
      } else {
        pctSum = this.round2(pctSum + pct);
      }

      return {
        userId: p.userId,
        shareAmount: new Prisma.Decimal(amount.toFixed(2)),
        sharePercentage: new Prisma.Decimal(pct.toFixed(2)),
      };
    });
  }

  private static calculatePercentageSplit(
    total: number,
    participants: SplitParticipantInput[],
  ): CalculatedShare[] {
    // Validate percentages sum to ~100
    const totalPct = participants.reduce((acc, p) => acc + (p.percentage ?? 0), 0);
    if (Math.abs(totalPct - 100) > 0.01) {
      throw new BadRequestException(
        `Participant percentages must sum to 100% (currently ${totalPct.toFixed(2)}%)`,
      );
    }

    let allocatedCents = 0;
    const totalCents = Math.round(total * 100);

    const preliminary = participants.map((p, idx) => {
      const pct = p.percentage ?? 0;
      let cents = Math.round((totalCents * pct) / 100);
      if (idx === participants.length - 1) {
        cents = totalCents - allocatedCents;
      } else {
        allocatedCents += cents;
      }
      return {
        userId: p.userId,
        cents,
        pct,
      };
    });

    return preliminary.map((p) => ({
      userId: p.userId,
      shareAmount: new Prisma.Decimal((p.cents / 100).toFixed(2)),
      sharePercentage: new Prisma.Decimal(p.pct.toFixed(2)),
    }));
  }

  private static calculateExactSplit(
    total: number,
    participants: SplitParticipantInput[],
  ): CalculatedShare[] {
    const totalCents = Math.round(total * 100);
    let sumCents = 0;

    participants.forEach((p) => {
      if (p.amount === undefined || p.amount < 0) {
        throw new BadRequestException(
          `Each participant must have a non-negative amount for EXACT split`,
        );
      }
      sumCents += Math.round(p.amount * 100);
    });

    if (sumCents !== totalCents) {
      throw new BadRequestException(
        `Participant share amounts sum (${(sumCents / 100).toFixed(2)}) must exactly equal total amount (${(totalCents / 100).toFixed(2)})`,
      );
    }

    return participants.map((p) => {
      const amount = p.amount!;
      const pct = total > 0 ? (amount / total) * 100 : 0;
      return {
        userId: p.userId,
        shareAmount: new Prisma.Decimal(amount.toFixed(2)),
        sharePercentage: new Prisma.Decimal(this.round2(pct).toFixed(2)),
      };
    });
  }
}

