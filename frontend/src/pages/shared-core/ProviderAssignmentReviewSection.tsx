import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { useData } from '../../contexts/DataContext';
import { providerService, type ProviderAssignment } from '../../services/providerService';

export const ProviderAssignmentReviewSection: React.FC = () => {
  const { activeWorkspace, currentUser, refreshWorkspaces } = useData();
  const [assignments, setAssignments] = useState<ProviderAssignment[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<ProviderAssignment | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const isOwner = activeWorkspace?.role === 'WORKSPACE_OWNER';
  const canReview = Boolean(isOwner || currentUser?.isPlatformAdmin || activeWorkspace?.permissions?.includes('provider_assignments:review'));

  const load = useCallback(async () => {
    if (!activeWorkspace?.id || !canReview) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      setAssignments(await providerService.listWorkspaceRequests(activeWorkspace.id));
    } catch (error) {
      setAssignments([]);
      setLoadError(error instanceof Error ? error.message : 'Provider assignment requests could not be loaded.');
    } finally {
      setIsLoading(false);
    }
  }, [activeWorkspace?.id, canReview]);

  useEffect(() => { void load(); }, [load]);

  const decide = async (assignment: ProviderAssignment, decision: 'approve' | 'reject', reason?: string) => {
    if (!activeWorkspace?.id || actionId) return;
    setActionId(assignment.id);
    setActionError(null);
    setActionMessage(null);
    try {
      if (decision === 'approve') await providerService.approveRequest(activeWorkspace.id, assignment.id);
      else if (decision === 'reject') await providerService.rejectRequest(activeWorkspace.id, assignment.id, reason ?? '');
      await refreshWorkspaces();
      await load();
      setActionMessage(`Provider assignment ${decision === 'approve' ? 'approved' : 'rejected'}.`);
      setRejectTarget(null);
      setRejectionReason('');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Provider assignment could not be updated.');
      if ((error as { statusCode?: number })?.statusCode === 409) await load();
    } finally {
      setActionId(null);
    }
  };

  if (!canReview || !activeWorkspace?.id) return null;

  return <>
    <Card className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-[#234B3A] dark:text-[#8FAF9A]" aria-hidden="true" /><div><h2 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">Provider Assignment Requests</h2><p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Separate from workspace membership. Approval does not add a member.</p></div></div>
        <Button variant="outline" size="sm" onClick={() => void load()} isLoading={isLoading} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh provider requests</Button>
      </div>
      {loadError ? <div role="alert" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"><p>{loadError}</p><Button size="sm" variant="outline" onClick={() => void load()}>Retry</Button></div> : isLoading ? <p role="status" className="py-4 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">Loading provider requests…</p> : assignments.length === 0 ? <p className="rounded-xl border border-[#E3EAE4] bg-[#F3F5F2]/60 p-4 text-sm text-[#78847C] dark:border-[#354A3D] dark:bg-[#1D2A23] dark:text-[#B1BDB4]">No pending provider assignment requests were returned.</p> : <div className="divide-y divide-[#E3EAE4] overflow-hidden rounded-xl border border-[#E3EAE4] dark:divide-[#354A3D] dark:border-[#354A3D]">
        {assignments.map((assignment) => <article key={assignment.id} className="flex flex-col gap-4 p-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0 space-y-2"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{assignment.providerProfile?.displayName ?? 'Provider name not provided'}</h3><Badge variant="warning">{assignment.status}</Badge><Badge variant="neutral">{assignment.providerProfile?.serviceCategories.join(', ') || 'Categories not provided'}</Badge></div>{assignment.providerProfile?.companyName && <p className="text-sm text-[#526057] dark:text-[#C5CEC7]">{assignment.providerProfile.companyName}</p>}<p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Contact: {assignment.providerProfile?.contactName ?? 'Not provided'} · {assignment.providerProfile?.phone ?? 'Phone not provided'}</p>{assignment.providerProfile?.description && <p className="whitespace-pre-wrap text-sm leading-6 text-[#78847C] dark:text-[#B1BDB4]">{assignment.providerProfile.description}</p>}{assignment.requestMessage && <div className="rounded-lg bg-[#F3F5F2] p-3 text-sm text-[#526057] dark:bg-[#1D2A23] dark:text-[#C5CEC7]">{assignment.requestMessage}</div>}<p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Requested {assignment.createdAt ? new Date(assignment.createdAt).toLocaleString() : 'date not provided'}</p></div>
          <div className="flex shrink-0 flex-wrap gap-2">{assignment.status === 'PENDING' && <><Button size="sm" disabled={Boolean(actionId)} isLoading={actionId === assignment.id} onClick={() => void decide(assignment, 'approve')}>Approve assignment</Button><Button size="sm" variant="outline" disabled={Boolean(actionId)} onClick={() => { setRejectTarget(assignment); setRejectionReason(''); setActionError(null); }}>Reject</Button></>}</div>
        </article>)}
      </div>}
      {actionError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300">{actionError}</p>}
      {actionMessage && <p role="status" className="rounded-xl border border-[#CFE0D1] bg-[#E7EFE8] p-3 text-sm text-[#234B3A] dark:border-[#466452] dark:bg-[#26372E] dark:text-[#B1C9B6]">{actionMessage}</p>}
    </Card>
    <Modal isOpen={Boolean(rejectTarget)} onClose={() => !actionId && setRejectTarget(null)} title="Reject provider assignment" description="The verified backend requires a reason when rejecting a request.">
      {rejectTarget && <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (rejectionReason.trim()) void decide(rejectTarget, 'reject', rejectionReason.trim()); }}><label htmlFor="provider-rejection-reason" className="block text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">Reason</label><textarea id="provider-rejection-reason" required maxLength={1000} value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} rows={4} className="w-full rounded-xl border border-[#E3EAE4] bg-white px-3.5 py-2.5 text-sm text-[#202B25] outline-none focus:border-[#234B3A] focus:ring-2 focus:ring-[#234B3A]/15 dark:border-[#354A3D] dark:bg-[#26372E] dark:text-[#F1F4F0]" />{actionError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{actionError}</p>}<div className="flex justify-end gap-2"><Button type="button" variant="ghost" disabled={Boolean(actionId)} onClick={() => setRejectTarget(null)}>Cancel</Button><Button type="submit" variant="danger" disabled={!rejectionReason.trim() || Boolean(actionId)} isLoading={actionId === rejectTarget.id}>Reject request</Button></div></form>}
    </Modal>
  </>;
};
