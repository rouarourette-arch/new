import React, { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  Home,
  CheckSquare,
  ShoppingCart,
  Users,
  Receipt,
  Scale,
  ArrowRight,
  Plus,
  CheckCircle2,
  TrendingUp,
  PieChart,
  Bell,
  Settings,
  AlertTriangle,
  CalendarDays,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { StatCard } from '../../components/ui/StatCard';
import { useData } from '../../contexts/DataContext';
import { formatTnd } from '../../services/currency';
import { livingService } from '../../services/livingService';
import { hasWorkspacePermission } from '../../services/workspaceNavigation';
import { getActiveTaskCount } from './livingTasksModel';
import type { WorkspaceResourceState } from '../../services/workspaceDataLoading';
import { classifyDashboardTasks, getCalendarMonthRange, getTasksAssignedToUser, getUserRelevantExpenses, isDashboardStateForWorkspace, sumExpenseAmounts } from './livingDashboardModel';

export type DashboardRequestState<T> = { status: 'loading'; workspaceId?: string } | { status: 'success'; data: T; workspaceId: string } | { status: 'error'; workspaceId?: string };
type HouseholdInfo = { description?: string | null; address?: string | null; memberCount?: number; status?: string };
export type DebtSummary = { scope?: 'PERSONAL' | 'HOUSEHOLD'; totalOutstanding?: number; totalIOwe: number; totalOwedToMe: number; netBalance: number };

export function mapDashboardDebtSummary(raw: Record<string, unknown> | null, isOwner: boolean): DebtSummary | null {
  if (!raw) return null;
  if (isOwner) {
    const totalOutstanding = raw.totalOutstanding;
    if (raw.scope !== 'HOUSEHOLD' || typeof totalOutstanding !== 'number' || !Number.isFinite(totalOutstanding) || totalOutstanding < 0) return null;
    return { scope: 'HOUSEHOLD', totalOutstanding, totalIOwe: 0, totalOwedToMe: 0, netBalance: 0 };
  }
  const { totalIOwe, totalOwedToMe, netBalance } = raw;
  if ([totalIOwe, totalOwedToMe, netBalance].some((value) => typeof value !== 'number' || !Number.isFinite(value))) return null;
  return { scope: 'PERSONAL', totalIOwe: totalIOwe as number, totalOwedToMe: totalOwedToMe as number, netBalance: netBalance as number };
}

export const LivingDashboardPage: React.FC = () => {
  const {
    currentUser,
    activeWorkspace,
    members,
    tasks,
    updateTaskStatus,
    shoppingList,
    toggleShoppingItem,
    expenses,
    bills,
    calendarEvents,
    isWorkspaceDataLoading,
    workspaceResourceStates,
  } = useData();
  const navigate = useNavigate();
  const [monthExpenses, setMonthExpenses] = useState<DashboardRequestState<typeof expenses>>({ status: 'loading' });
  const [householdInfo, setHouseholdInfo] = useState<DashboardRequestState<HouseholdInfo>>({ status: 'loading' });
  const [debtSummary, setDebtSummary] = useState<DashboardRequestState<DebtSummary>>({ status: 'loading' });

  const role = activeWorkspace?.role ?? 'MEMBER';
  const isOwner = role === 'WORKSPACE_OWNER';
  const isManager = role === 'WORKSPACE_MANAGER';
  const isRoommate = role === 'ROOMMATE';
  const canManage = activeWorkspace?.permissions?.includes('members:view') === true;
  const canViewDebts = hasWorkspacePermission(activeWorkspace, 'expenses:view') || hasWorkspacePermission(activeWorkspace, '*');
  const canCreateExpense = activeWorkspace?.permissions?.includes('expenses:create') === true;
  const canUpdateTaskStatus = hasWorkspacePermission(activeWorkspace, 'tasks:update_status') || hasWorkspacePermission(activeWorkspace, '*');

  useEffect(() => {
    let cancelled = false;
    const workspaceId = activeWorkspace?.id;
    if (!workspaceId || activeWorkspace?.type !== 'LIVING' || (!canManage && !isRoommate && !isOwner)) {
      setMonthExpenses({ status: 'loading' });
      setHouseholdInfo({ status: 'loading' });
      setDebtSummary({ status: 'loading' });
      return () => { cancelled = true; };
    }

    setMonthExpenses({ status: 'loading', workspaceId });
    setHouseholdInfo({ status: 'loading', workspaceId });
    setDebtSummary({ status: 'loading', workspaceId });
    const range = getCalendarMonthRange(new Date());
    void livingService.getExpenses(workspaceId, range)
      .then((data) => { if (!cancelled) setMonthExpenses({ status: 'success', data, workspaceId }); })
      .catch(() => { if (!cancelled) setMonthExpenses({ status: 'error', workspaceId }); });
    void livingService.getHousehold(workspaceId)
      .then((data) => { if (!cancelled) setHouseholdInfo(data ? { status: 'success', data, workspaceId } : { status: 'error', workspaceId }); })
      .catch(() => { if (!cancelled) setHouseholdInfo({ status: 'error', workspaceId }); });
    if (canViewDebts && (isOwner || isRoommate)) void livingService.getDebtsSummary(workspaceId)
      .then((data) => {
        if (cancelled) return;
        const mapped = mapDashboardDebtSummary(data, isOwner);
        if (!mapped) {
          setDebtSummary({ status: 'error', workspaceId });
        } else {
          setDebtSummary({ status: 'success', data: mapped, workspaceId });
        }
      })
      .catch(() => { if (!cancelled) setDebtSummary({ status: 'error', workspaceId }); });
    else setDebtSummary({ status: 'error', workspaceId });

    return () => { cancelled = true; };
  }, [activeWorkspace?.id, activeWorkspace?.type, canManage, canViewDebts, isRoommate, isOwner]);

  // Personal data filtered for roommate
  const myMember = members.find((m) => m.userId === currentUser.id);
  const myExpenses = getUserRelevantExpenses(expenses, currentUser.id, myMember?.id);
  const myTasks = getTasksAssignedToUser(tasks, currentUser.id, myMember?.userId ?? myMember?.id);
  const pendingShopping = shoppingList.filter((s) => !s.purchased);
  const totalExpensesThisMonth = monthExpenses.status === 'success'
    ? sumExpenseAmounts(monthExpenses.data)
    : null;
  const taskSections = useMemo(
    () => classifyDashboardTasks(tasks, new Date().toISOString().slice(0, 10)),
    [tasks],
  );
  const myTaskSections = useMemo(
    () => classifyDashboardTasks(myTasks, new Date().toISOString().slice(0, 10)),
    [myTasks],
  );
  const resourceState = (name: string): WorkspaceResourceState['status'] | undefined => {
    const state = workspaceResourceStates[name];
    return state?.workspaceId === activeWorkspace?.id && state.workspaceType === activeWorkspace?.type
      ? state.status
      : undefined;
  };
  const householdResourceStatus = resourceState('members');
  const taskResourceStatus = resourceState('tasks');
  const expenseResourceStatus = resourceState('expenses');
  const shoppingResourceStatus = resourceState('shoppingItems');
  const billsResourceStatus = resourceState('bills');
  const scopedMonthExpenses = isDashboardStateForWorkspace(monthExpenses, activeWorkspace?.id) ? monthExpenses : { status: 'loading' as const };
  const scopedHouseholdInfo = isDashboardStateForWorkspace(householdInfo, activeWorkspace?.id) ? householdInfo : { status: 'loading' as const };
  const scopedDebtSummary = isDashboardStateForWorkspace(debtSummary, activeWorkspace?.id) ? debtSummary : { status: 'loading' as const };

  const upcomingBills = bills.filter((b) => b.status !== 'PAID').slice(0, 3);
  const todayDate = new Date().toISOString().slice(0, 10);
  const upcomingCalendarEvents = calendarEvents
    .filter((event) => event.date && event.date >= todayDate)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
    .slice(0, 4);
  const isDashboardLoading = isWorkspaceDataLoading;
  const memberSummaryText = householdResourceStatus === 'error' ? 'Members unavailable' : householdResourceStatus === 'loading' || isDashboardLoading ? 'Loading members…' : `${members.length} active member${members.length !== 1 ? 's' : ''}`;
  const activeTaskCount = getActiveTaskCount(tasks);
  const taskSummaryText = taskResourceStatus === 'error' ? 'Tasks unavailable' : taskResourceStatus === 'loading' || isDashboardLoading ? 'Loading tasks…' : `${activeTaskCount} active chores`;
  const personalTaskSummaryText = taskResourceStatus === 'error' ? 'Tasks unavailable' : taskResourceStatus === 'loading' || isDashboardLoading ? 'Loading your chores…' : `${getActiveTaskCount(myTasks)} chores assigned`;

  if (role === 'PROVIDER') return <Navigate to="/app/provider" replace />;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-gradient-to-r from-[#234B3A] to-[#346550] text-white shadow-sm relative overflow-hidden">
        <div className="space-y-1.5 relative z-10">
          <div className="flex items-center gap-2">
            <span className="text-xl">🏡</span>
            <Badge variant="accent" size="sm">
              {activeWorkspace?.name}
            </Badge>
            <Badge variant="neutral" size="sm">
              {role === 'WORKSPACE_OWNER' ? 'Owner' : role === 'WORKSPACE_MANAGER' ? 'Manager' : role === 'ROOMMATE' ? 'Roommate' : role === 'RESIDENT' ? 'Resident' : 'Member'}
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Welcome home, {currentUser.name.split(' ')[0]}!
          </h1>
          <p className="text-xs text-[#E7EFE8]/80 max-w-lg">
            {canManage
              ? `Managing ${activeWorkspace.name} · ${memberSummaryText} · ${taskSummaryText}`
              : `${personalTaskSummaryText} · ${shoppingResourceStatus === 'error' ? 'Pantry unavailable' : shoppingResourceStatus === 'loading' || isDashboardLoading ? 'Loading pantry…' : `${pendingShopping.length} items to restock`} · ${billsResourceStatus === 'error' ? 'Bills unavailable' : billsResourceStatus === 'loading' || isDashboardLoading ? 'Loading bills…' : `${upcomingBills.length} upcoming bills`}`
            }
          </p>
        </div>

        <div className="flex items-center gap-2.5 relative z-10">
          {canCreateExpense && <Button
            variant="accent"
            size="sm"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => navigate('/app/living/expenses')}
          >
            Log Expense
          </Button>}
          {canManage && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate('/app/living/members')}
            >
              Manage Members
            </Button>
          )}
        </div>

        <div className="absolute -right-8 -bottom-12 w-48 h-48 rounded-full bg-white/5 pointer-events-none" />
      </div>

      {(canManage || isRoommate) && scopedHouseholdInfo.status === 'success' && (
        <Card className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Household details</h2>
            {scopedHouseholdInfo.data.description && <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-1">{scopedHouseholdInfo.data.description}</p>}
            {scopedHouseholdInfo.data.address && <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-1">{scopedHouseholdInfo.data.address}</p>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {typeof scopedHouseholdInfo.data.memberCount === 'number' && <Badge variant="neutral" size="sm">{scopedHouseholdInfo.data.memberCount} active members</Badge>}
            {scopedHouseholdInfo.data.status && <Badge variant="success" size="sm">{scopedHouseholdInfo.data.status}</Badge>}
          </div>
        </Card>
      )}
      {(canManage || isRoommate) && scopedHouseholdInfo.status === 'loading' && <DashboardNotice kind="loading" label="Loading household information…" />}
      {(canManage || isRoommate) && scopedHouseholdInfo.status === 'error' && <DashboardNotice kind="error" label="Household information could not be loaded." />}

      {(isOwner || isRoommate) && <DebtSummaryPanel state={scopedDebtSummary} isOwner={isOwner} />}


      {/* ── OWNER / MANAGER: Full household overview ── */}
      {canManage && (
        <>
          {/* Metric Cards Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Active Chores"
              value={taskResourceStatus === 'error' ? 'Unavailable' : taskResourceStatus === 'loading' || isWorkspaceDataLoading ? '…' : activeTaskCount}
              subtitle={taskResourceStatus === 'error' ? 'Tasks could not be loaded' : `${getActiveTaskCount(myTasks)} assigned to you`}
              icon={<CheckSquare className="w-5 h-5" />}
            />
            <StatCard
              title="This Month’s Expenses"
              value={scopedMonthExpenses.status === 'loading' || isWorkspaceDataLoading ? '…' : scopedMonthExpenses.status === 'error' || expenseResourceStatus === 'error' ? 'Unavailable' : formatTnd(totalExpensesThisMonth ?? 0)}
              subtitle={scopedMonthExpenses.status === 'error' || expenseResourceStatus === 'error' ? 'Expenses could not be loaded' : 'Current calendar month'}
              icon={<Receipt className="w-5 h-5" />}
            />
            <StatCard
              title="Pantry Items Needed"
              value={shoppingResourceStatus === 'error' ? 'Unavailable' : shoppingResourceStatus === 'loading' || isDashboardLoading ? '…' : pendingShopping.length}
              subtitle={shoppingResourceStatus === 'error' ? 'Pantry items could not be loaded' : `${pendingShopping.filter((s) => s.urgent).length} marked urgent`}
              icon={<ShoppingCart className="w-5 h-5" />}
            />
            <StatCard
              title="Household Members"
              value={householdResourceStatus === 'error' ? 'Unavailable' : householdResourceStatus === 'loading' || isWorkspaceDataLoading ? '…' : members.length}
              subtitle={householdResourceStatus === 'error' ? 'Members could not be loaded' : activeWorkspace.name}
              icon={<Users className="w-5 h-5" />}
            />
          </div>

          {/* Main Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              {/* Household task overview */}
              <Card padding="none" className="overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckSquare className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                    <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                      Household Tasks
                    </h2>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => navigate('/app/living/tasks')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                    All Tasks
                  </Button>
                </div>
                <DashboardTaskOverview
                  state={taskResourceStatus}
                  loading={isWorkspaceDataLoading}
                  tasks={tasks}
                  sections={taskSections}
                  canUpdateStatus={canUpdateTaskStatus}
                  onToggle={(task) => updateTaskStatus(task.id, task.status === 'COMPLETED' ? 'TODO' : 'COMPLETED')}
                />
              </Card>

              {/* Recent Shared Expenses */}
              <Card padding="none" className="overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Receipt className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                    <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                      Recent Shared Expenses & Splits
                    </h2>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => navigate('/app/living/expenses')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                    Open Ledger
                  </Button>
                </div>
                <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                  {expenseResourceStatus === 'loading' || isWorkspaceDataLoading ? <DashboardNotice kind="loading" label="Loading recent expenses…" /> : expenseResourceStatus === 'error' ? <DashboardNotice kind="error" label="Recent expenses could not be loaded." /> : expenses.length === 0 ? <DashboardNotice kind="empty" label="No shared expenses yet." /> : expenses.slice(0, 3).map((exp) => (
                    <div key={exp.id} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">{exp.title}</h3>
                        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
                          Paid by <span className="font-medium text-[#202B25] dark:text-[#F1F4F0]">{exp.paidByName}</span> · {exp.date} · Split across {exp.splitWith.length} roommates
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-extrabold text-[#202B25] dark:text-[#F1F4F0]">{formatTnd(exp.amount)}</p>
                        <Badge variant="primary" size="sm">{exp.category}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            {/* Right col: Shopping & Roommate Roster */}
            <div className="space-y-6">
              <Card padding="none" className="overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShoppingCart className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                    <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Shared Pantry Restock</h2>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => navigate('/app/living/shopping')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                    Pantry List
                  </Button>
                </div>
              <div className="p-3 divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {resourceState('shoppingItems') === 'loading' || isWorkspaceDataLoading ? <DashboardNotice kind="loading" label="Loading pantry items…" /> : resourceState('shoppingItems') === 'error' ? <DashboardNotice kind="error" label="Pantry items could not be loaded." /> : pendingShopping.length === 0 ? <DashboardNotice kind="empty" label="No pantry items need restocking." /> : pendingShopping.slice(0, 6).map((item) => (
                    <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input type="checkbox" checked={item.purchased} onChange={() => toggleShoppingItem(item.id)} className="w-4 h-4 text-[#234B3A] rounded border-[#E3EAE4] focus:ring-[#234B3A]" />
                        <div className="min-w-0">
                          <p className={`text-xs font-semibold truncate ${item.purchased ? 'line-through text-[#78847C] dark:text-[#B1BDB4]' : 'text-[#202B25] dark:text-[#F1F4F0]'}`}>{item.name}</p>
                          <p className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">{item.quantity} · Added by {item.addedByName}</p>
                        </div>
                      </div>
                      {item.urgent && !item.purchased && <Badge variant="danger" size="sm">Urgent</Badge>}
                    </div>
                  ))}
                </div>
              </Card>

              {/* Roommates Roster — owner/manager only */}
              <Card className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-[#E3EAE4] dark:border-[#354A3D]">
                  <div className="flex items-center gap-2">
                    <Users className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                    <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">House Roommates</h2>
                  </div>
                  <Badge variant="neutral" size="sm">{members.length} Active</Badge>
                </div>
                <div className="space-y-3">
                  {householdResourceStatus === 'loading' || isWorkspaceDataLoading ? <DashboardNotice kind="loading" label="Loading household members…" /> : householdResourceStatus === 'error' ? <DashboardNotice kind="error" label="Household members could not be loaded." /> : members.length === 0 ? <DashboardNotice kind="empty" label="No active household members." /> : members.map((m) => (
                    <div key={m.id} className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <img src={m.avatarUrl} alt={m.name} className="w-8 h-8 rounded-full object-cover border border-[#E3EAE4] dark:border-[#354A3D]" />
                        <div>
                          <p className="text-xs font-bold text-[#202B25] dark:text-[#F1F4F0]">{m.name}</p>
                          <p className="text-[10px] text-[#78847C] dark:text-[#B1BDB4]">{m.unitOrRoom}</p>
                        </div>
                      </div>
                      <Badge variant={m.role === 'WORKSPACE_MANAGER' || m.role === 'WORKSPACE_OWNER' ? 'primary' : 'neutral'} size="sm">
                        {m.role === 'WORKSPACE_OWNER' ? 'Owner' : m.role === 'WORKSPACE_MANAGER' ? 'Manager' : m.role === 'ROOMMATE' ? 'Roommate' : m.role === 'RESIDENT' ? 'Resident' : 'Member'}
                      </Badge>
                    </div>
                  ))}
                </div>
                <Button variant="outline" size="sm" className="w-full" onClick={() => navigate('/app/living/members')}>
                  Manage Roommate Profiles
                </Button>
              </Card>
            </div>
          </div>
        </>
      )}

      {/* ── ROOMMATE: Personal view ── */}
      {isRoommate && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="My Pending Chores"
              value={taskResourceStatus === 'error' ? 'Unavailable' : taskResourceStatus === 'loading' || isDashboardLoading ? '…' : getActiveTaskCount(myTasks)}
              subtitle={taskResourceStatus === 'error' ? 'Tasks could not be loaded' : 'Assigned to you'}
              icon={<CheckSquare className="w-5 h-5" />}
            />
            <StatCard
              title="My Net Household Balance"
              value={scopedDebtSummary.status === 'loading' ? '…' : scopedDebtSummary.status === 'error' ? 'Unavailable' : formatTnd(scopedDebtSummary.data.netBalance)}
              subtitle={scopedDebtSummary.status === 'error' ? 'Balance could not be loaded' : 'Positive means others owe you'}
              icon={<Scale className="w-5 h-5" />}
            />
            <StatCard
              title="Items to Buy"
              value={shoppingResourceStatus === 'error' ? 'Unavailable' : shoppingResourceStatus === 'loading' || isDashboardLoading ? '…' : pendingShopping.length}
              subtitle={shoppingResourceStatus === 'error' ? 'Pantry items could not be loaded' : `${pendingShopping.filter(s => s.urgent).length} urgent`}
              icon={<ShoppingCart className="w-5 h-5" />}
            />
            <StatCard
              title="Upcoming Bills"
              value={billsResourceStatus === 'error' ? 'Unavailable' : billsResourceStatus === 'loading' || isDashboardLoading ? '…' : upcomingBills.length}
              subtitle={billsResourceStatus === 'error' ? 'Bills could not be loaded' : 'Household bills due'}
              icon={<Bell className="w-5 h-5" />}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* My Tasks */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckSquare className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">My Assigned Chores</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/app/living/tasks')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                  All Tasks
                </Button>
              </div>
              <DashboardTaskOverview
                state={taskResourceStatus}
                loading={isWorkspaceDataLoading}
                tasks={myTasks}
                sections={myTaskSections}
                canUpdateStatus={canUpdateTaskStatus}
                onToggle={(task) => updateTaskStatus(task.id, task.status === 'COMPLETED' ? 'TODO' : 'COMPLETED')}
              />
            </Card>

            {/* My Share of Expenses */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">My Expense Share</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/app/living/expenses')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                  View All
                </Button>
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {expenseResourceStatus === 'loading' || isWorkspaceDataLoading ? <DashboardNotice kind="loading" label="Loading expense shares…" /> : expenseResourceStatus === 'error' ? <DashboardNotice kind="error" label="Expense shares could not be loaded." /> : myExpenses.length === 0 ? <DashboardNotice kind="empty" label="No expenses are associated with your account yet." /> : myExpenses.slice(0, 4).map((exp) => {
                  const myShare = exp.splitWith.find((share) => share.memberId === currentUser.id || (myMember !== undefined && share.memberId === myMember.id));
                  const paidByMe = exp.paidById === currentUser.id;
                  return (
                    <div key={exp.id} className="p-4 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">{exp.title}</p>
                        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">{exp.date} · {exp.category}{paidByMe ? ' · Paid by you' : ''}</p>
                      </div>
                      <div className="text-right">
                        {myShare ? <p className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">{formatTnd(myShare.shareAmount)}</p> : paidByMe ? <p className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">{formatTnd(exp.amount)}</p> : null}
                        {myShare && (
                          <Badge variant={myShare.settled ? 'success' : 'warning'} size="sm">
                            {myShare.settled ? 'Settled' : 'Owed'}
                          </Badge>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Shopping List */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Shared Pantry</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/app/living/shopping')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                  Full List
                </Button>
              </div>
              <div className="p-3 divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {shoppingResourceStatus === 'loading' || isWorkspaceDataLoading ? <DashboardNotice kind="loading" label="Loading pantry items…" /> : shoppingResourceStatus === 'error' ? <DashboardNotice kind="error" label="Pantry items could not be loaded." /> : shoppingList.length === 0 ? <DashboardNotice kind="empty" label="No shared pantry items." /> : shoppingList.slice(0, 5).map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <input type="checkbox" checked={item.purchased} onChange={() => toggleShoppingItem(item.id)} className="w-4 h-4 text-[#234B3A] rounded" />
                      <p className={`text-xs font-semibold ${item.purchased ? 'line-through text-[#78847C]' : 'text-[#202B25] dark:text-[#F1F4F0]'}`}>{item.name}</p>
                    </div>
                    {item.urgent && !item.purchased && <Badge variant="danger" size="sm">Urgent</Badge>}
                  </div>
                ))}
              </div>
            </Card>

            {/* Upcoming Bills */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Upcoming Bills</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/app/living/bills')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                  All Bills
                </Button>
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {resourceState('bills') === 'loading' || isWorkspaceDataLoading ? <DashboardNotice kind="loading" label="Loading bills…" /> : resourceState('bills') === 'error' ? <DashboardNotice kind="error" label="Bills could not be loaded." /> : upcomingBills.length === 0 ? (
                  <p className="p-4 text-sm text-[#78847C] dark:text-[#B1BDB4] text-center">No upcoming bills.</p>
                ) : upcomingBills.map((bill) => (
                  <div key={bill.id} className="p-4 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">{bill.title}</p>
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Due {bill.dueDate} · {bill.frequency}</p>
                    </div>
                    <p className="text-sm font-bold text-[#D9A66F]">{formatTnd(bill.amount)}</p>
                  </div>
                ))}
              </div>
            </Card>

            <Card padding="none" className="overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2"><CalendarDays className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" /><h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Upcoming Household Events</h2></div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/app/living/calendar')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">Calendar</Button>
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {resourceState('calendarEvents') === 'loading' || isWorkspaceDataLoading ? <DashboardNotice kind="loading" label="Loading household events…" /> : resourceState('calendarEvents') === 'error' ? <DashboardNotice kind="error" label="Household events could not be loaded." /> : upcomingCalendarEvents.length === 0 ? <DashboardNotice kind="empty" label="No upcoming household events." /> : upcomingCalendarEvents.map((event) => <div key={event.id} className="p-4"><p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">{event.title}</p><p className="mt-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">{event.date}{event.time ? ` · ${event.time}` : ''}{event.location ? ` · ${event.location}` : ''}</p></div>)}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};

function DashboardNotice({ kind, label }: { kind: 'loading' | 'error' | 'empty'; label: string }) {
  return (
    <p className={`p-4 text-sm text-center ${kind === 'error' ? 'text-rose-700 dark:text-rose-300' : 'text-[#78847C] dark:text-[#B1BDB4]'}`} role={kind === 'error' ? 'alert' : 'status'}>
      {kind === 'loading' && <span className="inline-block w-3 h-3 mr-2 rounded-full border-2 border-current border-r-transparent animate-spin align-[-1px]" aria-hidden="true" />}
      {kind === 'error' && <AlertTriangle className="inline w-4 h-4 mr-2 align-[-3px]" aria-hidden="true" />}
      {label}
    </p>
  );
}

export function DebtSummaryPanel({ state, isOwner = false }: { state: DashboardRequestState<DebtSummary>; isOwner?: boolean }) {
  return (
    <Card padding="none" className="overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center gap-2">
        <Scale className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
        <div>
          <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Your Household Balance</h2>
          <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">From current outstanding shared debts</p>
        </div>
      </div>
      {state.status === 'loading' ? <DashboardNotice kind="loading" label="Loading your balance…" /> : state.status === 'error' ? <DashboardNotice kind="error" label="Your household balance could not be loaded." /> : (
        isOwner ? <div className="grid grid-cols-1 divide-[#E3EAE4] dark:divide-[#354A3D]">
          <BalanceValue label="Total outstanding shared debts" amount={state.data.totalOutstanding ?? 0} />
        </div> : <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E3EAE4] dark:divide-[#354A3D]">
          <BalanceValue label="You owe" amount={state.data.totalIOwe} />
          <BalanceValue label="Owed to you" amount={state.data.totalOwedToMe} />
          <BalanceValue label="Net balance" amount={state.data.netBalance} note="Positive means others owe you" />
        </div>
      )}
    </Card>
  );
}

function BalanceValue({ label, amount, note, currency = 'TND' }: { label: string; amount: number; note?: string; currency?: string }) {
  return (
    <div className="p-4 sm:p-5">
      <p className="text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">{label}</p>
      <p className="mt-1 text-xl font-bold text-[#202B25] dark:text-[#F1F4F0]">{currency === 'TND' ? formatTnd(amount) : formatTnd(amount)}</p>
      {note && <p className="mt-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">{note}</p>}
    </div>
  );
}

export function DashboardTaskOverview({
  state,
  loading,
  tasks,
  sections,
  canUpdateStatus = false,
  onToggle,
}: {
  state?: WorkspaceResourceState['status'];
  loading: boolean;
  tasks: import('../../types').ChoreTask[];
  sections: ReturnType<typeof classifyDashboardTasks>;
  canUpdateStatus?: boolean;
  onToggle: (task: import('../../types').ChoreTask) => void;
}) {
  if (loading || state === 'loading') return <DashboardNotice kind="loading" label="Loading tasks…" />;
  if (state === 'error') return <DashboardNotice kind="error" label="Tasks could not be loaded." />;
  if (tasks.length === 0) return <DashboardNotice kind="empty" label="No household tasks yet." />;

  const noDueDateCount = tasks.filter((task) => task.status !== 'COMPLETED' && task.status !== 'CANCELLED' && !task.dueDate).length;
  const groups = [
    { title: 'Upcoming', tasks: sections.upcoming, color: 'neutral' as const, empty: 'No upcoming tasks.' },
    { title: 'Overdue', tasks: sections.overdue, color: 'danger' as const, empty: 'No overdue tasks.' },
    { title: 'Completed', tasks: sections.completed, color: 'success' as const, empty: 'No completed tasks yet.' },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#E3EAE4] dark:divide-[#354A3D]">
      {groups.map((group) => (
        <section key={group.title} aria-label={`${group.title} tasks`} className="min-w-0">
          <div className="px-4 pt-4 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">{group.title}</h3>
            <Badge variant={group.color} size="sm">{group.tasks.length}</Badge>
          </div>
          {group.tasks.length === 0 ? <p className="px-4 py-3 text-xs text-[#78847C] dark:text-[#B1BDB4]">{group.empty}</p> : (
            <ul className="p-3 space-y-2">
              {group.tasks.slice(0, 3).map((task) => (
                <li key={task.id} className="flex items-start gap-2 rounded-lg p-2 hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                  {canUpdateStatus && <button
                    onClick={() => onToggle(task)}
                    aria-label={`${task.status === 'COMPLETED' ? 'Reopen' : 'Complete'} ${task.title}`}
                    className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${task.status === 'COMPLETED' ? 'bg-[#234B3A] border-[#234B3A] text-white' : 'border-[#78847C]/50 hover:border-[#234B3A]'}`}
                  >{task.status === 'COMPLETED' && <CheckCircle2 className="w-3 h-3" />}</button>}
                  <div className="min-w-0">
                    <p className={`text-xs font-semibold truncate ${task.status === 'COMPLETED' ? 'line-through text-[#78847C]' : 'text-[#202B25] dark:text-[#F1F4F0]'}`}>{task.title}</p>
                    <p className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">{task.dueDate ? `Due ${task.dueDate}` : 'No due date'}{task.area ? ` · ${task.area}` : ''}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      {noDueDateCount > 0 && <p className="md:col-span-3 px-4 pb-3 text-xs text-[#78847C] dark:text-[#B1BDB4]">{noDueDateCount} incomplete {noDueDateCount === 1 ? 'task has' : 'tasks have'} no due date and are not included in upcoming or overdue counts.</p>}
    </div>
  );
}
