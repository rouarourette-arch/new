import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, RefreshCw, Wrench } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Input';
import { providerService, type ProviderAssignment, type ProviderIntervention, type ProviderLivingRequest } from '../../services/providerService';

const statusVariant = (status: string) => status === 'APPROVED' || status === 'COMPLETED' ? 'success' : status === 'PENDING' || status === 'IN_PROGRESS' || status === 'SCHEDULED' || status === 'AWAITING_OWNER_CONFIRMATION' || status === 'RESOLVED' ? 'warning' : status === 'REJECTED' ? 'danger' : 'neutral';
const operationStatuses = ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
const livingRequestStatusLabel = (status: string) => status === 'AWAITING_OWNER_CONFIRMATION' || status === 'RESOLVED'
  ? 'Awaiting Owner Confirmation'
  : status === 'COMPLETED' ? 'Completed'
  : status === 'IN_PROGRESS' ? 'Work In Progress'
  : status.replace(/_/g, ' ');

export const ProviderAssignmentPage: React.FC = () => {
  const { assignmentId = '' } = useParams();
  const [assignment, setAssignment] = useState<ProviderAssignment | null>(null);
  const [operations, setOperations] = useState<ProviderIntervention[]>([]);
  const [livingRequests, setLivingRequests] = useState<ProviderLivingRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [operationNotice, setOperationNotice] = useState<string | null>(null);
  const [selectedStatuses, setSelectedStatuses] = useState<Record<string, typeof operationStatuses[number]>>({});
  const [savingOperationId, setSavingOperationId] = useState<string | null>(null);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const loaded = await providerService.getMyAssignment(assignmentId);
      setAssignment(loaded);
      if (loaded.status === 'APPROVED' && loaded.workspace?.type === 'BUILDING') {
        await providerService.selectAssignment(assignmentId);
        setOperations(await providerService.getOperations(assignmentId));
        setLivingRequests([]);
      } else if (loaded.status === 'APPROVED' && loaded.workspace?.type === 'LIVING') {
        await providerService.selectAssignment(assignmentId);
        setLivingRequests(await providerService.getLivingRequests(assignmentId));
        setOperations([]);
      } else {
        setOperations([]);
        setLivingRequests([]);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Assignment details could not be loaded.');
    } finally {
      setIsLoading(false);
    }
  }, [assignmentId]);

  useEffect(() => { void load(); }, [load]);

  const cancel = async () => {
    if (!assignment || assignment.status !== 'PENDING') return;
    setIsCancelling(true);
    setCancelError(null);
    try {
      await providerService.cancelAssignment(assignment.id);
      setIsCancelOpen(false);
      await load();
    } catch (reason) {
      setCancelError(reason instanceof Error ? reason.message : 'Pending assignment request could not be cancelled.');
      await load();
    } finally {
      setIsCancelling(false);
    }
  };

  const updateOperation = async (operation: ProviderIntervention) => {
    const status = selectedStatuses[operation.id];
    if (!status || status === operation.status || savingOperationId) return;
    setSavingOperationId(operation.id);
    setOperationError(null);
    setOperationNotice(null);
    try {
      await providerService.updateOperation(assignmentId, operation.id, status === 'COMPLETED' ? { status, progress: 100 } : { status });
      const refreshed = await providerService.getOperations(assignmentId);
      setOperations(refreshed);
      setSelectedStatuses((previous) => ({ ...previous, [operation.id]: status }));
      setOperationNotice('Intervention status updated from the backend.');
    } catch (reason) {
      setOperationError(reason instanceof Error ? reason.message : 'Intervention could not be updated.');
    } finally {
      setSavingOperationId(null);
    }
  };

  const updateLivingRequest = async (request: ProviderLivingRequest, status: 'IN_PROGRESS' | 'RESOLVED') => {
    setOperationError(null);
    setOperationNotice(null);
    try {
      await providerService.updateLivingRequest(assignmentId, request.id, status);
      setLivingRequests(await providerService.getLivingRequests(assignmentId));
      setOperationNotice('Assigned household request updated from the backend.');
    } catch (reason) {
      setOperationError(reason instanceof Error ? reason.message : 'Assigned household request could not be updated.');
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link to="/app/provider" className="inline-flex items-center gap-2 text-sm font-semibold text-[#234B3A] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#234B3A] dark:text-[#8FAF9A]"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Provider workspace</Link>
      {isLoading ? <Card><p role="status" className="py-6 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">Loading assignment…</p></Card> : error ? <Card className="space-y-3"><p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p><Button variant="outline" onClick={() => void load()} icon={<RefreshCw className="h-4 w-4" />}>Retry assignment</Button></Card> : assignment && <>
        <header className="space-y-2"><div className="flex flex-wrap items-center gap-2"><Badge variant="neutral">Provider assignment</Badge><Badge variant={statusVariant(assignment.status)}>{assignment.status}</Badge></div><h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">{assignment.workspace?.name ?? 'Workspace details unavailable'}</h1><p className="text-sm text-[#78847C] dark:text-[#B1BDB4]">{assignment.workspace?.type ?? 'Workspace type unavailable'} · Assignment request {assignment.id}</p></header>

        <Card className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2"><div><p className="text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">Request status</p><p className="mt-1 font-semibold text-[#202B25] dark:text-[#F1F4F0]">{assignment.status}</p></div><div><p className="text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">Submitted</p><p className="mt-1 font-semibold text-[#202B25] dark:text-[#F1F4F0]">{assignment.createdAt ? new Date(assignment.createdAt).toLocaleString() : 'Not provided'}</p></div></div>
          {assignment.requestMessage && <div className="border-t border-[#E3EAE4] pt-4 dark:border-[#354A3D]"><p className="text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">Your message</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#202B25] dark:text-[#F1F4F0]">{assignment.requestMessage}</p></div>}
          {assignment.rejectionReason && <div role="note" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/40 dark:bg-rose-950/20 dark:text-rose-300"><strong>Review reason:</strong> {assignment.rejectionReason}</div>}
          {assignment.events.length > 0 && <div className="border-t border-[#E3EAE4] pt-4 dark:border-[#354A3D]"><h2 className="text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">Status history</h2><ol className="mt-3 space-y-2">{assignment.events.map((event, index) => <li key={`${event.createdAt}-${event.status}-${index}`} className="flex flex-wrap items-center gap-2 text-sm"><Badge variant={statusVariant(event.status)}>{event.status}</Badge><time className="text-xs text-[#78847C] dark:text-[#B1BDB4]">{new Date(event.createdAt).toLocaleString()}</time>{event.reason && <span className="w-full text-xs text-[#78847C] dark:text-[#B1BDB4]">{event.reason}</span>}</li>)}</ol></div>}
          {assignment.status === 'PENDING' && <div className="flex justify-end border-t border-[#E3EAE4] pt-4 dark:border-[#354A3D]"><Button variant="outline" onClick={() => { setCancelError(null); setIsCancelOpen(true); }}>Cancel request</Button></div>}
        </Card>

        {assignment.status === 'APPROVED' && assignment.workspace?.type === 'BUILDING' ? <Card className="space-y-4">
          <div className="flex flex-wrap items-center gap-2"><Wrench className="h-5 w-5 text-[#234B3A] dark:text-[#8FAF9A]" aria-hidden="true" /><div><h2 className="font-bold text-[#202B25] dark:text-[#F1F4F0]">Assigned Building interventions</h2><p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Operations are limited to interventions returned for this approved assignment.</p></div></div>
          {operationError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{operationError}</p>}{operationNotice && <p role="status" className="flex items-center gap-2 text-sm text-[#234B3A] dark:text-[#B1C9B6]"><CheckCircle2 className="h-4 w-4" />{operationNotice}</p>}
          {operations.length === 0 ? <p className="rounded-xl border border-[#E3EAE4] p-4 text-sm text-[#78847C] dark:border-[#354A3D] dark:text-[#B1BDB4]">No assigned interventions were returned.</p> : <div className="space-y-3">{operations.map((operation) => <article key={operation.id} className="rounded-xl border border-[#E3EAE4] p-4 dark:border-[#354A3D]"><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{operation.maintenanceRequest.title}</h3><Badge variant={statusVariant(operation.status)}>{operation.status === 'COMPLETED' ? operation.maintenanceRequest.status === 'COMPLETED' ? 'Confirmed completed' : 'Completed · awaiting Owner/Manager confirmation' : operation.status.replace(/_/g, ' ')}</Badge></div><p className="mt-2 text-sm leading-6 text-[#78847C] dark:text-[#B1BDB4]">{operation.maintenanceRequest.description}</p><p className="mt-2 text-xs text-[#78847C] dark:text-[#B1BDB4]">{operation.maintenanceRequest.category} · {operation.maintenanceRequest.priority} priority · {operation.progress ?? 0}%</p>{operation.instructions && <p className="mt-2 whitespace-pre-wrap text-xs text-[#526057] dark:text-[#C5CEC7]">{operation.instructions}</p>}</div><div className="flex shrink-0 flex-wrap items-end gap-2"><Select aria-label={`New status for ${operation.maintenanceRequest.title}`} value={selectedStatuses[operation.id] ?? operation.status} onChange={(event) => setSelectedStatuses((previous) => ({ ...previous, [operation.id]: event.target.value as typeof operationStatuses[number] }))} disabled={['COMPLETED', 'CANCELLED'].includes(operation.status)} options={operationStatuses.map((status) => ({ value: status, label: status.replace(/_/g, ' ') }))} /><Button size="sm" variant="outline" disabled={!selectedStatuses[operation.id] || selectedStatuses[operation.id] === operation.status || Boolean(savingOperationId)} isLoading={savingOperationId === operation.id} onClick={() => void updateOperation(operation)}>Update</Button></div></div></article>)}</div>}
        </Card> : assignment.status === 'APPROVED' && assignment.workspace?.type === 'LIVING' ? <Card className="space-y-4">
          <div className="flex flex-wrap items-center gap-2"><Wrench className="h-5 w-5 text-[#234B3A] dark:text-[#8FAF9A]" aria-hidden="true" /><div><h2 className="font-bold text-[#202B25] dark:text-[#F1F4F0]">Assigned household requests</h2><p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Only household maintenance requests explicitly assigned to this provider are shown.</p></div></div>
          {operationError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{operationError}</p>}{operationNotice && <p role="status" className="flex items-center gap-2 text-sm text-[#234B3A] dark:text-[#B1C9B6]"><CheckCircle2 className="h-4 w-4" />{operationNotice}</p>}
          {livingRequests.length === 0 ? <p className="rounded-xl border border-[#E3EAE4] p-4 text-sm text-[#78847C] dark:border-[#354A3D] dark:text-[#B1BDB4]">No assigned household requests were returned.</p> : <div className="space-y-3">{livingRequests.map((request) => <article key={request.id} className="rounded-xl border border-[#E3EAE4] p-4 dark:border-[#354A3D]"><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{request.title}</h3><Badge variant={statusVariant(request.status)}>{livingRequestStatusLabel(request.status)}</Badge></div><p className="mt-2 text-sm leading-6 text-[#78847C] dark:text-[#B1BDB4]">{request.description}</p><p className="mt-2 text-xs text-[#78847C] dark:text-[#B1BDB4]">{request.category} · {request.urgency} urgency · {request.room}</p></div><div className="flex shrink-0 gap-2"><Button size="sm" variant="outline" disabled={!['SUBMITTED', 'LANDLORD_NOTIFIED', 'DISPATCHED', 'PROVIDER_ASSIGNED'].includes(request.status)} onClick={() => void updateLivingRequest(request, 'IN_PROGRESS')}>Start work</Button><Button size="sm" variant="outline" disabled={request.status !== 'IN_PROGRESS'} onClick={() => void updateLivingRequest(request, 'RESOLVED')}>Mark work done</Button></div></div></article>)}</div>}
        </Card> : null}
      </>}

      <Modal isOpen={isCancelOpen} onClose={() => !isCancelling && setIsCancelOpen(false)} title="Cancel assignment request" description="Only a pending provider assignment request can be cancelled.">
        <div className="space-y-4"><p className="text-sm text-[#526057] dark:text-[#C5CEC7]">Cancel the pending request for {assignment?.workspace?.name}?</p>{cancelError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{cancelError}</p>}<div className="flex justify-end gap-2"><Button variant="ghost" disabled={isCancelling} onClick={() => setIsCancelOpen(false)}>Keep request</Button><Button variant="danger" disabled={isCancelling} isLoading={isCancelling} onClick={() => void cancel()}>Cancel request</Button></div></div>
      </Modal>
    </div>
  );
};
