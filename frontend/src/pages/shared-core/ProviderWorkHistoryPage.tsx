import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { History, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Select } from '../../components/ui/Input';
import { providerService, type ProviderAssignment } from '../../services/providerService';
import { mapAssignedWork, type ProviderWorkItem, workStatusLabel } from './ProviderHomePage';

export function filterProviderWorkHistory(items: readonly ProviderWorkItem[], workspaceType = 'ALL', status = 'ALL'): ProviderWorkItem[] {
  return items.filter((item) => item.historyDate)
    .filter((item) => workspaceType === 'ALL' || item.workspaceType === workspaceType)
    .filter((item) => status === 'ALL' || item.status === status)
    .sort((a, b) => new Date(b.historyDate!).getTime() - new Date(a.historyDate!).getTime());
}

export const ProviderWorkHistoryPage: React.FC = () => {
  const [items, setItems] = useState<ProviderWorkItem[]>([]);
  const [assignments, setAssignments] = useState<ProviderAssignment[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [workspaceType, setWorkspaceType] = useState('ALL');
  const [status, setStatus] = useState('ALL');

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setErrors([]);
    try {
      const loadedAssignments = await providerService.getMyAssignments();
      setAssignments(loadedAssignments);
      const approved = loadedAssignments.filter((assignment) => assignment.status === 'APPROVED' && assignment.workspace?.status === 'ACTIVE');
      const results = await Promise.all(approved.map(async (assignment) => {
        try {
          const context = await providerService.selectAssignment(assignment.id);
          const work = assignment.workspace?.type === 'LIVING'
            ? await providerService.getLivingRequests(assignment.id)
            : await providerService.getOperations(assignment.id);
          return { items: mapAssignedWork(assignment, work, context.capabilities), error: null as string | null };
        } catch (reason) {
          return { items: [] as ProviderWorkItem[], error: `${assignment.workspace?.name ?? 'An assigned workspace'} history could not be loaded: ${reason instanceof Error ? reason.message : 'request failed'}` };
        }
      }));
      setItems(results.flatMap((result) => result.items));
      setErrors(results.flatMap((result) => result.error ? [result.error] : []));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Provider work history could not be loaded.');
      setItems([]);
      setAssignments([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const history = useMemo(() => filterProviderWorkHistory(items, workspaceType, status), [items, status, workspaceType]);
  const statuses = useMemo(() => [...new Set(items.filter((item) => item.historyDate).map((item) => item.status))].sort(), [items]);

  return <div className="mx-auto max-w-5xl space-y-5">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><div className="flex items-center gap-2 text-sm font-semibold text-[#234B3A] dark:text-[#8FAF9A]"><History className="h-4 w-4" />Provider work</div><h1 className="mt-1 text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">Work History</h1><p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">Assigned requests and completed interventions from your active provider assignments.</p></div><Button variant="outline" size="sm" onClick={() => void load()} isLoading={isLoading} icon={<RefreshCw className="h-4 w-4" />}>Refresh</Button></header>
    <div className="grid gap-3 sm:grid-cols-2"><Select aria-label="Filter by workspace type" value={workspaceType} onChange={(event) => setWorkspaceType(event.target.value)} options={[{ value: 'ALL', label: 'All workspace types' }, { value: 'LIVING', label: 'Living' }, { value: 'BUILDING', label: 'Buildings' }]} /><Select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)} options={[{ value: 'ALL', label: 'All statuses' }, ...statuses.map((itemStatus) => ({ value: itemStatus, label: itemStatus.replace(/_/g, ' ') }))]} /></div>
    {errors.map((message) => <Card key={message} role="alert" className="text-sm text-amber-800 dark:text-amber-200">{message}</Card>)}
    {isLoading ? <Card role="status" className="py-8 text-center text-sm text-[#78847C]">Loading work history…</Card> : error ? <Card className="space-y-3"><p role="alert" className="text-sm text-rose-700">{error}</p><Button variant="outline" onClick={() => void load()}>Retry</Button></Card> : history.length === 0 ? <Card className="text-sm text-[#78847C] dark:text-[#B1BDB4]">{errors.length ? 'Work history is unavailable for one or more assignments.' : assignments.some((assignment) => assignment.status === 'APPROVED') ? 'No work history matches these filters.' : 'No active approved assignments have work history.'}</Card> : <div className="space-y-3">{history.map((item) => <Card key={`${item.assignmentId}-${item.id}`} className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{item.title}</h2><Badge variant={item.status === 'COMPLETED' || item.status === 'RESOLVED' ? 'success' : item.status === 'IN_PROGRESS' ? 'warning' : 'neutral'}>{workStatusLabel(item)}</Badge><Badge variant="neutral">{item.workspaceType}</Badge></div><p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">{item.workspaceName}{item.location ? ` · ${item.location}` : ''}</p><p className="mt-2 text-xs text-[#78847C] dark:text-[#B1BDB4]">{item.workspaceType === 'LIVING' ? 'Urgency' : 'Priority'}: {item.priority}</p></div><div className="flex shrink-0 items-center gap-3"><time className="text-xs text-[#78847C] dark:text-[#B1BDB4]">{new Date(item.historyDate!).toLocaleDateString()}</time><Link to={`/app/provider/assignments/${encodeURIComponent(item.assignmentId)}`} className="text-xs font-semibold text-[#234B3A] hover:underline dark:text-[#8FAF9A]">Details</Link></div></Card>)}</div>}
  </div>;
};
