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
import { UserRole } from '../../types';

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

  const role = (activeWorkspace?.role || currentUser.role) as UserRole;
  const isOwner = role === 'WORKSPACE_OWNER';
  const isManager = role === 'WORKSPACE_MANAGER';
  const isResident = role === 'RESIDENT';
  const isProvider = role === 'PROVIDER';
  const canManage = isOwner || isManager;

  const activeTickets = tickets.filter((t) => t.status !== 'COMPLETED');
  const paidContributions = contributions.filter((c) => c.status === 'RECORDED_PAID');
  const totalCollected = paidContributions.reduce((acc, curr) => acc + curr.totalDue, 0);

  // For resident: personal contribution
  const myMember = members.find((m) => m.email === currentUser.email) || members[0];
  const myContributions = contributions.filter((c) => myMember && c.unitNumber === myMember.unitOrRoom);
  const myPendingContributions = myContributions.filter((c) => c.status !== 'RECORDED_PAID');
  const myPendingTotal = myPendingContributions.reduce((a, c) => a + c.totalDue, 0);

  // For provider: only their assigned tickets
  const myTickets = tickets.filter(
    (t) => t.assignedProviderName && currentUser.name && t.assignedProviderName.toLowerCase().includes(currentUser.name.split(' ')[0].toLowerCase())
  );

  const trajectoryData = [
    { label: 'Jul', value: 13800, secondaryValue: 14000 },
    { label: 'Aug', value: 14100, secondaryValue: 14000 },
    { label: 'Sep', value: 14250, secondaryValue: 14500 },
    { label: 'Oct', value: 14600, secondaryValue: 14500 },
    { label: 'Nov (Mtd)', value: totalCollected, secondaryValue: 15200 },
  ];

  const allocationData = [
    { label: 'Capital Improvement Fund', value: 5400, color: '#234B3A' },
    { label: 'Elevator & Mechanical', value: 3850, color: '#8FAF9A' },
    { label: 'Common Utilities', value: 2900, color: '#D9A66F' },
    { label: 'Grounds & Sanitation', value: 1450, color: '#476553' },
    { label: 'Building Insurance', value: 1600, color: '#A9C5AF' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-gradient-to-r from-[#234B3A] to-[#1c3c2e] text-white shadow-sm relative overflow-hidden">
        <div className="space-y-1.5 relative z-10">
          <div className="flex items-center gap-2">
            <span className="text-xl">🏢</span>
            <Badge variant="accent" size="sm">
              {isOwner ? 'Owner' : isManager ? 'Manager' : isResident ? 'Resident' : 'Service Provider'}
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {activeWorkspace.name}
          </h1>
          <p className="text-xs text-[#E7EFE8]/80 max-w-xl">
            {canManage
              ? `${units.length} Units · ${activeTickets.length} open tickets · Assembly voting ${meetings.some(m => m.status === 'VOTING_OPEN') ? 'open' : 'closed'}`
              : isProvider
              ? `${myTickets.length} intervention${myTickets.length !== 1 ? 's' : ''} assigned to you`
              : `${activeWorkspace.address} · ${activeTickets.length} open maintenance tickets · ${announcements.length} announcements`
            }
          </p>
        </div>

        <div className="flex items-center gap-2.5 relative z-10">
          {canManage && (
            <Button variant="accent" size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => navigate('/buildings/maintenance')}>
              Dispatch Ticket
            </Button>
          )}
          {isResident && (
            <Button variant="accent" size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => navigate('/buildings/maintenance')}>
              Submit Request
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => navigate('/buildings/meetings')}>
            {canManage ? 'Assembly Voting' : 'View Meetings'}
          </Button>
        </div>

        <div className="absolute -right-8 -bottom-12 w-48 h-48 rounded-full bg-white/5 pointer-events-none" />
      </div>

      {/* ── PROVIDER: Only their assigned interventions ── */}
      {isProvider && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">My Assigned Interventions</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard title="Assigned Tickets" value={myTickets.length} subtitle="Your active interventions" icon={<Wrench className="w-5 h-5" />} />
            <StatCard title="In Progress" value={myTickets.filter(t => t.status === 'IN_PROGRESS').length} subtitle="Currently working on" icon={<AlertTriangle className="w-5 h-5" />} />
            <StatCard title="Completed" value={myTickets.filter(t => t.status === 'COMPLETED').length} subtitle="Finished interventions" icon={<CheckCircle2 className="w-5 h-5" />} />
          </div>
          <Card padding="none" className="overflow-hidden">
            <div className="p-4 border-b border-[#E3EAE4] dark:border-[#354A3D]">
              <h3 className="font-bold text-[#202B25] dark:text-[#F1F4F0]">My Intervention Queue</h3>
            </div>
            <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
              {myTickets.length === 0 ? (
                <p className="p-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">No interventions currently assigned to you.</p>
              ) : myTickets.map((tkt) => (
                <div key={tkt.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono text-xs font-bold text-[#234B3A] dark:text-[#8FAF9A]">{tkt.ticketNumber}</span>
                      <Badge variant={tkt.priority === 'HIGH' || tkt.priority === 'CRITICAL' ? 'danger' : 'neutral'} size="sm">{tkt.priority}</Badge>
                    </div>
                    <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0] truncate">{tkt.title}</p>
                    <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">{tkt.location} · {tkt.createdAt}</p>
                  </div>
                  <Badge variant={tkt.status === 'COMPLETED' ? 'success' : 'warning'} size="sm">{tkt.status}</Badge>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* ── RESIDENT: Personal building view ── */}
      {isResident && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard title="My Pending Contributions" value={`$${myPendingTotal.toFixed(2)}`} subtitle={`${myPendingContributions.length} unpaid`} icon={<Receipt className="w-5 h-5" />} />
            <StatCard title="Open Maintenance" value={activeTickets.length} subtitle="Building-wide tickets" icon={<Wrench className="w-5 h-5" />} />
            <StatCard title="Announcements" value={announcements.length} subtitle="From management" icon={<Bell className="w-5 h-5" />} />
            <StatCard title="Upcoming Meetings" value={meetings.filter(m => m.status !== 'CONCLUDED').length} subtitle="Open for voting" icon={<Vote className="w-5 h-5" />} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* My Contributions */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">My Contributions</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/buildings/contributions')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                  View All
                </Button>
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {contributions.slice(0, 4).map((c) => (
                  <div key={c.id} className="p-4 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">{c.period}</p>
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Common dues</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">${c.totalDue.toFixed(2)}</p>
                      <Badge variant={c.status === 'RECORDED_PAID' ? 'success' : 'warning'} size="sm">
                        {c.status === 'RECORDED_PAID' ? 'Paid' : 'Pending'}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Announcements */}
            <Card padding="none" className="overflow-hidden">
              <div className="p-4 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Building Announcements</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/buildings/announcements')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                  All
                </Button>
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {announcements.slice(0, 4).map((anc) => (
                  <div key={anc.id} className="p-4">
                    <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">{anc.title}</p>
                    <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-0.5">{anc.date} · {anc.category}</p>
                  </div>
                ))}
                {announcements.length === 0 && (
                  <p className="p-4 text-sm text-[#78847C] dark:text-[#B1BDB4] text-center">No announcements yet.</p>
                )}
              </div>
            </Card>

            {/* Maintenance tickets — resident can see but not manage */}
            <Card padding="none" className="overflow-hidden lg:col-span-2">
              <div className="p-4 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Maintenance Requests</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/buildings/maintenance')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                  View & Submit
                </Button>
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {tickets.slice(0, 4).map((tkt) => (
                  <div key={tkt.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="font-mono text-xs font-bold text-[#234B3A] dark:text-[#8FAF9A]">{tkt.ticketNumber}</span>
                        <Badge variant={tkt.priority === 'HIGH' || tkt.priority === 'CRITICAL' ? 'danger' : 'neutral'} size="sm">{tkt.priority}</Badge>
                      </div>
                      <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0] truncate">{tkt.title}</p>
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">{tkt.location}</p>
                    </div>
                    <Badge variant={tkt.status === 'COMPLETED' ? 'success' : 'warning'} size="sm">{tkt.status}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}

      {/* ── OWNER / MANAGER: Full building management view ── */}
      {canManage && (
        <>
          {/* KPI Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard title="Common Dues Recorded" value={`$${totalCollected.toLocaleString()}`} change="+4.2%" changeType="positive" subtitle="November 2026 collection" icon={<Receipt className="w-5 h-5" />} />
            <StatCard title="Active Maintenance Tickets" value={activeTickets.length} subtitle="1 High Priority (Elevator)" icon={<Wrench className="w-5 h-5" />} />
            <StatCard title="Building Occupancy" value="96%" subtitle={`${units.length > 0 ? units.length - 1 : 23} of ${units.length || 24} units occupied`} icon={<Building className="w-5 h-5" />} />
            <StatCard title="Operating Capital Fund" value="$184,500" change="+2.5%" changeType="positive" subtitle="5-year capital forecast" icon={<TrendingUp className="w-5 h-5" />} />
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[#E3EAE4] dark:border-[#354A3D]">
                <div>
                  <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Expenses & Financial Trajectory</h2>
                  <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Monthly common assessments collected vs approved operating baseline</p>
                </div>
                {isOwner && (
                  <Button variant="ghost" size="sm" onClick={() => navigate('/buildings/reports')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                    Financial Reports
                  </Button>
                )}
              </div>
              <div className="pt-2">
                <BarChart data={trajectoryData} height={200} primaryLabel="Actual Assessment" secondaryLabel="Approved Budget" />
              </div>
            </Card>

            <Card className="space-y-4">
              <div className="pb-2 border-b border-[#E3EAE4] dark:border-[#354A3D]">
                <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Expense Allocation</h2>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Common funds breakdown</p>
              </div>
              <div className="pt-2 flex justify-center">
                <DonutChart data={allocationData} centerValue="$15,200" centerLabel="Monthly Operating" size={170} />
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
                <Button variant="ghost" size="sm" onClick={() => navigate('/buildings/meetings')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
                  All Sessions
                </Button>
              </div>
              <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                {meetings.map((meeting) => (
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
                <Button variant="ghost" size="sm" onClick={() => navigate('/buildings/maintenance')} icon={<ArrowRight className="w-3.5 h-3.5" />} iconPosition="right">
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
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">{tkt.location} · Provider: {tkt.assignedProviderName}</p>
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
