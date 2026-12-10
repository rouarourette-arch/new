import type {
  BuildingExpense,
  BuildingMaintenanceTicket,
  BuildingPayment,
  CommonContribution,
  Unit,
  Workspace,
  WorkspaceMember,
} from '../../types';
import type { BarDataPoint } from '../../components/charts/BarChart';
import type { DonutDataPoint } from '../../components/charts/DonutChart';

export type BuildingDashboardRole = 'OWNER' | 'MANAGER' | 'RESIDENT' | 'PROVIDER' | 'MEMBER';

export function resolveBuildingDashboardRole(workspace: Workspace | null | undefined): BuildingDashboardRole {
  const role = workspace?.role?.toUpperCase() ?? '';
  if (role === 'OWNER' || role === 'WORKSPACE_OWNER') return 'OWNER';
  if (role === 'MANAGER' || role === 'WORKSPACE_MANAGER') return 'MANAGER';
  if (role === 'RESIDENT') return 'RESIDENT';
  if (role === 'PROVIDER') return 'PROVIDER';
  return 'MEMBER';
}

export function getResidentUnitNumbers(
  units: Unit[],
  currentUserId: string,
  members: WorkspaceMember[],
): Set<string> {
  const matched = new Set<string>();
  for (const unit of units) {
    if (unit.residentUserId === currentUserId || unit.ownerUserId === currentUserId) {
      matched.add(unit.unitNumber);
    }
  }
  if (matched.size === 0) {
    const myMember = members.find((m) => m.userId === currentUserId);
    if (myMember?.unitOrRoom) {
      matched.add(myMember.unitOrRoom);
    }
  }
  return matched;
}

export function getResidentContributions(
  contributions: CommonContribution[],
  residentUnitNumbers: Set<string>,
): CommonContribution[] {
  if (residentUnitNumbers.size === 0) return [];
  return contributions.filter((c) => c.unitNumber != null && residentUnitNumbers.has(c.unitNumber));
}

export function buildMonthlyFinanceSeries(
  expenses: BuildingExpense[],
  payments: BuildingPayment[],
): BarDataPoint[] {
  const monthBuckets = new Map<string, { label: string; expenses: number; payments: number }>();

  const ensureBucket = (isoDate: string | undefined) => {
    if (!isoDate || isoDate.length < 7) return null;
    const key = isoDate.slice(0, 7);
    let bucket = monthBuckets.get(key);
    if (!bucket) {
      const [year, month] = key.split('-').map(Number);
      const label = Number.isFinite(year) && Number.isFinite(month)
        ? new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' })
        : key;
      bucket = { label, expenses: 0, payments: 0 };
      monthBuckets.set(key, bucket);
    }
    return bucket;
  };

  for (const expense of expenses) {
    if (!['MAINTENANCE', 'REPAIRS', 'CLEANING'].includes(expense.category?.trim().toUpperCase() ?? '')) continue;
    const bucket = ensureBucket(expense.expenseDate);
    if (bucket && Number.isFinite(expense.amount)) {
      bucket.expenses += expense.amount;
    }
  }

  for (const payment of payments) {
    const bucket = ensureBucket(payment.paymentDate);
    if (bucket && Number.isFinite(payment.amount)) {
      bucket.payments += payment.amount;
    }
  }

  return Array.from(monthBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([, bucket]) => ({
      label: bucket.label,
      value: Math.round(bucket.expenses * 100) / 100,
      secondaryValue: Math.round(bucket.payments * 100) / 100,
    }));
}

const ALLOCATION_COLORS = ['#234B3A', '#D9A66F', '#4E7A65', '#8FAF9A', '#A87C4F', '#6B8F7B'];

export function buildExpenseAllocationSeries(
  expenses: BuildingExpense[],
  reportCategoryBreakdown?: Array<{ category?: string; total?: number; totalAmount?: number }>,
): DonutDataPoint[] {
  if (Array.isArray(reportCategoryBreakdown) && reportCategoryBreakdown.length > 0) {
    const mapped = reportCategoryBreakdown
      .map((item, index) => ({
        label: (item.category || 'General').replace(/_/g, ' '),
        value: Number(item.total ?? item.totalAmount ?? 0),
        color: ALLOCATION_COLORS[index % ALLOCATION_COLORS.length],
      }))
      .filter((item) => Number.isFinite(item.value) && item.value > 0);
    if (mapped.length > 0) return mapped;
  }

  const byCategory = new Map<string, number>();
  for (const expense of expenses) {
    if (!['MAINTENANCE', 'REPAIRS', 'CLEANING'].includes(expense.category?.trim().toUpperCase() ?? '')) continue;
    const key = (expense.category || 'General').replace(/_/g, ' ');
    byCategory.set(key, (byCategory.get(key) ?? 0) + (Number.isFinite(expense.amount) ? expense.amount : 0));
  }

  return Array.from(byCategory.entries())
    .filter(([, value]) => value > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([label, value], index) => ({
      label,
      value: Math.round(value * 100) / 100,
      color: ALLOCATION_COLORS[index % ALLOCATION_COLORS.length],
    }));
}

export function getActiveMaintenanceTickets(tickets: BuildingMaintenanceTicket[]): BuildingMaintenanceTicket[] {
  return tickets.filter((t) => t.status !== 'COMPLETED');
}
