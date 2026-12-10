import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BriefcaseBusiness, CalendarClock, CheckCircle2, RefreshCw, Search, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { StatCard } from '../../components/ui/StatCard';
import { providerService, type ProviderAssignment, type ProviderIntervention, type ProviderLivingRequest } from '../../services/providerService';

export type ProviderWorkItem = {
  id: string;
  assignmentId: string;
  workspaceId: string;
  workspaceName: string;
  workspaceType: 'LIVING' | 'BUILDING';
  title: string;
  description: string;
  priority: string;
  status: string;
  location?: string | null;
  plannedDate?: string | null;
  historyDate?: string | null;
  canUpdate: boolean;
  livingRequest?: ProviderLivingRequest;
  intervention?: ProviderIntervention;
};

export function mapAssignedWork(assignment: ProviderAssignment, work: ProviderLivingRequest[] | ProviderIntervention[], capabilities: readonly string[] = []): ProviderWorkItem[] {
  if (!assignment.workspace) return [];
  if (assignment.workspace.type === 'LIVING') {
    return (work as ProviderLivingRequest[]).map((request) => ({
      id: request.id, assignmentId: assignment.id, workspaceId: assignment.workspaceId,
      workspaceName: assignment.workspace.name, workspaceType: 'LIVING', title: request.title,
      description: request.description, priority: request.urgency, status: request.status,
      location: request.room, historyDate: request.createdAt,
      canUpdate: capabilities.includes('LIVING_MAINTENANCE_UPDATE_ASSIGNED'), livingRequest: request,
    }));
  }
  return (work as ProviderIntervention[]).map((intervention) => ({
    id: intervention.id, assignmentId: assignment.id, workspaceId: assignment.workspaceId,
      workspaceName: assignment.workspace.name, workspaceType: 'BUILDING', title: intervention.maintenanceRequest.title,
    description: intervention.maintenanceRequest.description, priority: intervention.maintenanceRequest.priority,
    location: intervention.maintenanceRequest.apartment?.number
      ? `Apartment ${intervention.maintenanceRequest.apartment.number}`
      : intervention.maintenanceRequest.locationLabel ? `Shared area: ${intervention.maintenanceRequest.locationLabel}` : 'Shared building area',
    status: intervention.status, plannedDate: intervention.plannedDate,
    historyDate: intervention.completedAt,
    canUpdate: capabilities.includes('INTERVENTION_UPDATE_ASSIGNED'), intervention,
  }));
}

export async function loadAssignedProviderWork(assignments: readonly ProviderAssignment[]) {
  const approved = assignments.filter((assignment) => assignment.status === 'APPROVED' && assignment.workspace?.status === 'ACTIVE');
  const results = await Promise.all(approved.map(async (assignment) => {
    try {
      const context = await providerService.selectAssignment(assignment.id);
      const work = assignment.workspace?.type === 'LIVING'
        ? await providerService.getLivingRequests(assignment.id)
        : await providerService.getOperations(assignment.id);
      return { items: mapAssignedWork(assignment, work, context.capabilities), error: null as string | null };
    } catch (reason) {
      return { items: [] as ProviderWorkItem[], error: `${assignment.workspace?.name ?? 'An assigned workspace'} work could not be loaded: ${reason instanceof Error ? reason.message : 'request failed'}` };
    }
  }));
  return {
    items: results.flatMap((result) => result.items),
    errors: results.flatMap((result) => result.error ? [result.error] : []),
  };
}

export function statusGroup(status: string): 'pending' | 'inProgress' | 'completed' | null {
  if (['SUBMITTED', 'LANDLORD_NOTIFIED', 'PROVIDER_ASSIGNED', 'DISPATCHED', 'PENDING', 'SCHEDULED', 'ASSIGNED'].includes(status)) return 'pending';
  if (status === 'IN_PROGRESS') return 'inProgress';
  if (['RESOLVED', 'COMPLETED'].includes(status)) return 'completed';
  return null;
}

export function workStatusLabel(item: ProviderWorkItem): string {
  if (item.intervention?.status === 'COMPLETED') {
    return item.intervention.maintenanceRequest.status === 'COMPLETED'
      ? 'Confirmed completed'
      : 'Completed · awaiting management confirmation';
  }
  if (item.livingRequest?.status === 'RESOLVED') return 'Completed';
  if (item.status === 'IN_PROGRESS') return 'In progress';
  if (['SUBMITTED', 'LANDLORD_NOTIFIED', 'PROVIDER_ASSIGNED', 'SCHEDULED', 'ASSIGNED', 'DISPATCHED'].includes(item.status)) return 'Assigned';
  return item.status.replace(/_/g, ' ');
}

const statusVariant = (status: string) => status === 'APPROVED' ? 'success' : status === 'PENDING' ? 'warning' : status === 'REJECTED' ? 'danger' : 'neutral';

