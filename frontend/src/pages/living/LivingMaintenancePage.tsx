import React, { useEffect, useState } from 'react';
import { CheckCircle2, Plus, Wrench } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { useData } from '../../contexts/DataContext';
import { providerService, type ProviderAssignment } from '../../services/providerService';
import type { LivingMaintenanceRequest } from '../../types';

export const LivingMaintenancePage: React.FC = () => {
  const {
    livingMaintenance, submitLivingMaintenance, deleteLivingMaintenance,
    confirmLivingMaintenance, activeWorkspace, currentUser, assignLivingMaintenanceProvider,
  } = useData();
  const isOwner = activeWorkspace.role === 'WORKSPACE_OWNER';
  const canSubmit = isOwner || activeWorkspace.role === 'ROOMMATE';
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<LivingMaintenanceRequest['category']>('Plumbing');
  const [urgency, setUrgency] = useState<LivingMaintenanceRequest['urgency']>('Medium');
  const [room, setRoom] = useState('');
  const [description, setDescription] = useState('');
  const [approvedProviders, setApprovedProviders] = useState<ProviderAssignment[]>([]);
  const [providerLoadError, setProviderLoadError] = useState<string | null>(null);
  const [selectedProviderAssignments, setSelectedProviderAssignments] = useState<Record<string, string>>({});
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    if (!isOwner) {
      setApprovedProviders([]);
      setProviderLoadError(null);
      return () => { current = false; };
    }
    void providerService.listWorkspaceRequests(activeWorkspace.id, 'APPROVED')
      .then((assignments) => { if (current) setApprovedProviders(assignments); })
      .catch((reason: unknown) => { if (current) setProviderLoadError(reason instanceof Error ? reason.message : 'Approved providers could not be loaded.'); });
    return () => { current = false; };
  }, [activeWorkspace.id, isOwner]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      await submitLivingMaintenance({ title, category, urgency, room, description, requestedByName: currentUser.name });
      setIsModalOpen(false);
      setTitle(''); setRoom(''); setDescription('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The service request could not be submitted.');
    }
  };

  const assign = async (requestId: string) => {
    const assignmentId = selectedProviderAssignments[requestId];
    if (!assignmentId || !assignLivingMaintenanceProvider) return;
    setBusyRequestId(requestId); setError(null);
    try { await assignLivingMaintenanceProvider(requestId, assignmentId); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Provider could not be assigned.'); }
    finally { setBusyRequestId(null); }
  };

  const confirm = async (requestId: string) => {
    if (!confirmLivingMaintenance) return;
    setBusyRequestId(requestId); setError(null);
    try { await confirmLivingMaintenance(requestId); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Completed work could not be confirmed.'); }
    finally { setBusyRequestId(null); }
  };

  const remove = async (requestId: string) => {
    if (!deleteLivingMaintenance || !window.confirm('Delete this service request?')) return;
    setBusyRequestId(requestId); setError(null);
    try { await deleteLivingMaintenance(requestId); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'The request could not be deleted.'); }
    finally { setBusyRequestId(null); }
  };

  const statusLabel = (status: string) => status === 'RESOLVED' || status === 'AWAITING_OWNER_CONFIRMATION'
    ? 'Awaiting Owner Confirmation'
    : status === 'IN_PROGRESS' ? 'Work In Progress'
    : status === 'COMPLETED' ? 'Completed'
    : status === 'DISPATCHED' || status === 'PROVIDER_ASSIGNED' ? 'Provider Assigned'
    : status.replace(/_/g, ' ');
  const statusVariant = (status: string) => ['COMPLETED'].includes(status) ? 'success' as const
    : ['RESOLVED', 'AWAITING_OWNER_CONFIRMATION'].includes(status) ? 'warning' as const
    : ['IN_PROGRESS', 'DISPATCHED', 'PROVIDER_ASSIGNED'].includes(status) ? 'info' as const : 'neutral' as const;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">Service Requests</h1>
          <p className="mt-1 text-sm text-[#78847C] dark:text-[#B1BDB4]">Submit household service needs and track provider work for {activeWorkspace.name}.</p>
        </div>
        {canSubmit && <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => { setError(null); setIsModalOpen(true); }}>Submit Service Request</Button>}
      </header>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p>}
      {livingMaintenance.length === 0 ? <Card className="space-y-3 py-12 text-center">
        <Wrench className="mx-auto h-10 w-10 text-[#78847C] opacity-50" />
        <h2 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">No service requests yet</h2>
        <p className="text-sm text-[#78847C] dark:text-[#B1BDB4]">Household requests will appear here with their current status.</p>
        {canSubmit && <Button variant="primary" size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setIsModalOpen(true)}>Submit First Request</Button>}
      </Card> : <div className="grid gap-4 md:grid-cols-2">
        {livingMaintenance.map((request) => {
          const awaiting = ['AWAITING_OWNER_CONFIRMATION', 'RESOLVED'].includes(request.status);
          const completed = request.status === 'COMPLETED';
          return <Card key={request.id} className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div><h2 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{request.title}</h2><p className="mt-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">{request.category} · {request.urgency} · {request.room}</p></div>
              <Badge variant={statusVariant(request.status)}>{statusLabel(request.status)}</Badge>
            </div>
            <p className="whitespace-pre-wrap text-sm leading-6 text-[#526057] dark:text-[#C5CEC7]">{request.description}</p>
            <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Requested by {request.requestedByName || 'Household member'} · {request.dateSubmitted}</p>

            {isOwner && !awaiting && !completed && <div className="space-y-2 rounded-xl border border-[#E3EAE4] p-3 dark:border-[#354A3D]">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <Select label="Assign approved provider" value={selectedProviderAssignments[request.id] ?? request.providerAssignmentId ?? ''} onChange={(event) => setSelectedProviderAssignments((previous) => ({ ...previous, [request.id]: event.target.value }))} disabled={!approvedProviders.length}>
                  <option value="">Select a provider</option>
                  {approvedProviders.map((assignment) => <option key={assignment.id} value={assignment.id}>{assignment.providerProfile?.displayName ?? assignment.providerProfile?.companyName ?? 'Approved provider'}</option>)}
                </Select>
                <Button size="sm" variant="outline" disabled={!selectedProviderAssignments[request.id] || selectedProviderAssignments[request.id] === request.providerAssignmentId || Boolean(busyRequestId)} isLoading={busyRequestId === request.id} onClick={() => void assign(request.id)}>{request.providerAssignmentId ? 'Reassign' : 'Assign'}</Button>
              </div>
              {providerLoadError ? <p role="alert" className="text-xs text-red-700">{providerLoadError}</p> : approvedProviders.length === 0 && <p className="text-xs text-[#78847C]">Approve a provider assignment before assigning a request.</p>}
            </div>}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E3EAE4] pt-3 dark:border-[#354A3D]">
              <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">{request.providerAssignmentId ? 'Provider assigned' : 'Waiting for owner assignment'}</span>
              <div className="flex gap-2">
                {isOwner && awaiting && <Button size="sm" variant="primary" disabled={Boolean(busyRequestId)} isLoading={busyRequestId === request.id} onClick={() => void confirm(request.id)}><CheckCircle2 className="mr-1 h-4 w-4" />Confirm work</Button>}
                {isOwner && <Button size="sm" variant="ghost" disabled={Boolean(busyRequestId)} onClick={() => void remove(request.id)}>Delete</Button>}
                {completed && <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700"><CheckCircle2 className="h-4 w-4" />Owner confirmed</span>}
              </div>
            </div>
          </Card>;
        })}
      </div>}

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Submit Household Service Request" description="Describe the issue so the owner can assign an approved service provider.">
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <Input label="Issue summary" value={title} onChange={(event) => setTitle(event.target.value)} required />
          <div className="grid grid-cols-2 gap-3">
            <Select label="Category" value={category} onChange={(event) => setCategory(event.target.value as LivingMaintenanceRequest['category'])} options={['Plumbing', 'Electrical', 'Appliance', 'Structural', 'HVAC'].map((value) => ({ value, label: value }))} />
            <Select label="Urgency" value={urgency} onChange={(event) => setUrgency(event.target.value as LivingMaintenanceRequest['urgency'])} options={['Low', 'Medium', 'High', 'Emergency'].map((value) => ({ value, label: value }))} />
          </div>
          <Input label="Location in house" value={room} onChange={(event) => setRoom(event.target.value)} required />
          <label className="block text-sm font-medium text-[#202B25] dark:text-[#F1F4F0]">Description<textarea className="mt-1 w-full rounded-xl border border-[#E3EAE4] bg-white p-3 text-sm dark:border-[#354A3D] dark:bg-[#26372E] dark:text-[#F1F4F0]" rows={4} value={description} onChange={(event) => setDescription(event.target.value)} required /></label>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>Cancel</Button><Button type="submit" variant="primary">Submit Request</Button></div>
        </form>
      </Modal>
    </div>
  );
};
