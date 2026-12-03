import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  Lock,
  Server,
  ShieldCheck,
  Users,
  Building2,
  Home,
  Layers,
  ArrowRight,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { StatCard } from '../../components/ui/StatCard';
import { useData } from '../../contexts/DataContext';
import { adminService } from '../../services/adminService';

export const AdminMonitoringPage: React.FC = () => {
  const { platformUsers, tenants, auditLogs } = useData();
  const navigate = useNavigate();
  const [stats, setStats] = React.useState<Record<string, unknown> | null>(null);
  const [statsError, setStatsError] = React.useState(false);
  React.useEffect(() => {
    let cancelled = false;
    adminService.getStats().then((value) => { if (!cancelled) setStats(value); }).catch(() => { if (!cancelled) setStatsError(true); });
    return () => { cancelled = true; };
  }, []);
  const statsUsers = stats?.users && typeof stats.users === 'object' ? stats.users as Record<string, unknown> : null;
  const statsWorkspaces = stats?.workspaces && typeof stats.workspaces === 'object' ? stats.workspaces as Record<string, unknown> : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Platform System Monitoring Console
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Fleet runtime health, platform statistics, and administrative audit telemetry
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={statsError ? 'warning' : 'neutral'} size="md" dot>
            {statsError ? 'Monitoring unavailable' : stats ? 'Live platform status' : 'Loading platform status'}
          </Badge>
        </div>
      </div>

      {/* Platform Level Statistics KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Platform Users"
          value={String(statsUsers?.total ?? 'Unavailable')}
          subtitle="Across all workspace partitions"
          icon={<Users className="w-5 h-5" />}
        />
        <StatCard
          title="Total Workspaces"
          value={String(statsWorkspaces?.total ?? 'Unavailable')}
          subtitle="Platform workspace count"
          icon={<Layers className="w-5 h-5" />}
        />
        <StatCard
          title="Living Communities"
          value={String(statsWorkspaces?.households ?? 'Unavailable')}
          subtitle="Active shared households"
          icon={<Home className="w-5 h-5" />}
        />
        <StatCard
          title="Buildings & Condos"
          value={String(statsWorkspaces?.buildings ?? 'Unavailable')}
          subtitle="Residential associations"
          icon={<Building2 className="w-5 h-5" />}
        />
      </div>

      {/* Second KPI Row: Infrastructure Health */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Fleet SLA Uptime"
          value="Unavailable"
          subtitle="Backend uptime telemetry is not available."
          icon={<Layers className="w-5 h-5" />}
        />
        <StatCard
          title="Avg Query Latency"
          value="Unavailable"
          subtitle="Backend latency telemetry is not available."
          icon={<Layers className="w-5 h-5" />}
        />
        <StatCard
          title="Active Multi-Tenants"
          value={String(statsWorkspaces?.active ?? 'Unavailable')}
          subtitle="Active workspaces"
          icon={<Layers className="w-5 h-5" />}
        />
        <StatCard
          title="Security Perimeter"
          value="Unavailable"
          subtitle="Backend security status is not part of this metrics contract."
          icon={<ShieldCheck className="w-5 h-5" />}
        />
      </div>

      {/* Realtime Telemetry Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-[#E3EAE4] dark:border-[#354A3D]">
            <div>
              <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                API & Query Round-Trip Latency (ms)
              </h2>
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                Latency telemetry is not included in the verified admin metrics response.
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
              Unavailable
            </span>
          </div>

          <div className="pt-2">
            <p className="py-12 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">No latency telemetry is available.</p>
          </div>
        </Card>

        <Card className="space-y-4">
          <div className="pb-2 border-b border-[#E3EAE4] dark:border-[#354A3D]">
            <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
              Administrative Navigation
            </h2>
            <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
              Platform control consoles
            </p>
          </div>

          <div className="space-y-2">
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-between"
              onClick={() => navigate('/app/admin/users')}
              icon={<Users className="w-4 h-4" />}
            >
              <span>Global User Directory</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#78847C]" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-between"
              onClick={() => navigate('/app/admin/tenants')}
              icon={<Server className="w-4 h-4" />}
            >
              <span>Tenant Fleet Manager</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#78847C]" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-between"
              onClick={() => navigate('/app/audit-logs')}
              icon={<Lock className="w-4 h-4" />}
            >
              <span>Audit & Forensic Logs</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#78847C]" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-between"
              onClick={() => navigate('/app/workspaces')}
              icon={<Layers className="w-4 h-4" />}
            >
              <span>All Workspaces Hub</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#78847C]" />
            </Button>
          </div>
        </Card>
      </div>

      {/* Platform Activity / Recent Audit Logs */}
      <Card padding="none" className="overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#234B3A] dark:text-[#8FAF9A]" />
            <h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
              Recent Platform Security & Management Activity
            </h2>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/app/audit-logs')}
            icon={<ArrowRight className="w-3.5 h-3.5" />}
            iconPosition="right"
          >
            All Logs
          </Button>
        </div>

        <div className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
          {auditLogs.slice(0, 5).map((log) => (
            <div key={log.id} className="p-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0] truncate">
                  {log.action.replace(/_/g, ' ')}
                </p>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                  {log.actorName} ({log.actorEmail}) · {log.details}
                </p>
              </div>
              <div className="text-right shrink-0">
                <Badge variant={log.status === 'SUCCESS' ? 'success' : 'danger'} size="sm">
                  {log.status}
                </Badge>
                <p className="text-[10px] text-[#78847C] dark:text-[#B1BDB4] mt-1 font-mono">
                  {log.timestamp}
                </p>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