export const ProviderHomePage: React.FC = () => {
  const [assignments, setAssignments] = useState<ProviderAssignment[]>([]);
  const [workItems, setWorkItems] = useState<ProviderWorkItem[]>([]);
  const [workErrors, setWorkErrors] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestSequence = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++requestSequence.current;
    setIsLoading(true);
    setError(null);
    setWorkErrors([]);
    try {
      const loadedAssignments = await providerService.getMyAssignments();
      if (requestSequence.current !== requestId) return;
      setAssignments(loadedAssignments);
      const work = await loadAssignedProviderWork(loadedAssignments);
      if (requestSequence.current !== requestId) return;
      setWorkItems(work.items);
      setWorkErrors(work.errors);
    } catch (reason) {
      if (requestSequence.current === requestId) {
        setError(reason instanceof Error ? reason.message : 'Provider overview could not be loaded.');
        setAssignments([]);
        setWorkItems([]);
      }
    } finally {
      if (requestSequence.current === requestId) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    return () => { requestSequence.current += 1; };
  }, [load]);

  const workCounts = useMemo(() => workItems.reduce((counts, item) => {
    const group = statusGroup(item.status);
    if (group === 'pending') counts.pending += 1;
    if (group === 'inProgress') counts.inProgress += 1;
    if (item.intervention?.status === 'COMPLETED' && item.intervention.maintenanceRequest.status !== 'COMPLETED') counts.awaitingConfirmation += 1;
    else if (group === 'completed') counts.completed += 1;
    return counts;
  }, { pending: 0, inProgress: 0, awaitingConfirmation: 0, completed: 0 }), [workItems]);
  const pendingAssignments = assignments.filter((assignment) => assignment.status === 'PENDING');

  return <div className="mx-auto max-w-6xl space-y-6">
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-2"><div className="flex items-center gap-2 text-sm font-semibold text-[#234B3A] dark:text-[#8FAF9A]"><BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />Provider workspace</div><h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0] sm:text-3xl">Provider Dashboard</h1><p className="max-w-2xl text-sm leading-6 text-[#78847C] dark:text-[#B1BDB4]">Operational status across your active, approved provider assignments.</p></div>
      <div className="flex flex-wrap gap-2"><Link to="/app/provider/assigned-work"><Button variant="outline" icon={<Wrench className="h-4 w-4" />}>Assigned Work</Button></Link><Link to="/app/provider/discovery"><Button icon={<Search className="h-4 w-4" />}>Find assignments</Button></Link></div>
    </header>

    {isLoading ? <Card role="status" className="py-7 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">Loading operational overview…</Card> : error ? <Card className="space-y-3"><p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p><Button variant="outline" onClick={() => void load()} icon={<RefreshCw className="h-4 w-4" />}>Retry</Button></Card> : <>
      <section aria-labelledby="provider-work-status" className="space-y-4">
        <div className="flex items-center gap-2"><Wrench className="h-5 w-5 text-[#234B3A] dark:text-[#8FAF9A]" aria-hidden="true" /><div><h2 id="provider-work-status" className="text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">Work status</h2><p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Counts come from work returned by the provider services.</p></div></div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard title="Assigned" value={workErrors.length ? 'Unavailable' : workCounts.pending} subtitle="Waiting to start" icon={<CalendarClock className="h-4 w-4" />} />
          <StatCard title="In progress" value={workErrors.length ? 'Unavailable' : workCounts.inProgress} subtitle="Work underway" icon={<Wrench className="h-4 w-4" />} />
          <StatCard title="Awaiting confirmation" value={workErrors.length ? 'Unavailable' : workCounts.awaitingConfirmation} subtitle="Owner/Manager confirmation pending" icon={<CalendarClock className="h-4 w-4" />} />
          <StatCard title="Confirmed / resolved" value={workErrors.length ? 'Unavailable' : workCounts.completed} subtitle="Confirmed or resolved work" icon={<CheckCircle2 className="h-4 w-4" />} />
        </div>
        {workErrors.map((message) => <p key={message} role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">{message}</p>)}
      </section>

      <Card padding="none" className="overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-[#E3EAE4] p-4 dark:border-[#354A3D] sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-bold text-[#202B25] dark:text-[#F1F4F0]">Pending assignment requests</h2><p className="mt-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">Requests waiting for workspace management to respond.</p></div><Button variant="outline" size="sm" onClick={() => void load()} isLoading={isLoading} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button></div>
        {pendingAssignments.length === 0 ? <p className="p-5 text-sm text-[#78847C] dark:text-[#B1BDB4]">No pending assignment requests.</p> : <ul className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">{pendingAssignments.map((assignment) => <li key={assignment.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{assignment.workspace?.name ?? 'Workspace details unavailable'}</h3><Badge variant={statusVariant(assignment.status)}>{assignment.status}</Badge>{assignment.workspace?.type && <Badge variant="neutral">{assignment.workspace.type}</Badge>}</div><p className="mt-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">{assignment.createdAt ? `Requested ${new Date(assignment.createdAt).toLocaleDateString()}` : 'Request date unavailable'}</p></div><Link to={`/app/provider/assignments/${encodeURIComponent(assignment.id)}`}><Button size="sm" variant="outline">View request <ArrowRight className="h-3.5 w-3.5" /></Button></Link></li>)}</ul>}
      </Card>
    </>}
  </div>;
};
