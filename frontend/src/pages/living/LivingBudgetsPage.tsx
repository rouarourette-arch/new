import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  PieChart as PieIcon,
  DollarSign,
  TrendingUp,
  AlertCircle,
  Sliders,
  CheckCircle2,
  Calendar,
  Sparkles,
  Plus,
  Edit2,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { DonutChart } from '../../components/charts/DonutChart';
import { BarChart } from '../../components/charts/BarChart';
import { useData } from '../../contexts/DataContext';
import { livingService } from '../../services/livingService';
import { hasWorkspacePermission } from '../../services/workspaceNavigation';
import { formatLivingTnd } from './livingBudgetUtils';

interface PersistentBudget {
  id: string;
  name: string;
  amount: number;
  period: string;
  startDate?: string;
  endDate?: string;
  householdId?: string;
  actualSpent?: number;
  remaining?: number;
  utilizationPercentage?: number;
  isOverBudget?: boolean;
}

const localDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const CATEGORY_COLORS: Record<string, string> = {
  Groceries: '#234B3A',
  Utilities: '#8FAF9A',
  Supplies: '#D9A66F',
  Maintenance: '#476553',
  Entertainment: '#A9C5AF',
  Other: '#688974',
};

export const LivingBudgetsPage: React.FC = () => {
  const { expenses, members, activeWorkspace } = useData();
  const canManageBudgets = hasWorkspacePermission(activeWorkspace, 'budgets:manage') || hasWorkspacePermission(activeWorkspace, '*');

  const [dbBudgets, setDbBudgets] = useState<PersistentBudget[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<PersistentBudget | null>(null);

  // Form states
  const [budgetName, setBudgetName] = useState('');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [budgetPeriod, setBudgetPeriod] = useState('MONTHLY');
  const [budgetStartDate, setBudgetStartDate] = useState('');
  const [budgetEndDate, setBudgetEndDate] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const budgetsRequestId = useRef(0);

  // Load budgets from PostgreSQL
  const loadBudgets = useCallback(async () => {
    const requestId = ++budgetsRequestId.current;
    setLoadError(null);
    if (!activeWorkspace?.id) { setDbBudgets([]); setIsLoading(false); return; }
    setIsLoading(true);
    try {
      const fetched = await livingService.getBudgets(activeWorkspace.id);
      if (requestId !== budgetsRequestId.current) return;
      setDbBudgets(
          fetched.map((b: any) => ({
            id: b.id,
            name: b.name,
            amount: Number(b.amount),
            period: b.period,
            startDate: b.startDate,
            endDate: b.endDate,
            actualSpent: Number(b.actualSpent ?? 0),
            remaining: Number(b.remaining ?? 0),
            utilizationPercentage: Number(b.utilizationPercentage ?? 0),
            isOverBudget: Boolean(b.isOverBudget),
          }))
      );
    } catch (err) {
      if (requestId !== budgetsRequestId.current) return;
      setDbBudgets([]);
      setLoadError('Budgets could not be loaded. Please try again.');
      console.error('Failed to load budgets from backend:', err);
    } finally {
      if (requestId === budgetsRequestId.current) setIsLoading(false);
    }
  }, [activeWorkspace?.id]);

  useEffect(() => {
    loadBudgets();
  }, [loadBudgets, expenses]);

  const now = new Date();
  const monthStart = localDateKey(new Date(now.getFullYear(), now.getMonth(), 1));
  const today = localDateKey(now);
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const householdMemberCount = members.filter((member) => member.status === 'ACTIVE' && ['OWNER', 'WORKSPACE_OWNER', 'ROOMMATE'].includes(member.role)).length;

  // Month-to-date category totals from the persisted household expense ledger.
  const categorySpending = useMemo(() => {
    const map: Record<string, number> = {};
    expenses.filter((expense) => {
      const date = expense.date?.slice(0, 10);
      return Boolean(date && date >= monthStart && date <= today);
    }).forEach((expense) => {
      const cat = (expense.category || 'Other').toUpperCase();
      map[cat] = (map[cat] || 0) + Number(expense.amount);
    });
    return map;
  }, [expenses, monthStart, today]);

  const budgets = useMemo(() => {
    return dbBudgets.map((b) => ({
      id: b.id,
      category: b.name,
      limit: b.amount,
      period: b.period,
      startDate: b.startDate,
      endDate: b.endDate,
      spent: Math.round(Number(b.actualSpent ?? 0) * 100) / 100,
      remaining: Number(b.remaining ?? 0),
      utilization: Number(b.utilizationPercentage ?? 0),
      over: Boolean(b.isOverBudget),
      color: CATEGORY_COLORS[b.name] || CATEGORY_COLORS[b.name[0]?.toUpperCase() + b.name.slice(1).toLowerCase()] || '#476553',
    }));
  }, [dbBudgets]);

  const activePeriodBudgets = useMemo(() => budgets.filter((budget) => {
    const storedBudget = dbBudgets.find((item) => item.id === budget.id);
    const starts = storedBudget?.startDate?.slice(0, 10);
    const ends = storedBudget?.endDate?.slice(0, 10);
    return Boolean(starts && ends && starts <= today && ends >= today);
  }), [budgets, dbBudgets, today]);

  const totalLimit = useMemo(() => {
    return activePeriodBudgets.reduce((acc, curr) => acc + curr.limit, 0);
  }, [activePeriodBudgets]);

  const totalSpent = useMemo(() => {
    return Math.round(Object.values(categorySpending).reduce((acc, amount) => acc + amount, 0) * 100) / 100;
  }, [categorySpending]);

  const projectedSpend = now.getDate() > 0 ? (totalSpent / now.getDate()) * daysInMonth : 0;
  const projectionLabel = totalLimit <= 0 ? 'No Active Budget' : projectedSpend > totalLimit ? 'Over Budget Pace' : 'On Track';

  const percentUsed = totalLimit > 0 ? Math.round((totalSpent / totalLimit) * 100) : 0;

  const donutData = useMemo(() => {
    return Object.entries(categorySpending).map(([category, value]) => {
      const label = category.charAt(0) + category.slice(1).toLowerCase();
      return { label, value: Math.round(value * 100) / 100, color: CATEGORY_COLORS[label] || '#476553' };
    });
  }, [categorySpending]);

  const barData = useMemo(() => {
    return totalLimit > 0 ? [{ label: 'Month to date', value: totalSpent, secondaryValue: totalLimit }] : [];
  }, [totalSpent, totalLimit]);

  // Modal Handlers
  const openCreateModal = () => {
    setEditingBudget(null);
    setBudgetName('');
    setBudgetAmount('');
    setBudgetPeriod('MONTHLY');
    setBudgetStartDate('');
    setBudgetEndDate('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (budget: PersistentBudget) => {
    setEditingBudget(budget);
    setBudgetName(budget.name);
    setBudgetAmount(String(budget.amount));
    setBudgetPeriod(budget.period || 'MONTHLY');
    setBudgetStartDate(budget.startDate?.slice(0, 10) ?? '');
    setBudgetEndDate(budget.endDate?.slice(0, 10) ?? '');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const num = parseFloat(budgetAmount);

    if (isNaN(num) || num <= 0) {
      setFormError('Please enter a valid positive budget limit amount.');
      return;
    }
    if (!editingBudget && (!budgetStartDate || !budgetEndDate || budgetStartDate > budgetEndDate)) {
      setFormError('Enter a valid start and end date for this budget.');
      return;
    }
    if (!activeWorkspace?.id) return;

    try {
      if (editingBudget) {
        await livingService.updateBudget(activeWorkspace.id, editingBudget.id, {
          name: budgetName,
          amount: num,
          period: budgetPeriod,
        });
      } else {
        await livingService.createBudget(activeWorkspace.id, {
          name: budgetName,
          amount: num,
          period: budgetPeriod,
          startDate: budgetStartDate,
          endDate: budgetEndDate,
        });
      }
      setIsModalOpen(false);
      await loadBudgets();
    } catch (err: any) {
      setFormError(err?.response?.data?.message || err?.message || 'Failed to save budget');
    }
  };

  const handleDeleteBudget = async (id: string) => {
    if (!activeWorkspace?.id) return;
    if (window.confirm('Delete this category budget cap?')) {
      await livingService.deleteBudget(activeWorkspace.id, id);
      await loadBudgets();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Household Budgets & Financial Analytics
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            PostgreSQL spending ceilings, monthly trajectories, and category distribution for {activeWorkspace.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            icon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={loadBudgets}
          >
            Refresh Budgets
          </Button>
          {canManageBudgets && <Button
            variant="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={openCreateModal}
          >
            Add Budget Cap
          </Button>}
        </div>
      </div>

      {loadError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">{loadError}</p>}
      {isLoading && <p role="status" className="text-sm text-[#78847C] dark:text-[#B1BDB4]">Loading budgets…</p>}

      {/* Top Level KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">
            Total Household Budget
          </p>
          <div className="flex items-baseline gap-2">
            <h3 className="text-2xl font-extrabold text-[#202B25] dark:text-[#F1F4F0]">
              {formatLivingTnd(totalLimit)}
            </h3>
            <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Active Caps Today</span>
          </div>
          <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] pt-1">
            Active household members: {householdMemberCount}
          </p>
        </Card>

        <Card className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">
            Spent Month-to-Date
          </p>
          <div className="flex items-baseline gap-2">
            <h3 className="text-2xl font-extrabold text-[#234B3A] dark:text-[#8FAF9A]">
              {formatLivingTnd(totalSpent)}
            </h3>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              {percentUsed}% Used
            </span>
          </div>
          <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] pt-1">
            {formatLivingTnd(Math.max(0, totalLimit - totalSpent))} remaining under target
          </p>
        </Card>

        <Card className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">
            Projected End of Month
          </p>
          <div className="flex items-baseline gap-2">
            <h3 className="text-2xl font-extrabold text-[#202B25] dark:text-[#F1F4F0]">
              {formatLivingTnd(projectedSpend)}
            </h3>
            <span className={`text-xs font-semibold ${projectionLabel === 'Over Budget Pace' ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
              {projectionLabel}
            </span>
          </div>
          <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] pt-1">
            Dynamically computed from actual expenses ledger
          </p>
        </Card>
      </div>

      {/* Visual Analytics Grid: Donut + Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="space-y-4">
          <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
            Category Expense Allocation
          </h2>
          <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
            Actual household expenses recorded from the first of this month through today
          </p>
          <div className="pt-2 flex justify-center">
            {donutData.some((item) => item.value > 0) ? <DonutChart data={donutData} currencyPrefix="TND " centerValue={`TND ${totalSpent.toFixed(0)}`} centerLabel="Total Spent" /> : <p className="py-12 text-sm text-[#78847C] dark:text-[#B1BDB4]">No recorded spending for these budgets.</p>}
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
            Current Period Spending vs Budget Cap
          </h2>
          <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
            Month-to-date expenses compared with budget caps active today.
          </p>
          <div className="pt-4">
            {barData.length ? <BarChart data={barData} primaryLabel="Actual Spend" secondaryLabel="Agreed Budget Cap" /> : <p className="py-12 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">No budget cap or spending data available.</p>}
          </div>
        </Card>
      </div>

      {/* Category Budget Ceilings Table */}
      <Card padding="none" className="overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
          <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
            Category Spending Caps & Progress ({budgets.length})
          </h2>
          <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
            PostgreSQL Persistent Caps
          </span>
        </div>

        <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
          {!isLoading && !loadError && budgets.length === 0 && <p className="p-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">No budgets have been created for this workspace.</p>}
          {budgets.map((b) => {
            const pct = b.utilization;
            const barWidth = Math.min(100, pct);
            const isNearCap = pct >= 85;

            return (
              <div key={b.id} className="p-4 sm:p-5 space-y-2 hover:bg-black/[0.01] dark:hover:bg-white/[0.01] transition-colors">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: b.color }}
                    />
                    <span className="font-bold text-sm text-[#202B25] dark:text-[#F1F4F0]">
                      {b.category}
                    </span>
                    <span className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
                      {b.startDate?.slice(0, 10)} – {b.endDate?.slice(0, 10)} · {b.period}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span className="font-mono font-bold text-sm text-[#202B25] dark:text-[#F1F4F0]">
                        {formatLivingTnd(b.spent)}
                      </span>
                      <span className="text-[#78847C] dark:text-[#B1BDB4] ml-1">
                        / {formatLivingTnd(b.limit)} cap ({pct}%)
                      </span>
                      <p className={`mt-0.5 text-[11px] ${b.over ? 'font-semibold text-red-700 dark:text-red-300' : 'text-[#78847C] dark:text-[#B1BDB4]'}`}>
                        {b.over ? `Exceeded by ${formatLivingTnd(b.spent - b.limit)}` : `${formatLivingTnd(b.remaining)} remaining`}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      {canManageBudgets && <button
                        onClick={() => {
                          const persisted = dbBudgets.find((item) => item.id === b.id);
                          if (persisted) openEditModal(persisted);
                        }}
                        className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 p-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                        title="Edit budget cap"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>}
                      {canManageBudgets && <button
                        onClick={() => handleDeleteBudget(b.id)}
                        className="text-red-500 hover:text-red-700 p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                        title="Delete budget cap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>}
                    </div>
                  </div>
                </div>

                <div className="w-full h-2 rounded-full bg-[#EAECE8] dark:bg-[#1D2A23] overflow-hidden" role="progressbar" aria-label={`${b.category} spending cap progress`} aria-valuemin={0} aria-valuemax={b.limit} aria-valuenow={b.spent} aria-valuetext={`${pct}% used; ${b.over ? `exceeded by ${formatLivingTnd(b.spent - b.limit)}` : `${formatLivingTnd(b.remaining)} remaining`}`}>
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                        width: `${barWidth}%`,
                      backgroundColor: b.over ? '#DC4C4C' : isNearCap ? '#D9A66F' : b.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Add / Edit Budget Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingBudget ? 'Edit Category Budget Cap' : 'Define Category Budget Cap'}
        description="Configure spending thresholds stored in PostgreSQL to track communal expense velocity"
      >
        <form onSubmit={handleSaveBudget} className="space-y-4">
          {formError && (
            <div className="flex items-center gap-2 p-3 text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <Input
            label="Budget Name"
            value={budgetName}
            onChange={(e) => setBudgetName(e.target.value)}
            required
          />

          {!editingBudget && <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Start Date" type="date" value={budgetStartDate} onChange={(e) => setBudgetStartDate(e.target.value)} required />
            <Input label="End Date" type="date" value={budgetEndDate} onChange={(e) => setBudgetEndDate(e.target.value)} required />
          </div>}

          <Input
            label="Spending Ceiling (TND)"
            type="number"
            step="10"
            min="10"
            value={budgetAmount}
            onChange={(e) => setBudgetAmount(e.target.value)}
            required
          />

          <Select
            label="Budget Frequency"
            value={budgetPeriod}
            onChange={(e) => setBudgetPeriod(e.target.value)}
          >
            <option value="MONTHLY">Monthly Cycle</option>
            <option value="QUARTERLY">Quarterly Cycle</option>
            <option value="ANNUAL">Annual Cycle</option>
          </Select>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              {editingBudget ? 'Save Changes' : 'Create Budget'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
