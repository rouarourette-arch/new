import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Building,
  Users,
  Wrench,
  Receipt,
  Vote,
  ArrowRight,
  Plus,
  CheckCircle2,
  TrendingUp,
  FileText,
  DollarSign,
  Home,
  Bell,
  FileSpreadsheet,
  AlertTriangle,
  Calendar,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { StatCard } from '../../components/ui/StatCard';
import { BarChart } from '../../components/charts/BarChart';
import { DonutChart } from '../../components/charts/DonutChart';
import { useData } from '../../contexts/DataContext';

export const BuildingsDashboardPage: React.FC = () => {
  const {
    currentUser,
    activeWorkspace,
    buildings,
    units,
    contributions,
    tickets,
    announcements,
    meetings,
    members,
  } = useData();
  const navigate = useNavigate();

  const role = activeWorkspace?.role ?? 'MEMBER';
  const isOwner = role === 'WORKSPACE_OWNER';
  const isManager = role === 'WORKSPACE_MANAGER';
  const isResident = role === 'RESIDENT';
  const canManage = activeWorkspace?.permissions?.includes('workspace:edit') === true;
  const canSubmitMaintenance = activeWorkspace?.permissions?.includes('maintenance:submit') === true;
  const canAssignInterventions = activeWorkspace?.permissions?.includes('interventions:assign') === true;
  const canOrganizeMeetings = activeWorkspace?.permissions?.includes('meetings:organize') === true;
  const canViewReports = activeWorkspace?.permissions?.includes('reports:export') === true;

  const activeTickets = tickets.filter((t) => t.status !== 'COMPLETED');
  const paidContributions = contributions.filter((c) => c.status === 'RECORDED_PAID');
  const totalCollected = paidContributions.reduce((acc, curr) => acc + curr.totalDue, 0);

  // For resident: personal contribution
  const myMember = members.find((m) => m.userId === currentUser.id);
  const myContributions = contributions.filter((c) => myMember && c.unitNumber === myMember.unitOrRoom);
  const myPendingContributions = myContributions.filter((c) => c.status !== 'RECORDED_PAID');
  const myPendingTotal = myPendingContributions.reduce((a, c) => a + c.totalDue, 0);

  const occupiedUnits = units.filter((unit) => unit.status === 'OCCUPIED').length;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-gradient-to-r from-[#234B3A] to-[#1c3c2e] text-white shadow-sm relative overflow-hidden">
        <div className="space-y-1.5 relative z-10">
          <div className="flex items-center gap-2">
            <span className="text-xl">ðŸ¢</span>
            <Badge variant="accent" size="sm">
              {isOwner ? 'Owner' : isManager ? 'Manager' : isResident ? 'Resident' : role === 'ROOMMATE' ? 'Roommate' : 'Member'}
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {activeWorkspace?.name}
          </h1>
          <p className="text-xs text-[#E7EFE8]/80 max-w-xl">
            {canManage
              ? `${units?.length} Units Â· ${activeTickets?.length} open tickets Â· Assembly voting ${meetings?.some(m => m?.status === 'VOTING_OPEN') ? 'open' : 'closed'}`
              : `${activeWorkspace?.address || "Address not provided"} | ${activeTickets.length} open maintenance tickets | ${announcements.length} announcements`
            }
          </p>
        </div>

        <div className="flex items-center gap-2.5 relative z-10">
          {canAssignInterventions && (
            <Button variant="accent" size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => navigate('/app/buildings/maintenance')}>
              Dispatch Ticket
            </Button>
          )}
          {canSubmitMaintenance && (
            <Button variant="accent" size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => navigate('/app/buildings/maintenance')}>
              Submit Request
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => navigate('/app/buildings/meetings')}>
            {canOrganizeMeetings ? 'Manage Meetings' : 'View Meetings'}
          </Button>
        </div>

        <div className="absolute -right-8 -bottom-12 w-48 h-48 rounded-full bg-white/5 pointer-events-none" />
      </div>

      {/* â”€â”€ PROVIDER: Only their assigned interventions â”€â”€ */}
      {/* â”€â”€ OWNER / MANAGER: Full building management view â”€â”€ */}
      {canManage && (
        <>
          {/* KPI Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard title="Common Dues Recorded" value={`$${totalCollected.toLocaleString()}`} subtitle="Recorded paid contributions" icon={<Receipt className="w-5 h-5" />} />
            <StatCard title="Active Maintenance Tickets" value={activeTickets.length} subtitle="Based on workspace tickets" icon={<Wrench className="w-5 h-5" />} />
            <StatCard title="Building Occupancy" value={units.length ? `${Math.round((occupiedUnits / units.length) * 100)}%` : 'Unavailable'} subtitle={units.length ? `${occupiedUnits} of ${units.length} units occupied` : 'No unit data available'} icon={<Building className="w-5 h-5" />} />
            <StatCard title="Operating Capital Fund" value="Unavailable" subtitle="No verified capital forecast endpoint" icon={<TrendingUp className="w-5 h-5" />} />
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[#E3EAE4] dark:border-[#354A3D]">
                <div>
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Expenses & Financial Trajectory</h2>
                  <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Monthly history and approved budget are not available from the current data contract.</p>
                </div>
                {canViewReports && (
                  <Button variant="ghost" size="sm" onClick={() => navigate('/app/buildings/reports')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                    Financial Reports
                  </Button>
                )}
              </div>
              <div className="pt-2">
                <p className="py-12 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">Financial history is unavailable.</p>
              </div>
            </Card>

            <Card className="space-y-4">
              <div className="pb-2 border-b border-[#E3EAE4] dark:border-[#354A3D]">
                <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Expense Allocation</h2>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Expense allocation is unavailable from the current data contract.</p>
              </div>
              <div className="pt-2 flex justify-center">
                <p className="py-12 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">No allocation data available.</p>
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
                <Button variant="ghost" size="sm" onClick={() => navigate('/app/buildings/meetings')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                  All Sessions
                </Button>
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {meetings.map((meeting) => (
                  <div key={meeting.id} className="p-4 space-y-2 hover:bg-black/[0.01] dark:hover:bg-white/[0.01]">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">{meeting.title}</h3>
                        <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-0.5">{meeting.date} Â· {meeting.location}</p>
                      </div>
                      <Badge variant={meeting.status === 'VOTING_OPEN' ? 'success' : 'neutral'} size="sm" dot>
                        {meeting.status.replace('_', ' ')}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 text-xs pt-1">
                      <span className="font-semibold text-[#234B3A] dark:text-[#8FAF9A]">Quorum: {meeting.quorumPercentage}% Achieved</span>
                      <span>Â·</span>
                      <span className="text-[#78847C] dark:text-[#B1BDB4]">{meeting.agendaItems.length} Agenda Items</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Priority Maintenance */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Priority Maintenance Dispatch</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/app/buildings/maintenance')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                  Dispatch Center
                </Button>
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {tickets.map((tkt) => (
                  <div key={tkt.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#234B3A] dark:text-[#8FAF9A]">{tkt.ticketNumber}</span>
                        <Badge variant={tkt.priority === 'HIGH' || tkt.priority === 'CRITICAL' ? 'danger' : 'neutral'} size="sm">{tkt.priority}</Badge>
                      </div>
                      <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0] truncate mt-0.5">{tkt.title}</p>
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">{tkt.location} Â· Provider: {tkt.assignedProviderName}</p>
                    </div>
                    <Badge variant={tkt.status === 'COMPLETED' ? 'success' : 'warning'} size="sm">{tkt.status}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
