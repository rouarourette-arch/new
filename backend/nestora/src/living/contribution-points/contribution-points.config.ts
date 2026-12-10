import { ContributionActionType } from '../../../../generated/prisma/client.js';

/**
 * Centralized household contribution point values per action type.
 * For payment-based actions (BILL_PAYMENT_RECORDED, DEBT_SETTLEMENT_PAID),
 * the configured value represents the maximum points for a 100% payment;
 * partial payments award a proportional share of this value.
 */
export const CONTRIBUTION_POINT_VALUES: Record<ContributionActionType, number> = {
  TASK_COMPLETED: 10,
  CHORE_COMPLETED: 15,
  SHOPPING_ITEM_PURCHASED: 8,
  BILL_PAYMENT_RECORDED: 20,
  DEBT_SETTLEMENT_PAID: 20,
  FACILITY_INSPECTION_RECORDED: 10,
  ONBOARDING_ITEM_COMPLETED: 5,
  RULE_ACKNOWLEDGED: 5,
  MAINTENANCE_CONFIRMED: 10,
};

export const ELIGIBLE_CONTRIBUTION_ROLES = new Set(['OWNER', 'ROOMMATE']);

/**
 * Computes proportional points for a partial or full payment without
 * rewarding any unpaid balance and capping cumulative awards per target record.
 */
export function calculateProportionalContributionPoints(
  basePoints: number,
  paidAmount: number,
  totalAmount: number,
  alreadyAwardedPoints = 0,
): number {
  if (
    !Number.isFinite(basePoints) ||
    basePoints <= 0 ||
    !Number.isFinite(paidAmount) ||
    paidAmount <= 0 ||
    !Number.isFinite(totalAmount) ||
    totalAmount <= 0
  ) {
    return 0;
  }

  const remainingCap = Math.max(0, basePoints - Math.max(0, alreadyAwardedPoints));
  if (remainingCap === 0) {
    return 0;
  }

  const ratio = Math.min(1, paidAmount / totalAmount);
  const proportional = Math.round(basePoints * ratio);
  const awarded = proportional === 0 ? 1 : proportional;
  return Math.min(remainingCap, awarded);
}
