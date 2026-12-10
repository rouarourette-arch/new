import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Filter,
  ShieldCheck,
  AlertTriangle,
  XCircle,
  FileText,
  Download,
  Calendar,
  Layers,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { workspaceService, type WorkspaceAuditRecord } from '../../services/workspaceService';

export const AuditLogsPage: React.FC = () => {
  const { auditLogs, currentUser, activeWorkspace } = useData();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [workspaceLogs, setWorkspaceLogs] = useState<WorkspaceAuditRecord[]>([]);
  const [workspaceLogsLoading, setWorkspaceLogsLoading] = useState(false);
  const [workspaceLogsError, setWorkspaceLogsError] = useState<string | null>(null);
  const [workspaceLogsHasMore, setWorkspaceLogsHasMore] = useState(false);
  const [workspaceLogsPage, setWorkspaceLogsPage] = useState(1);
  const [workspaceLogsLoadingMore, setWorkspaceLogsLoadingMore] = useState(false);
  const requestSequence = useRef(0);

  useEffect(() => {
    const workspaceId = activeWorkspace?.id;
    const sequence = ++requestSequence.current;
    if (currentUser.isPlatformAdmin === true || !workspaceId) {
      setWorkspaceLogs([]);
      setWorkspaceLogsLoading(false);
      setWorkspaceLogsError(null);
      return;
    }
    setWorkspaceLogs([]);
    setWorkspaceLogsLoading(true);
    setWorkspaceLogsError(null);
    void workspaceService.getWorkspaceAuditLogs(workspaceId, 1, 50)
      .then((result) => {
        if (sequence === requestSequence.current) {
          setWorkspaceLogs(result.items);
          setWorkspaceLogsPage(result.page);
          setWorkspaceLogsHasMore(result.page < result.totalPages);
        }
      })
      .catch((error: unknown) => {
        if (sequence === requestSequence.current) {
          setWorkspaceLogsError(error instanceof Error ? error.message : 'Activity history could not be loaded.');
        }
      })
      .finally(() => {
        if (sequence === requestSequence.current) setWorkspaceLogsLoading(false);
      });
    return () => { requestSequence.current += 1; };
  }, [activeWorkspace?.id, currentUser.isPlatformAdmin]);

  const loadMoreWorkspaceLogs = async () => {
    const workspaceId = activeWorkspace?.id;
    if (!workspaceId || !workspaceLogsHasMore || workspaceLogsLoadingMore) return;
    const sequence = requestSequence.current;
    setWorkspaceLogsLoadingMore(true);
    try {
      const result = await workspaceService.getWorkspaceAuditLogs(workspaceId, workspaceLogsPage + 1, 50);
      if (sequence !== requestSequence.current) return;
      setWorkspaceLogs((current) => [...current, ...result.items]);
      setWorkspaceLogsPage(result.page);
      setWorkspaceLogsHasMore(result.page < result.totalPages);
    } catch (error) {
      if (sequence === requestSequence.current) setWorkspaceLogsError(error instanceof Error ? error.message : 'More activity could not be loaded.');
    } finally {
      if (sequence === requestSequence.current) setWorkspaceLogsLoadingMore(false);
    }
  };

  const retryWorkspaceLogs = async () => {
    const workspaceId = activeWorkspace?.id;
    if (!workspaceId || workspaceLogsLoading) return;
    const sequence = ++requestSequence.current;
    setWorkspaceLogsLoading(true);
    setWorkspaceLogsError(null);
    try {
      const result = await workspaceService.getWorkspaceAuditLogs(workspaceId, 1, 50);
      if (sequence !== requestSequence.current) return;
      setWorkspaceLogs(result.items);
      setWorkspaceLogsPage(result.page);
      setWorkspaceLogsHasMore(result.page < result.totalPages);
    } catch (error) {
      if (sequence === requestSequence.current) setWorkspaceLogsError(error instanceof Error ? error.message : 'Activity history could not be loaded.');
    } finally {
      if (sequence === requestSequence.current) setWorkspaceLogsLoading(false);
    }
  };

  if (currentUser.isPlatformAdmin !== true) {
    const filteredActivity = workspaceLogs.filter((entry) => {
      const matchesCategory = selectedCategory === 'ALL' || entry.entityType === selectedCategory;
      const matchesSearch = [entry.action, entry.entityType, entry.entityId, entry.user.fullName, entry.user.email]
        .some((value) => value.toLowerCase().includes(searchTerm.toLowerCase()));
      return matchesCategory && matchesSearch;
    });
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#202B25] dark:text-[#F1F4F0]">Household Activity History</h1>
          <p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">Read only record of actions in {activeWorkspace?.name || 'the active household'}.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Input placeholder="Search actor, action, record…" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} leftIcon={<Search className="w-4 h-4" />} />
          <select value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)} className="rounded-xl border border-[#E3EAE4] bg-white px-3 py-2 text-sm dark:border-[#354A3D] dark:bg-[#26372E] dark:text-[#F1F4F0]">
            <option value="ALL">All record types</option>
            {[...new Set(workspaceLogs.map((entry) => entry.entityType))].sort().map((entityType) => <option key={entityType} value={entityType}>{entityType.replace(/_/g, ' ')}</option>)}
          </select>
        </div>
        {workspaceLogsLoading && <p role="status" className="rounded-xl border border-[#E3EAE4] bg-white p-4 text-sm text-[#78847C] dark:border-[#354A3D] dark:bg-[#202B25]">Loading activity history…</p>}
        {workspaceLogsError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{workspaceLogsError}<Button variant="outline" size="sm" className="ml-3" onClick={() => void retryWorkspaceLogs()}>Retry</Button></div>}
        {!workspaceLogsLoading && !workspaceLogsError && filteredActivity.length === 0 && <Card className="py-12 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">No household activity records found.</Card>}
        {!workspaceLogsLoading && !workspaceLogsError && filteredActivity.length > 0 && <><Card padding="none" className="overflow-hidden"><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-[#E3EAE4] bg-[#F3F5F2]/70 text-xs uppercase text-[#78847C] dark:border-[#354A3D] dark:bg-[#1D2A23] dark:text-[#B1BDB4]"><tr><th className="px-4 py-3">Timestamp</th><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Affected record</th></tr></thead><tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">{filteredActivity.map((entry) => <tr key={entry.id}><td className="whitespace-nowrap px-4 py-3 text-xs text-[#78847C] dark:text-[#B1BDB4]">{new Date(entry.createdAt).toLocaleString()}</td><td className="px-4 py-3"><div className="font-semibold">{entry.user.fullName}</div><div className="text-xs text-[#78847C] dark:text-[#B1BDB4]">{entry.user.email}</div></td><td className="px-4 py-3 font-mono text-xs">{entry.action}</td><td className="px-4 py-3 text-xs">{entry.entityType.replace(/_/g, ' ')} · <span className="font-mono">{entry.entityId}</span></td></tr>)}</tbody></table></div></Card>{workspaceLogsHasMore && <div className="flex justify-center"><Button variant="outline" onClick={() => void loadMoreWorkspaceLogs()} disabled={workspaceLogsLoadingMore}>{workspaceLogsLoadingMore ? 'Loading…' : 'Load more activity'}</Button></div>}</>}
      </div>
    );
  }

  const filteredLogs = auditLogs.filter((log) => {
    const matchesCategory = selectedCategory === 'ALL' || log.category === selectedCategory;
    const matchesSearch =
      log.actorName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.action.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.details.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const getStatusBadge = (status: 'SUCCESS' | 'WARNING' | 'FAILED') => {
    switch (status) {
      case 'SUCCESS':
        return (
          <Badge variant="success" size="sm" dot>
            Verified
          </Badge>
        );
      case 'WARNING':
        return (
          <Badge variant="warning" size="sm" dot>
            Warning
          </Badge>
        );
      case 'FAILED':
        return (
          <Badge variant="danger" size="sm" dot>
            Denied
          </Badge>
        );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Audit Logs & Compliance Forensic Inspector
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Immutable trace of user authentication, financial ledger events, AI approvals, and administrative actions
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            icon={<Download className="w-4 h-4" />}
            onClick={() => {
              const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(auditLogs, null, 2));
              const downloadAnchor = document.createElement('a');
              downloadAnchor.setAttribute('href', dataStr);
              downloadAnchor.setAttribute('download', `nestora_audit_logs_${Date.now()}.json`);
              document.body.appendChild(downloadAnchor);
              downloadAnchor.click();
              downloadAnchor.remove();
            }}
          >
            Export JSON
          </Button>
        </div>
      </div>

      {/* Search and Filters Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="flex-1 w-full">
          <Input
            placeholder="Search by actor, action name, or details..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
        <div className="w-full sm:w-auto">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full sm:w-auto rounded-xl bg-white dark:bg-[#26372E] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] text-sm py-2.5 px-3.5 outline-none font-medium"
          >
            <option value="ALL">All Categories</option>
            <option value="AUTH">Authentication & Sessions</option>
            <option value="FINANCIAL_RECORD">Financial Ledger Records</option>
            <option value="INTELLIGENCE_APPROVAL">AI 2-Step Approvals</option>
            <option value="MAINTENANCE">Maintenance & Repairs</option>
            <option value="ACCESS">Access & Membership</option>
            <option value="SYSTEM">System & Config</option>
          </select>
        </div>
      </div>

      {/* Audit Log Table */}
      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F3F5F2]/70 dark:bg-[#1D2A23] text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] border-b border-[#E3EAE4] dark:border-[#354A3D]">
              <tr>
                <th className="py-3 px-4">Timestamp (UTC)</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action Event</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Forensic Details</th>
                <th className="py-3 px-4">IP Address</th>
                <th className="py-3 px-4 text-right">Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
              {filteredLogs.map((entry) => (
                <tr key={entry.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                  <td className="py-3 px-4 text-xs font-mono text-[#78847C] dark:text-[#B1BDB4] whitespace-nowrap">
                    {entry.timestamp}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-xs text-[#202B25] dark:text-[#F1F4F0]">
                      {entry.actorName}
                    </p>
                    <p className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
                      {entry.actorRole}
                    </p>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-[#234B3A] dark:text-[#8FAF9A]">
                    {entry.action}
                  </td>
                  <td className="py-3 px-4">
                    <Badge variant="neutral" size="sm">
                      {entry.category}
                    </Badge>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#78847C] dark:text-[#B1BDB4] max-w-sm">
                    {entry.details}
                  </td>
                  <td className="py-3 px-4 text-xs font-mono text-[#78847C] dark:text-[#B1BDB4]">
                    {entry.ipAddress}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {getStatusBadge(entry.status)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
