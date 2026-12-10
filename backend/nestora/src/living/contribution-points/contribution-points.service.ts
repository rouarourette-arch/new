import { Injectable } from '@nestjs/common';
import {
  ContributionActionType,
  Prisma,
} from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  CONTRIBUTION_POINT_VALUES,
  ELIGIBLE_CONTRIBUTION_ROLES,
  calculateProportionalContributionPoints,
} from './contribution-points.config.js';

type PrismaLike = PrismaService | Prisma.TransactionClient;

export interface AwardContributionParams {
  householdId: string;
  userId: string;
  actionType: ContributionActionType;
  entityType: string;
  entityId: string;
  idempotencyKey: string;
  pointsOverride?: number;
  metadata?: Prisma.InputJsonValue;
}

export interface AwardProportionalPaymentParams {
  householdId: string;
  userId: string;
  actionType: 'BILL_PAYMENT_RECORDED' | 'DEBT_SETTLEMENT_PAID';
  entityType: 'BILL' | 'DEBT';
  parentEntityId: string;
  paymentEntityId: string;
  paidAmount: number;
  totalAmount: number;
  idempotencyKey: string;
}

export interface ContributionAwardResult {
  awarded: boolean;
  points: number;
  duplicate?: boolean;
  reason?: string;
}

function isMissingTableError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2021'
  );
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002'
  );
}

@Injectable()
export class ContributionPointsService {
  constructor(private readonly prisma: PrismaService) {}

