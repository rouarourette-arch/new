import React, { useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  FileCode,
  ArrowRight,
  Filter,
  Check,
  AlertTriangle,
  Play,
  RotateCcw,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Tabs } from '../../components/ui/Tabs';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { ActionStatus, ProposedAction } from '../../types';

export const IntelligenceActionsPage: React.FC = () => {
  const { proposedActions, approveAction, executeAction, rejectAction, failAction, activeWorkspace, currentUser } = useData();
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [rejectingActionId, setRejectingActionId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [successNotice, setSuccessNotice] = useState<string>('');

  const filtered = proposedActions.filter((a) => {
    return selectedStatus === 'ALL' || a.status === selectedStatus;
  });

  const getStatusBadge = (st: ActionStatus) => {
    switch (st) {
      case 'PROPOSED':
        return <Badge variant="accent" size="sm" dot>Awaiting Approval</Badge>;
      case 'APPROVED':
        return <Badge variant="primary" size="sm" dot>Approved (Ready to Execute)</Badge>;
      case 'EXECUTED':
        return <Badge variant="success" size="sm" dot>Executed</Badge>;
      case 'REJECTED':
        return <Badge variant="danger" size="sm" dot>Rejected</Badge>;
      case 'FAILED':
        return <Badge variant="warning" size="sm" dot>Execution Failed</Badge>;
      default:
        return <Badge variant="neutral" size="sm">{st}</Badge>;
    }
  };

  const handleApprove = (id: string) => {
    approveAction(id);
    setSuccessNotice(`Action #${id} approved. It is now ready for explicit execution.`);
    setTimeout(() => setSuccessNotice(''), 4000);
  };

  const handleExecute = (id: string) => {
    executeAction(id);
    setSuccessNotice(`Action #${id} processed through backend services.`);
    setTimeout(() => setSuccessNotice(''), 4000);
  };

  const handleConfirmReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingActionId) return;
    rejectAction(rejectingActionId, rejectReason || 'Declined by supervisor.');
    setSuccessNotice(`Action #${rejectingActionId} rejected.`);
    setTimeout(() => setSuccessNotice(''), 4000);
    setRejectingActionId(null);
    setRejectReason('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xl">🛡️</span>
            <Badge variant="primary" size="sm">
              2-Step Human Oversight
            </Badge>
            <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
              PROPOSED → APPROVED → EXECUTED
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Proposed Action Preview & Approval Hub
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Audit raw parameters, review proposals, and supervise execution for {activeWorkspace.name}
          </p>
        </div>
      </div>

      {successNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{successNotice}</span>
        </div>
      )}

      {/* Filter Tabs */}
      <Tabs
        activeTab={selectedStatus}
        onChange={setSelectedStatus}
        tabs={[
          { id: 'ALL', label: 'All Actions', count: proposedActions.length },
          { id: 'PROPOSED', label: 'Pending Review', count: proposedActions.filter((a) => a.status === 'PROPOSED').length },
          { id: 'APPROVED', label: 'Approved (Ready)', count: proposedActions.filter((a) => a.status === 'APPROVED').length },
          { id: 'EXECUTED', label: 'Executed', count: proposedActions.filter((a) => a.status === 'EXECUTED').length },
          { id: 'REJECTED', label: 'Rejected', count: proposedActions.filter((a) => a.status === 'REJECTED').length },
        ]}
      />

      {/* Actions List Grid */}
      <div className="space-y-4">
        {filtered.map((action) => (
          <Card key={action.id} className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  {getStatusBadge(action.status)}
                  <Badge variant="neutral" size="sm">
                    {action.category}
                  </Badge>
                  <span className="text-xs font-mono text-[#78847C] dark:text-[#B1BDB4]">
                    ID: {action.id}
                  </span>
                </div>
                <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                  {action.title}
                </h3>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                  Proposed on {action.proposedAt} • Monitored by Nestora Intelligence (Frontend Demo Simulation)
                </p>
              </div>

              {/* Action Buttons based on Strict Lifecycle */}
              <div className="flex items-center gap-2 shrink-0">
                {action.status === 'PROPOSED' && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<XCircle className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setRejectingActionId(action.id);
                        setRejectReason('');
                      }}
                    >
                      Reject
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                      onClick={() => handleApprove(action.id)}
                    >
                      Step 1: Approve Proposal
                    </Button>
                  </>
                )}

                {action.status === 'APPROVED' && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<AlertTriangle className="w-3.5 h-3.5 text-amber-600" />}
                      onClick={() => failAction(action.id, 'Simulated execution error test.')}
                    >
                      Simulate Failure
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<Play className="w-3.5 h-3.5" />}
                      onClick={() => handleExecute(action.id)}
                    >
                      Step 2: Execute Action
                    </Button>
                  </>
                )}

                {action.status === 'EXECUTED' && (
                  <div className="text-right">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Executed Successfully
                    </span>
                    {action.executedAt && (
                      <p className="text-[10px] text-[#78847C] dark:text-[#B1BDB4]">
                        At {action.executedAt}
                      </p>
                    )}
                  </div>
                )}

                {action.status === 'REJECTED' && (
                  <div className="text-right">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                      <XCircle className="w-3.5 h-3.5" />
                      Proposal Rejected
                    </span>
                    {action.rejectionReason && (
                      <p className="text-[10px] text-rose-600/80 dark:text-rose-400/80 max-w-xs truncate">
                        {action.rejectionReason}
                      </p>
                    )}
                  </div>
                )}

                {action.status === 'FAILED' && (
                  <div className="text-right">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Execution Failed
                    </span>
                    {action.failureReason && (
                      <p className="text-[10px] text-amber-600/80 dark:text-amber-400/80 max-w-xs truncate">
                        {action.failureReason}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Lifecycle Status Timeline */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-2.5 rounded-xl bg-[#F3F5F2]/50 dark:bg-[#1D2A23]/50 border border-[#E3EAE4] dark:border-[#354A3D] text-[11px]">
              <div>
                <span className="font-semibold text-[#78847C] dark:text-[#B1BDB4]">1. Proposed:</span>{' '}
                <span className="font-mono text-[#202B25] dark:text-[#F1F4F0]">{action.proposedAt}</span>
              </div>
              <div>
                <span className="font-semibold text-[#78847C] dark:text-[#B1BDB4]">2. Reviewed:</span>{' '}
                <span className="font-mono text-[#202B25] dark:text-[#F1F4F0]">
                  {action.reviewedAt ? `${action.reviewedAt} (${action.reviewedBy || 'Supervisor'})` : 'Pending'}
                </span>
              </div>
              <div>
                <span className="font-semibold text-[#78847C] dark:text-[#B1BDB4]">3. Executed:</span>{' '}
                <span className="font-mono text-[#202B25] dark:text-[#F1F4F0]">
                  {action.executedAt || (action.status === 'REJECTED' ? 'Vetoed' : action.status === 'FAILED' ? 'Failed' : 'Pending')}
                </span>
              </div>
            </div>

            {/* Impact & Scope Box */}
            <div className="p-3.5 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] space-y-1 text-xs">
              <span className="font-bold text-[#202B25] dark:text-[#F1F4F0]">
                Supervised Impact Scope:
              </span>
              <p className="text-[#78847C] dark:text-[#B1BDB4] leading-relaxed">
                {action.impactSummary}
              </p>
            </div>

            {/* Raw Parameter Preview Box */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4]">
                <span className="flex items-center gap-1.5 font-mono">
                  <FileCode className="w-3.5 h-3.5" />
                  Payload Parameters Inspection
                </span>
              </div>
              <pre className="p-3 rounded-xl bg-[#202B25] text-[#8FAF9A] font-mono text-[11px] overflow-x-auto shadow-inner">
                {JSON.stringify(action.payloadPreview, null, 2)}
              </pre>
            </div>

            <div className="pt-2 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between text-xs text-[#78847C] dark:text-[#B1BDB4]">
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Human-in-the-Loop Supervision Enforced
              </span>
              <span>Status: <strong className="uppercase">{action.status}</strong></span>
            </div>
          </Card>
        ))}
      </div>

      {/* Reject Reason Modal */}
      <Modal
        isOpen={!!rejectingActionId}
        onClose={() => setRejectingActionId(null)}
        title="Reject Proposed Action"
        description="Provide an audit rationale for declining this supervised proposal"
      >
        <form onSubmit={handleConfirmReject} className="space-y-4">
          <Input
            label="Rejection Rationale"
            placeholder="e.g. Budget variance exceeded, wait for assembly quorum"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            required
          />

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setRejectingActionId(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger">
              Confirm Rejection
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
