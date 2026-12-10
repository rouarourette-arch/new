import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Select } from '../../components/ui/Input';
import { providerService, type ProviderAssignment } from '../../services/providerService';
import { loadAssignedProviderWork, type ProviderWorkItem, workStatusLabel } from './ProviderHomePage';

const statusVariant = (item: ProviderWorkItem) => item.status === 'COMPLETED' || item.status === 'RESOLVED' ? 'success' : item.status === 'IN_PROGRESS' ? 'warning' : 'neutral';

export const ProviderAssignedWorkPage: React.FC = () => {
  const [assignments, setAssignments] = useState<ProviderAssignment[]>([]);
  const [items, setItems] = useState<ProviderWorkItem[]>([]);
  const [workErrors, setWorkErrors] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [savingWorkId, setSavingWorkId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [workspaceType, setWorkspaceType] = useState('ALL');
  const [status, setStatus] = useState('ALL');

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setWorkErrors([]);
    try {
      const loadedAssignments = await providerService.getMyAssignments();
      setAssignments(loadedAssignments);
      const result = await loadAssignedProviderWork(loadedAssignments);
      setItems(result.items);
      setWorkErrors(result.errors);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Assigned work could not be loaded.');
      setAssignments([]);
      setItems([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const statuses = useMemo(() => [...new Set(items.map((item) => item.status))].sort(), [items]);
  const filteredItems = useMemo(() => items
    .filter((item) => workspaceType === 'ALL' || item.workspaceType === workspaceType)
    .filter((item) => status === 'ALL' || item.status === status), [items, status, workspaceType]);

  const updateStatus = async (item: ProviderWorkItem, nextStatus: 'IN_PROGRESS' | 'RESOLVED' | 'COMPLETED') => {
    setActionError(null);
    setSavingWorkId(item.id);
    try {
      if (item.livingRequest) {
        if (nextStatus === 'COMPLETED') throw new Error('Completed status is not supported for Living requests.');
        await providerService.updateLivingRequest(item.assignmentId, item.id, nextStatus);
      } else if (item.intervention) {
        if (nextStatus === 'RESOLVED') throw new Error('Resolved status is not supported for Building interventions.');
        await providerService.updateOperation(item.assignmentId, item.id, nextStatus === 'COMPLETED' ? { status: nextStatus, progress: 100 } : { status: nextStatus });
      }
      await load();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Assigned work could not be updated.');
    } finally {
      setSavingWorkId(null);
    }
  };

  return <div className="mx-auto max-w-6xl space-y-5">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><div className="flex items-center gap-2 text-sm font-semibold text-[#234B3A] dark:text-[#8FAF9A]"><Wrench className="h-4 w-4" />Provider work</div><h1 className="mt-1 text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">Assigned Work</h1><p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">Requests and interventions returned for your active approved assignments.</p></div><Button variant="outline" size="sm" onClick={() => void load()} isLoading={isLoading} icon={<RefreshCw className="h-4 w-4" />}>Refresh</Button></header>

    <div className="grid gap-3 sm:grid-cols-2"><Select aria-label="Filter by workspace type" value={workspaceType} onChange={(event) => setWorkspaceType(event.target.value)} options={[{ value: 'ALL', label: 'All workspaces' }, { value: 'LIVING', label: 'Living' }, { value: 'BUILDING', label: 'Buildings' }]} /><Select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)} options={[{ value: 'ALL', label: 'All statuses' }, ...statuses.map((itemStatus) => ({ value: itemStatus, label: itemStatus.replace(/_/g, ' ') }))]} /></div>
    {workErrors.map((message) => <Card key={message} role="alert" className="text-sm text-amber-800 dark:text-amber-200">{message}</Card>)}
    {actionError && <Card role="alert" className="text-sm text-rose-700 dark:text-rose-300">{actionError}</Card>}
    {isLoading ? <Card role="status" className="py-8 text-center text-sm text-[#78847C]">Loading assigned work…</Card> : error ? <Card className="space-y-3"><p role="alert" className="text-sm text-rose-700">{error}</p><Button variant="outline" onClick={() => void load()}>Retry</Button></Card> : filteredItems.length === 0 ? <Card className="text-sm text-[#78847C] dark:text-[#B1BDB4]">{workErrors.length ? 'Assigned work is unavailable for one or more workspaces.' : assignments.some((assignment) => assignment.status === 'APPROVED') ? 'No assigned work matches these filters.' : 'No active approved provider assignments have assigned work.'}</Card> : <div className="space-y-3">{filteredItems.map((item) => {
      const isComplete = item.status === 'COMPLETED' || item.status === 'RESOLVED';
      const isCancelled = item.status === 'CANCELLED';
      return <Card key={`${item.assignmentId}-${item.id}`} className="space-y-3"><div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{item.title}</h2><Badge variant={statusVariant(item)}>{workStatusLabel(item)}</Badge><Badge variant="neutral">{item.workspaceType}</Badge></div><p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">{item.workspaceName}{item.location ? ` · ${item.location}` : ''}</p><p className="mt-2 text-sm leading-6 text-[#526057] dark:text-[#C5CEC7]">{item.description || 'No description was provided.'}</p><p className="mt-2 text-xs text-[#78847C] dark:text-[#B1BDB4]">{item.workspaceType === 'LIVING' ? 'Urgency' : 'Priority'}: {item.priority}{item.plannedDate ? ` · Scheduled ${new Date(item.plannedDate).toLocaleString()}` : ''}{item.intervention?.progress != null ? ` · ${item.intervention.progress}% complete` : ''}</p></div><div className="flex shrink-0 flex-wrap items-center gap-2"><Link to={`/app/provider/assignments/${encodeURIComponent(item.assignmentId)}`}><Button size="sm" variant="outline">Assignment details</Button></Link>{item.canUpdate && item.livingRequest && !isComplete && <><Button size="sm" variant="outline" disabled={item.status === 'IN_PROGRESS' || Boolean(savingWorkId)} isLoading={savingWorkId === item.id} onClick={() => void updateStatus(item, 'IN_PROGRESS')}>Start</Button><Button size="sm" variant="outline" disabled={Boolean(savingWorkId)} onClick={() => void updateStatus(item, 'RESOLVED')}>Mark work done</Button></>}{item.canUpdate && item.intervention && !isComplete && !isCancelled && <><Button size="sm" variant="outline" disabled={item.status === 'IN_PROGRESS' || Boolean(savingWorkId)} isLoading={savingWorkId === item.id} onClick={() => void updateStatus(item, 'IN_PROGRESS')}>Start</Button><Button size="sm" variant="outline" disabled={Boolean(savingWorkId)} onClick={() => void updateStatus(item, 'COMPLETED')}>Complete</Button></>}</div></div></Card>;
    })}</div>}
  </div>;
};
