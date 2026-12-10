import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Building,
  Home,
  Wrench,
  Receipt,
  Vote,
  ArrowRight,
  Plus,
  CheckCircle2,
  TrendingUp,
  Bell,
  AlertTriangle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { StatCard } from '../../components/ui/StatCard';
import { BarChart } from '../../components/charts/BarChart';
import { DonutChart } from '../../components/charts/DonutChart';
import { useData } from '../../contexts/DataContext';
import { buildingsService } from '../../services/buildingsService';
import { hasWorkspacePermission } from '../../services/workspaceNavigation';
import {
  buildExpenseAllocationSeries,
  buildMonthlyFinanceSeries,
  getActiveMaintenanceTickets,
  getResidentContributions,
  getResidentUnitNumbers,
  resolveBuildingDashboardRole,
} from './buildingsDashboardModel';

type FinancialReportSnapshot = {
  workspaceId: string;
  totalExpenses: number;
  totalBilled: number;
  totalCollected: number;
  totalOutstanding: number;
  collectionRate: number;
  categoryBreakdown?: Array<{ category?: string; total?: number; totalAmount?: number }>;
  financialCategories?: Record<string, { billed: number; paid: number; outstanding: number }>;
  unitBalances?: Array<{ status: string; hasOutstanding?: boolean }>;
};