  async awardContribution(
    params: AwardContributionParams,
    tx?: Prisma.TransactionClient,
  ): Promise<ContributionAwardResult> {
    const client: PrismaLike = tx ?? this.prisma;
    const delegate = (client as unknown as Record<string, unknown>).householdContributionPoint as
      | Prisma.HouseholdContributionPointDelegate
      | undefined;

    if (!delegate) {
      return { awarded: false, points: 0, reason: 'UNAVAILABLE' };
    }

    const eligible = await this.isEligibleMember(client, params.householdId, params.userId);
    if (!eligible) {
      return { awarded: false, points: 0, reason: 'INELIGIBLE_MEMBER' };
    }

    const points = params.pointsOverride ?? CONTRIBUTION_POINT_VALUES[params.actionType];
    if (!Number.isInteger(points) || points <= 0) {
      return { awarded: false, points: 0, reason: 'ZERO_POINTS' };
    }

    try {
      const existing = typeof delegate.findUnique === 'function'
        ? await delegate.findUnique({
            where: {
              householdId_idempotencyKey: {
                householdId: params.householdId,
                idempotencyKey: params.idempotencyKey,
              },
            },
            select: { id: true },
          })
        : null;

      if (existing) {
        return { awarded: false, points: 0, duplicate: true, reason: 'DUPLICATE' };
      }

      await delegate.create({
        data: {
          householdId: params.householdId,
          userId: params.userId,
          actionType: params.actionType,
          points,
          entityType: params.entityType,
          entityId: params.entityId,
          idempotencyKey: params.idempotencyKey,
          ...(params.metadata !== undefined ? { metadata: params.metadata } : {}),
        },
      });

      return { awarded: true, points };
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        return { awarded: false, points: 0, duplicate: true, reason: 'DUPLICATE' };
      }
      if (isMissingTableError(error)) {
        return { awarded: false, points: 0, reason: 'MIGRATION_PENDING' };
      }
      throw error;
    }
  }

  async awardProportionalPayment(
    params: AwardProportionalPaymentParams,
    tx?: Prisma.TransactionClient,
  ): Promise<ContributionAwardResult> {
    const client: PrismaLike = tx ?? this.prisma;
    const delegate = (client as unknown as Record<string, unknown>).householdContributionPoint as
      | Prisma.HouseholdContributionPointDelegate
      | undefined;

    if (!delegate) {
      return { awarded: false, points: 0, reason: 'UNAVAILABLE' };
    }

    const eligible = await this.isEligibleMember(client, params.householdId, params.userId);
    if (!eligible) {
      return { awarded: false, points: 0, reason: 'INELIGIBLE_MEMBER' };
    }

    let alreadyAwarded = 0;
    try {
      if (typeof delegate.aggregate === 'function') {
        const agg = await delegate.aggregate({
          where: {
            householdId: params.householdId,
            actionType: params.actionType,
            entityType: params.entityType,
            entityId: params.parentEntityId,
          },
          _sum: { points: true },
        });
        alreadyAwarded = agg._sum.points ?? 0;
      }
    } catch (error) {
      if (isMissingTableError(error)) {
        return { awarded: false, points: 0, reason: 'MIGRATION_PENDING' };
      }
      throw error;
    }

    const basePoints = CONTRIBUTION_POINT_VALUES[params.actionType];
    const points = calculateProportionalContributionPoints(
      basePoints,
      params.paidAmount,
      params.totalAmount,
      alreadyAwarded,
    );

    if (points <= 0) {
      return { awarded: false, points: 0, reason: 'CAP_REACHED_OR_ZERO' };
    }

    return this.awardContribution(
      {
        householdId: params.householdId,
        userId: params.userId,
        actionType: params.actionType,
        entityType: params.entityType,
        entityId: params.parentEntityId,
        idempotencyKey: params.idempotencyKey,
        pointsOverride: points,
        metadata: {
          paymentEntityId: params.paymentEntityId,
          paidAmount: Number(params.paidAmount.toFixed(2)),
          totalAmount: Number(params.totalAmount.toFixed(2)),
        },
      },
      tx,
    );
  }

  async getMemberTotals(householdId: string): Promise<Record<string, number>> {
    const delegate = (this.prisma as unknown as Record<string, unknown>).householdContributionPoint as
      | Prisma.HouseholdContributionPointDelegate
      | undefined;

    if (!delegate || typeof delegate.groupBy !== 'function') {
      return {};
    }

    try {
      const grouped = await delegate.groupBy({
        by: ['userId'],
        where: { householdId },
        _sum: { points: true },
      });

      const totals: Record<string, number> = {};
      for (const row of grouped) {
        totals[row.userId] = row._sum.points ?? 0;
      }
      return totals;
    } catch (error) {
      if (isMissingTableError(error)) {
        return {};
      }
      throw error;
    }
  }

  async getHistory(
    householdId: string,
    filters?: { userId?: string; limit?: number },
  ) {
    const delegate = (this.prisma as unknown as Record<string, unknown>).householdContributionPoint as
      | Prisma.HouseholdContributionPointDelegate
      | undefined;

    if (!delegate || typeof delegate.findMany !== 'function') {
      return [];
    }

    const take = Math.min(Math.max(filters?.limit ?? 50, 1), 200);

    try {
      return await delegate.findMany({
        where: {
          householdId,
          ...(filters?.userId ? { userId: filters.userId } : {}),
        },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              avatar: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take,
      });
    } catch (error) {
      if (isMissingTableError(error)) {
        return [];
      }
      throw error;
    }
  }

  private async isEligibleMember(
    client: PrismaLike,
    householdId: string,
    userId: string,
  ): Promise<boolean> {
    if (!userId) return false;
    const membershipDelegate = (client as unknown as Record<string, unknown>).membership as
      | Prisma.MembershipDelegate
      | undefined;
    if (!membershipDelegate || typeof membershipDelegate.findUnique !== 'function') {
      return false;
    }

    const membership = await membershipDelegate.findUnique({
      where: { userId_workspaceId: { userId, workspaceId: householdId } },
      include: {
        role: { select: { name: true } },
        user: { select: { isActive: true } },
      },
    });

    if (!membership || membership.status !== 'ACTIVE') {
      return false;
    }
    if (membership.user && membership.user.isActive === false) {
      return false;
    }

    const roleName = membership.role?.name?.toUpperCase() ?? '';
    return ELIGIBLE_CONTRIBUTION_ROLES.has(roleName);
  }
}