export const BuildingsDashboardPage: React.FC = () => {
  const {
    currentUser,
    activeWorkspace,
    units,
    contributions,
    payments,
    buildingExpenses,
    tickets,
    interventions,
    announcements,
    meetings,
    members,
    isWorkspaceDataLoading,
    workspaceDataErrors,
    workspaceResourceStates,
    refreshBuildingData,
  } = useData();
  const navigate = useNavigate();

  const [financialReport, setFinancialReport] = useState<FinancialReportSnapshot | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);

  const dashboardRole = resolveBuildingDashboardRole(activeWorkspace);
  const isOwner = dashboardRole === 'OWNER';
  const isManager = dashboardRole === 'MANAGER';
  const isResident = dashboardRole === 'RESIDENT';
  const isProvider = dashboardRole === 'PROVIDER';
  const isManagement = isOwner || isManager || hasWorkspacePermission(activeWorkspace, 'workspace:edit');

  const canAssignInterventions = hasWorkspacePermission(activeWorkspace, 'interventions:assign');
  const canSubmitMaintenance = hasWorkspacePermission(activeWorkspace, 'maintenance:submit');
  const canOrganizeMeetings = hasWorkspacePermission(activeWorkspace, 'meetings:organize');
  const canViewReports = hasWorkspacePermission(activeWorkspace, 'reports:export')
    || (isResident && hasWorkspacePermission(activeWorkspace, 'workspace:view'));
  const canViewMeetings = hasWorkspacePermission(activeWorkspace, 'workspace:view') || hasWorkspacePermission(activeWorkspace, 'votes:participate');
  const canViewContributions = hasWorkspacePermission(activeWorkspace, 'expenses:view') || hasWorkspacePermission(activeWorkspace, 'payments:record');
  const canViewMaintenance = hasWorkspacePermission(activeWorkspace, 'maintenance:view') || canSubmitMaintenance || canAssignInterventions;

  useEffect(() => {
    let cancelled = false;
    const workspaceId = activeWorkspace?.id;
    if (!workspaceId || activeWorkspace?.type !== 'BUILDING' || !canViewReports || isProvider) {
      setFinancialReport(null);
      setReportError(null);
      return () => { cancelled = true; };
    }

    setFinancialReport(null);
    setReportError(null);
    void buildingsService
      .getFinancialReport(workspaceId)
      .then((report) => {
        if (cancelled || !report) return;
        setFinancialReport({
          workspaceId,
          totalExpenses: Number(report.totalExpenses ?? 0),
          totalBilled: Number(report.totalBilled ?? 0),
          totalCollected: Number(report.totalCollected ?? 0),
          totalOutstanding: Number(report.totalOutstanding ?? 0),
          collectionRate: Number(report.collectionRate ?? 0),
          categoryBreakdown: Array.isArray(report.categoryBreakdown) ? report.categoryBreakdown : [],
          financialCategories: report.financialCategories,
          unitBalances: report.unitBalances,
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setReportError(err instanceof Error ? err.message : 'Financial report unavailable.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeWorkspace?.id, activeWorkspace?.type, canViewReports, isProvider]);

  const scopedReport =
    financialReport && financialReport.workspaceId === activeWorkspace?.id
      ? financialReport
      : null;

  const activeTickets = useMemo(() => getActiveMaintenanceTickets(tickets), [tickets]);
  const maintenanceResource = workspaceResourceStates.maintenanceTickets;
  const maintenanceResourceIsCurrent = maintenanceResource?.workspaceId === activeWorkspace?.id;
  const maintenanceLoadFailed = maintenanceResourceIsCurrent && maintenanceResource.status === 'error';
  const maintenanceIsLoading = maintenanceResourceIsCurrent && maintenanceResource.status === 'loading';
  const activeTicketCount = maintenanceLoadFailed ? 'Unavailable' : activeTickets.length;
  const activeTicketSubtitle = maintenanceLoadFailed ? 'Maintenance data failed to load' : `${tickets.length} total workspace tickets`;
  const paidContributions = useMemo(
    () => contributions.filter((c) => c.status === 'RECORDED_PAID'),
    [contributions],
  );

  const totalCollected = scopedReport
    ? scopedReport.totalCollected
    : payments.length > 0
      ? payments.reduce((sum, p) => sum + (Number.isFinite(p.amount) ? p.amount : 0), 0)
      : paidContributions.reduce((acc, curr) => acc + curr.totalDue, 0);

  const monthlyDuesSummary = scopedReport?.financialCategories?.monthlyDues;
  const monthlyDuesPaid = monthlyDuesSummary
    ? Number(monthlyDuesSummary.paid)
    : contributions.filter((item) => item.category?.toUpperCase() === 'MONTHLY DUES').reduce((sum, item) => sum + (item.amountPaid ?? 0), 0);
  const monthlyDuesOutstanding = monthlyDuesSummary
    ? Number(monthlyDuesSummary.outstanding)
    : contributions.filter((item) => item.category?.toUpperCase() === 'MONTHLY DUES').reduce((sum, item) => sum + (item.remainingBalance ?? 0), 0);

  const totalExpenses = scopedReport
    ? scopedReport.totalExpenses
    : buildingExpenses.filter((expense) => ['MAINTENANCE', 'REPAIRS', 'CLEANING'].includes(expense.category.trim().toUpperCase())).reduce((sum, e) => sum + (Number.isFinite(e.amount) ? e.amount : 0), 0);

  const totalOutstanding = scopedReport
    ? scopedReport.totalOutstanding
    : contributions
        .filter((c) => c.status !== 'RECORDED_PAID')
        .reduce((sum, c) => sum + c.totalDue, 0);

  const occupiedUnits = useMemo(
    () => units.filter((unit) => unit.status === 'OCCUPIED').length,
    [units],
  );
  const occupancyRate = units.length > 0 ? Math.round((occupiedUnits / units.length) * 100) : 0;

  const monthlyFinanceData = useMemo(
    () => buildMonthlyFinanceSeries(buildingExpenses, payments),
    [buildingExpenses, payments],
  );
  const allocationData = useMemo(
    () => buildExpenseAllocationSeries(buildingExpenses, scopedReport?.categoryBreakdown),
    [buildingExpenses, scopedReport?.categoryBreakdown],
  );

  // Resident-scoped metrics
  const residentUnitNumbers = useMemo(
    () => getResidentUnitNumbers(units, currentUser?.id ?? '', members),
    [units, currentUser?.id, members],
  );
  const myContributions = useMemo(
    () => getResidentContributions(contributions, residentUnitNumbers),
    [contributions, residentUnitNumbers],
  );
  const myApartment = useMemo(
    () => units.find((unit) => unit.residentUserId === currentUser?.id) ?? null,
    [units, currentUser?.id],
  );
  const myPendingContributions = useMemo(
    () => myContributions.filter((c) => c.status !== 'RECORDED_PAID'),
    [myContributions],
  );
  const myPaidContributions = useMemo(
    () => myContributions.filter((c) => c.status === 'RECORDED_PAID'),
    [myContributions],
  );
  const myPendingTotal = useMemo(
    () => myPendingContributions.reduce((a, c) => a + c.totalDue, 0),
    [myPendingContributions],
  );
  const myPaidTotal = useMemo(
    () => myPaidContributions.reduce((a, c) => a + c.totalDue, 0),
    [myPaidContributions],
  );

  const activeInterventions = useMemo(
    () => interventions.filter((i) => i.status !== 'COMPLETED'),
    [interventions],
  );

  const roleLabel = isOwner
    ? 'Owner'
    : isManager
      ? 'Manager'
      : isResident
        ? 'Resident'
        : isProvider
          ? 'Provider'
          : 'Member';

  const hasAnyLoadedData =
    units.length > 0 ||
    contributions.length > 0 ||
    tickets.length > 0 ||
    meetings.length > 0 ||
    announcements.length > 0 ||
    interventions.length > 0;

  const isInitialLoading = isWorkspaceDataLoading && !hasAnyLoadedData;
  const relevantErrors = isProvider
    ? workspaceDataErrors.filter((err) => err.toLowerCase().includes('intervention'))
    : workspaceDataErrors;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-gradient-to-r from-[#234B3A] to-[#1c3c2e] text-white shadow-sm relative overflow-hidden">
        <div className="space-y-1.5 relative z-10">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#E7EFE8]" />
            <Badge variant="accent" size="sm">
              {roleLabel}
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {activeWorkspace?.name ?? 'Building Workspace'}
          </h1>
          <p className="text-xs text-[#E7EFE8]/80 max-w-xl">
            {isProvider
              ? `${activeInterventions.length} active interventions · ${interventions.length} total assigned`
              : isManagement
                ? `${units.length} Units · ${maintenanceLoadFailed ? 'Maintenance unavailable' : `${activeTickets.length} open tickets`} · Assembly voting ${meetings.some((m) => m.status === 'VOTING_OPEN') ? 'open' : 'closed'}`
                : `${activeWorkspace?.address || 'Address not provided'} · ${maintenanceLoadFailed ? 'Maintenance unavailable' : `${activeTickets.length} open maintenance tickets`} · ${announcements.length} announcements`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 relative z-10">
          {isProvider ? (
            <Button variant="accent" size="sm" onClick={() => navigate('/app/provider')}>
              Provider Operations
            </Button>
          ) : (
            <>
              {canAssignInterventions && (
                <Button variant="accent" size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => navigate('/app/buildings/maintenance')}>
                  Dispatch Ticket
                </Button>
              )}
              {canSubmitMaintenance && !canAssignInterventions && (
                <Button variant="accent" size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => navigate('/app/buildings/maintenance')}>
                  Submit Request
                </Button>
              )}
              {canViewMeetings && (
                <Button variant="secondary" size="sm" onClick={() => navigate('/app/buildings/meetings')}>
                  {canOrganizeMeetings ? 'Manage Meetings' : 'View Meetings'}
                </Button>
              )}
              {isResident && canViewContributions && (
                <Button variant="secondary" size="sm" onClick={() => navigate('/app/buildings/contributions')}>
                  My Dues
                </Button>
              )}
            </>
          )}
        </div>

        <div className="absolute -right-8 -bottom-12 w-48 h-48 rounded-full bg-white/5 pointer-events-none" />
      </div>

      {/* Loading & Error States */}
      {isInitialLoading && (
        <Card className="flex items-center gap-2.5 py-6 text-sm text-[#78847C] dark:text-[#B1BDB4]">
          <Loader2 className="w-4 h-4 animate-spin text-[#234B3A] dark:text-[#8FAF9A]" />
          <span>Loading building dashboard data…</span>
        </Card>
      )}

      {(relevantErrors.length > 0 || reportError) && (
        <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-red-200 dark:border-red-800/70 bg-red-50/60 dark:bg-red-950/20">
          <div className="flex items-start gap-2.5 text-sm text-red-700 dark:text-red-300">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Some building data could not be loaded.</p>
              <p className="text-xs opacity-90">{reportError || relevantErrors[0]}</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => void refreshBuildingData()}
          >
            Retry
          </Button>
        </Card>
      )}

      {/* ── PROVIDER: Only their assigned interventions ── */}
      {isProvider && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              title="Assigned Interventions"
              value={interventions.length}
              subtitle="Scoped to this building"
              icon={<Wrench className="w-5 h-5" />}
            />
            <StatCard
              title="Active Work Orders"
              value={activeInterventions.length}
              subtitle="In progress or scheduled"
              icon={<AlertTriangle className="w-5 h-5" />}
            />
            <StatCard
              title="Completed Interventions"
              value={interventions.length - activeInterventions.length}
              subtitle="Finished tasks"
              icon={<CheckCircle2 className="w-5 h-5" />}
            />
          </div>

          <Card padding="none" className="overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wrench className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Assigned Interventions</h2>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/app/provider')}
                icon={<ArrowRight className="w-3.5 h-3.5" />}
                iconPosition="right"
              >
                Open Provider Portal
              </Button>
            </div>
            <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
              {interventions.length === 0 ? (
                <p className="p-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">
                  No interventions are currently assigned to you in this building.
                </p>
              ) : (
                interventions.map((intervention) => (
                  <div key={intervention.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0] truncate">
                        {intervention.maintenanceRequest?.title || intervention.instructions || 'Maintenance Intervention'}
                      </p>
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
                        {intervention.maintenanceRequest?.location || 'Common Area'}
                        {intervention.plannedDate ? ` · Planned: ${intervention.plannedDate}` : ''}
                      </p>
                    </div>
                    <Badge variant={intervention.status === 'COMPLETED' ? 'success' : 'warning'} size="sm">
                      {intervention.status.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {/* ── OWNER / MANAGER: Full building management view ── */}
      {!isProvider && isManagement && (
        <>
          {/* KPI Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Common Dues Collected"
              value={`TND ${monthlyDuesPaid.toLocaleString()}`}
              subtitle={
                scopedReport
                  ? `TND ${monthlyDuesOutstanding.toLocaleString()} monthly dues outstanding`
                  : 'Monthly dues only'
              }
              icon={<Receipt className="w-5 h-5" />}
            />
            <StatCard
              title="Shared Operating Expenses"
              value={`TND ${totalExpenses.toLocaleString()}`}
              subtitle={`TND ${totalOutstanding.toLocaleString()} total outstanding bills`}
              icon={<TrendingUp className="w-5 h-5" />}
            />
            <StatCard
              title="Active Maintenance Tickets"
              value={activeTicketCount}
              subtitle={activeTicketSubtitle}
              icon={<Wrench className="w-5 h-5" />}
            />
            <StatCard
              title="Building Occupancy"
              value={units.length ? `${occupancyRate}%` : '0%'}
              subtitle={units.length ? `${occupiedUnits} of ${units.length} units occupied` : 'No units registered yet'}
              icon={<Building className="w-5 h-5" />}
            />
          </div>

          {scopedReport?.financialCategories && (
            <Card className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Building Financial Categories</h2>
                  <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Rent, individual utilities, and shared expenses stay separate.</p>
                </div>
                {scopedReport.unitBalances && <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                  {scopedReport.unitBalances.filter((unit) => !unit.hasOutstanding).length} apartments settled · {scopedReport.unitBalances.filter((unit) => unit.hasOutstanding).length} with outstanding balances
                </p>}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
                {([
                  ['rent', 'Rent'],
                  ['water', 'Water'],
                  ['electricity', 'Electricity'],
                  ['shared', 'Shared expenses'],
                  ['monthlyDues', 'Monthly building dues'],
                ] as const).map(([key, label]) => {
                  const summary = scopedReport.financialCategories?.[key];
                  return <div key={key} className="rounded-xl border border-[#E3EAE4] dark:border-[#354A3D] p-4 space-y-1">
                    <h3 className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">{label}</h3>
                    <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Billed TND {Number(summary?.billed ?? 0).toFixed(2)}</p>
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">Paid TND {Number(summary?.paid ?? 0).toFixed(2)}</p>
                    <p className="text-xs text-amber-700 dark:text-amber-400">Outstanding TND {Number(summary?.outstanding ?? 0).toFixed(2)}</p>
                  </div>;
                })}
              </div>
            </Card>
          )}

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[#E3EAE4] dark:border-[#354A3D]">
                <div>
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Expenses & Financial Trajectory</h2>
                  <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                    Monthly building expenses compared against recorded contribution payments.
                  </p>
                </div>
                {canViewReports && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate('/app/buildings/reports')}
                    icon={<ArrowRight className="w-3.5 h-3.5" />}
                    iconPosition="right"
                  >
                    Financial Reports
                  </Button>
                )}
              </div>
              <div className="pt-2">
                {monthlyFinanceData.length > 0 ? (
                  <BarChart
                    data={monthlyFinanceData}
                    primaryLabel="Expenses"
                    secondaryLabel="Payments Collected"
                    currencyPrefix="TND "
                  />
                ) : (
                  <p className="py-12 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">
                    No monthly expenses or payments recorded yet.
                  </p>
                )}
              </div>
            </Card>

            <Card className="space-y-4">
              <div className="pb-2 border-b border-[#E3EAE4] dark:border-[#354A3D]">
                <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Expense Allocation</h2>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Distribution across building expense categories.</p>
              </div>
              <div className="pt-2 flex justify-center">
                {allocationData.length > 0 ? (
                  <DonutChart
                    data={allocationData}
                    centerLabel="Total"
                    centerValue={`TND ${Math.round(totalExpenses).toLocaleString()}`}
                    currencyPrefix="TND "
                  />
                ) : (
                  <p className="py-12 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">
                    No categorized expenses recorded yet.
                  </p>
                )}
              </div>
            </Card>
          </div>

          {/* Bottom Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Assembly Voting */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Vote className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Upcoming Meetings & Assembly Voting</h2>
                </div>
                {canViewMeetings && (
                  <Button variant="ghost" size="sm" onClick={() => navigate('/app/buildings/meetings')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                    All Sessions
                  </Button>
                )}
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {meetings.length === 0 ? (
                  <p className="p-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">
                    No assembly meetings scheduled yet.
                  </p>
                ) : (
                  meetings.slice(0, 5).map((meeting) => (
                    <div key={meeting.id} className="p-4 space-y-2 hover:bg-black/[0.01] dark:hover:bg-white/[0.01]">
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">{meeting.title}</h3>
                          <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-0.5">{meeting.date} · {meeting.location}</p>
                        </div>
                        <Badge variant={meeting.status === 'VOTING_OPEN' ? 'success' : 'neutral'} size="sm" dot>
                          {meeting.status.replace('_', ' ')}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 text-xs pt-1">
                        <span className="font-semibold text-[#234B3A] dark:text-[#8FAF9A]">Quorum: {meeting.quorumPercentage}% Achieved</span>
                        <span>·</span>
                        <span className="text-[#78847C] dark:text-[#B1BDB4]">{meeting.agendaItems.length} Agenda Items</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>

            {/* Priority Maintenance */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Priority Maintenance Dispatch</h2>
                </div>
                {canViewMaintenance && (
                  <Button variant="ghost" size="sm" onClick={() => navigate('/app/buildings/maintenance')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                    Dispatch Center
                  </Button>
                )}
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {tickets.length === 0 ? maintenanceLoadFailed ? (
                  <div className="p-6 text-center text-sm text-red-700 dark:text-red-300"><p>Maintenance tickets could not be loaded.</p><Button className="mt-3" variant="outline" size="sm" onClick={() => void refreshBuildingData()}>Retry maintenance</Button></div>
                ) : maintenanceIsLoading ? (
                  <p role="status" className="p-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">Loading maintenance tickets…</p>
                ) : (
                  <p className="p-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">
                    No maintenance tickets have been submitted for this building.
                  </p>
                ) : (
                  tickets.slice(0, 5).map((tkt) => (
                    <div key={tkt.id} className="p-4 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#234B3A] dark:text-[#8FAF9A]">{tkt.ticketNumber}</span>
                          <Badge variant={tkt.priority === 'HIGH' || tkt.priority === 'CRITICAL' ? 'danger' : 'neutral'} size="sm">{tkt.priority}</Badge>
                        </div>
                        <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0] truncate mt-0.5">{tkt.title}</p>
                        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                          {tkt.location || 'Common Area'}
                          {tkt.assignedProviderName ? ` · Provider: ${tkt.assignedProviderName}` : ''}
                        </p>
                      </div>
                      <Badge variant={tkt.status === 'COMPLETED' ? 'success' : 'warning'} size="sm">{tkt.status}</Badge>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </>
      )}

      {/* ── RESIDENT / NON-MANAGEMENT MEMBER VIEW ── */}
      {!isProvider && !isManagement && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            {isResident && <StatCard
              title="My Apartment Rent"
              value={myApartment?.monthlyRent == null ? 'Not defined' : `TND ${myApartment.monthlyRent.toFixed(2)}`}
              subtitle={myApartment ? `Apartment ${myApartment.unitNumber} · Monthly rent` : 'No active apartment linked'}
              icon={<Home className="w-5 h-5" />}
            />}
            {isResident && <StatCard
              title="My Latest Monthly Dues"
              value={myApartment?.currentMonthlyDues == null ? 'Not defined' : `TND ${myApartment.currentMonthlyDues.toFixed(2)}`}
              subtitle="Variable share of shared expenses"
              icon={<Receipt className="w-5 h-5" />}
            />}
            <StatCard
              title="My Pending Dues"
              value={`TND ${myPendingTotal.toLocaleString()}`}
              subtitle={
                residentUnitNumbers.size > 0
                  ? `${myPendingContributions.length} unpaid assessments`
                  : 'No unit assigned to your profile'
              }
              icon={<Receipt className="w-5 h-5" />}
            />
            <StatCard
              title="My Paid Contributions"
              value={`TND ${myPaidTotal.toLocaleString()}`}
              subtitle={`${myPaidContributions.length} recorded payments`}
              icon={<CheckCircle2 className="w-5 h-5" />}
            />
            <StatCard
              title="Open Maintenance"
              value={activeTicketCount}
              subtitle={maintenanceLoadFailed ? 'Maintenance data failed to load' : `${tickets.length} total building tickets`}
              icon={<Wrench className="w-5 h-5" />}
            />
            <StatCard
              title="Announcements & Meetings"
              value={announcements.length}
              subtitle={`${meetings.length} assembly meetings`}
              icon={<Bell className="w-5 h-5" />}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* My Dues */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">My Unit Assessments & Dues</h2>
                </div>
                {canViewContributions && (
                  <Button variant="ghost" size="sm" onClick={() => navigate('/app/buildings/contributions')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                    View All
                  </Button>
                )}
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {myContributions.length === 0 ? (
                  <p className="p-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">
                    {residentUnitNumbers.size > 0
                      ? 'No common dues assessments recorded for your unit yet.'
                      : 'No unit is currently linked to your resident account.'}
                  </p>
                ) : (
                  myContributions.slice(0, 5).map((item) => (
                    <div key={item.id} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                          Unit {item.unitNumber ?? '—'} {item.period ? `· ${item.period}` : ''}
                        </p>
                        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                          {item.category === 'RENT' ? 'Monthly Rent' : item.category?.toUpperCase() === 'MONTHLY DUES' ? 'Monthly Building Dues' : (item.category ?? 'Apartment bill').replace(/_/g, ' ')}
                          {item.recordedDate ? ` · Recorded ${item.recordedDate}` : ' · Assessment due'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">
                          TND {item.totalDue.toLocaleString()}
                        </span>
                        <span className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">Paid TND {(item.amountPaid ?? 0).toFixed(2)} · Remaining TND {(item.remainingBalance ?? 0).toFixed(2)}</span>
                        <Badge variant={item.status === 'RECORDED_PAID' ? 'success' : 'warning'} size="sm">
                          {item.status === 'RECORDED_PAID' ? 'PAID' : item.status}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>

            {/* Building Announcements */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Building Announcements</h2>
                </div>
                {canViewMeetings && (
                  <Button variant="ghost" size="sm" onClick={() => navigate('/app/buildings/announcements')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                    Notice Board
                  </Button>
                )}
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {announcements.length === 0 ? (
                  <p className="p-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">
                    No building announcements posted yet.
                  </p>
                ) : (
                  announcements.slice(0, 5).map((ann) => (
                    <div key={ann.id} className="p-4 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0] truncate">{ann.title}</h3>
                        {ann.pinned && <Badge variant="accent" size="sm">Pinned</Badge>}
                      </div>
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] line-clamp-2">{ann.content}</p>
                    </div>
                  ))
                )}
              </div>
            </Card>

            {/* Upcoming Meetings */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Vote className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Assembly Meetings & Voting</h2>
                </div>
                {canViewMeetings && (
                  <Button variant="ghost" size="sm" onClick={() => navigate('/app/buildings/meetings')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                    All Sessions
                  </Button>
                )}
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {meetings.length === 0 ? (
                  <p className="p-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">
                    No assembly meetings scheduled.
                  </p>
                ) : (
                  meetings.slice(0, 4).map((meeting) => (
                    <div key={meeting.id} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">{meeting.title}</h3>
                        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-0.5">{meeting.date} · {meeting.location}</p>
                      </div>
                      <Badge variant={meeting.status === 'VOTING_OPEN' ? 'success' : 'neutral'} size="sm" dot>
                        {meeting.status.replace('_', ' ')}
                      </Badge>
                    </div>
                  ))
                )}
              </div>
            </Card>

            {/* Maintenance Requests */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Maintenance Tickets</h2>
                </div>
                {canViewMaintenance && (
                  <Button variant="ghost" size="sm" onClick={() => navigate('/app/buildings/maintenance')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                    Maintenance
                  </Button>
                )}
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {tickets.length === 0 ? maintenanceLoadFailed ? (
                  <div className="p-6 text-center text-sm text-red-700 dark:text-red-300"><p>Maintenance tickets could not be loaded.</p><Button className="mt-3" variant="outline" size="sm" onClick={() => void refreshBuildingData()}>Retry maintenance</Button></div>
                ) : maintenanceIsLoading ? (
                  <p role="status" className="p-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">Loading maintenance tickets…</p>
                ) : (
                  <p className="p-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">
                    No maintenance tickets in this building.
                  </p>
                ) : (
                  tickets.slice(0, 4).map((tkt) => (
                    <div key={tkt.id} className="p-4 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0] truncate">{tkt.title}</p>
                        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">{tkt.location || 'Common Area'}</p>
                      </div>
                      <Badge variant={tkt.status === 'COMPLETED' ? 'success' : 'warning'} size="sm">{tkt.status}</Badge>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
