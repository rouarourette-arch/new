import React, { useState } from 'react';
import {
  Wrench,
  Plus,
  Filter,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building,
  User,
  DollarSign,
  Search,
  Check,
  X,
  Sliders,
  Send,
  Calendar,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { Tabs } from '../../components/ui/Tabs';
import { useData } from '../../contexts/DataContext';
import { BuildingMaintenanceTicket, Intervention } from '../../types';

export const BuildingsMaintenancePage: React.FC = () => {
  const {
    tickets,
    addTicket,
    updateTicketStatus,
    reviewMaintenanceRequest,
    providers,
    interventions,
    createIntervention,
    updateIntervention,
    activeWorkspace,
    units,
  } = useData();

  const [activeTab, setActiveTab] = useState<'TICKETS' | 'INTERVENTIONS'>('TICKETS');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Submit Request Modal (Resident or Manager)
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [reqTitle, setReqTitle] = useState('');
  const [reqPriority, setReqPriority] = useState<BuildingMaintenanceTicket['priority']>('MEDIUM');
  const [reqCategory, setReqCategory] = useState('PLUMBING');
  const [reqUnitId, setReqUnitId] = useState('');
  const [reqDesc, setReqDesc] = useState('');

  // Review Ticket Modal (Manager / Owner)
  const [reviewTarget, setReviewTarget] = useState<BuildingMaintenanceTicket | null>(null);
  const [reviewDecision, setReviewDecision] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [reviewNotes, setReviewNotes] = useState('');

  // Dispatch / Assign Intervention Modal (Manager / Owner)
  const [dispatchTicket, setDispatchTicket] = useState<BuildingMaintenanceTicket | null>(null);
  const [dispatchProviderId, setDispatchProviderId] = useState('');
  const [dispatchInstructions, setDispatchInstructions] = useState('');
  const [dispatchPlannedDate, setDispatchPlannedDate] = useState(new Date().toISOString().split('T')[0]);

  // Provider Progress Update Modal
  const [progressTarget, setProgressTarget] = useState<Intervention | null>(null);
  const [newProgress, setNewProgress] = useState(50);
  const [newStatus, setNewStatus] = useState('IN_PROGRESS');

  const permissions = new Set(activeWorkspace?.permissions ?? []);
  const canSubmitRequest = permissions.has('maintenance:submit');
  const canViewRequests = permissions.has('maintenance:view');
  const canProcessRequests = permissions.has('maintenance:process');
  const canAssignInterventions = permissions.has('interventions:assign');
  const canUpdateInterventions = permissions.has('interventions:update');

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqTitle || !reqDesc) return;

    await addTicket({
      title: reqTitle,
      buildingName: activeWorkspace?.name,
      priority: reqPriority,
      category: reqCategory,
      apartmentId: reqUnitId || undefined,
      status: 'NEW',
      description: reqDesc,
    });

    setIsSubmitModalOpen(false);
    setReqTitle('');
    setReqDesc('');
    setReqUnitId('');
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    await reviewMaintenanceRequest(reviewTarget.id, reviewDecision, reviewNotes);
    setReviewTarget(null);
    setReviewNotes('');
  };

  const handleDispatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchTicket || !dispatchProviderId) return;

    await createIntervention({
      maintenanceRequestId: dispatchTicket.id,
      serviceProviderId: dispatchProviderId,
      instructions: dispatchInstructions,
      plannedDate: dispatchPlannedDate,
    });

    setDispatchTicket(null);
    setDispatchProviderId('');
    setDispatchInstructions('');
  };

  const handleProgressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!progressTarget) return;
    await updateIntervention(progressTarget.id, {
      progress: newProgress,
      status: newStatus,
    });
    setProgressTarget(null);
  };

  const filteredTickets = tickets.filter((t) => {
    if (selectedStatus === 'ALL') return true;
    return t.status === selectedStatus;
  });

  const getPriorityBadge = (p: string) => {
    switch (p) {
      case 'CRITICAL':
      case 'URGENT':
      case 'HIGH':
        return <Badge variant="danger" size="sm" dot>{p}</Badge>;
      case 'MEDIUM':
        return <Badge variant="warning" size="sm" dot>{p}</Badge>;
      default:
        return <Badge variant="neutral" size="sm">{p}</Badge>;
    }
  };

  const getStatusBadge = (s: string) => {
    switch (s) {
      case 'COMPLETED':
        return <Badge variant="success" size="sm">Completed</Badge>;
      case 'IN_PROGRESS':
        return <Badge variant="warning" size="sm">In Progress</Badge>;
      case 'DISPATCHED':
      case 'ACCEPTED':
        return <Badge variant="primary" size="sm">Accepted</Badge>;
      case 'PENDING':
      case 'NEW':
        return <Badge variant="info" size="sm">Pending</Badge>;
      case 'UNDER_REVIEW':
        return <Badge variant="warning" size="sm">Under review</Badge>;
      case 'REJECTED':
      case 'CLOSED':
        return <Badge variant="neutral" size="sm">{s.replace(/_/g, ' ')}</Badge>;
      default:
        return <Badge variant="neutral" size="sm">{s}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Building Maintenance & Contractor Interventions
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Work order lifecycle, service contractor dispatch, and repairs tracking in {activeWorkspace.name}
          </p>
        </div>
        {canSubmitRequest && <Button
          variant="primary"
          icon={<Plus className="w-4 h-4" />}
          onClick={() => setIsSubmitModalOpen(true)}
        >
          Submit Maintenance Request
        </Button>}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[#E3EAE4] dark:border-[#354A3D]">
        {canViewRequests && <button
          onClick={() => setActiveTab('TICKETS')}
          className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors ${
            activeTab === 'TICKETS'
              ? 'border-[#234B3A] dark:border-[#8FAF9A] text-[#234B3A] dark:text-[#8FAF9A]'
              : 'border-transparent text-[#78847C] dark:text-[#B1BDB4] hover:text-[#202B25]'
          }`}
        >
          Maintenance Requests & Tickets ({tickets.length})
        </button>}
        {canUpdateInterventions && <button
          onClick={() => setActiveTab('INTERVENTIONS')}
          className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors ${
            activeTab === 'INTERVENTIONS'
              ? 'border-[#234B3A] dark:border-[#8FAF9A] text-[#234B3A] dark:text-[#8FAF9A]'
              : 'border-transparent text-[#78847C] dark:text-[#B1BDB4] hover:text-[#202B25]'
          }`}
        >
          Contractor Interventions Queue ({interventions.length})
        </button>}
      </div>

      {/* TAB 1: TICKETS */}
      {activeTab === 'TICKETS' && canViewRequests && (
        <div className="space-y-4">
          <Tabs
            activeTab={selectedStatus}
            onChange={setSelectedStatus}
            tabs={[
              { id: 'ALL', label: 'All Tickets', count: tickets.length },
              { id: 'PENDING', label: 'Pending Review' },
              { id: 'UNDER_REVIEW', label: 'Under Review' },
              { id: 'ACCEPTED', label: 'Accepted' },
              { id: 'IN_PROGRESS', label: 'In Progress' },
              { id: 'COMPLETED', label: 'Resolved' },
            ]}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredTickets.map((tkt) => (
              <Card key={tkt.id} className="flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#234B3A] dark:text-[#8FAF9A]">
                        {tkt.ticketNumber}
                      </span>
                      {getPriorityBadge(tkt.priority)}
                    </div>
                    {getStatusBadge(tkt.status)}
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                      {tkt.title}
                    </h3>
                    {tkt.location && <p className="text-xs text-[#234B3A] dark:text-[#8FAF9A] font-medium mt-0.5">Location: {tkt.location}</p>}
                    <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-1 leading-relaxed">
                      {tkt.description}
                    </p>
                  </div>

                  {tkt.assignedProviderName && (
                    <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] space-y-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                      <div className="flex items-center justify-between">
                        <span>Assigned Vendor:</span>
                        <span className="font-bold text-[#202B25] dark:text-[#F1F4F0]">
                          {tkt.assignedProviderName}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between text-xs">
                  <span className="text-[#78847C] dark:text-[#B1BDB4]">
                    Opened {tkt.createdAt}
                  </span>
                  <div className="flex items-center gap-2">
                    {canProcessRequests && (tkt.status === 'PENDING' || tkt.status === 'UNDER_REVIEW') && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<Check className="w-3.5 h-3.5 text-emerald-600" />}
                          onClick={() => {
                            setReviewTarget(tkt);
                            setReviewDecision('APPROVED');
                          }}
                        >
                          Approve
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<X className="w-3.5 h-3.5 text-rose-600" />}
                          onClick={() => {
                            setReviewTarget(tkt);
                            setReviewDecision('REJECTED');
                          }}
                        >
                          Decline
                        </Button>
                      </>
                    )}

                    {canAssignInterventions && tkt.status === 'ACCEPTED' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<Wrench className="w-3.5 h-3.5" />}
                        onClick={() => {
                          setDispatchTicket(tkt);
                          setDispatchProviderId(providers[0]?.id || '');
                        }}
                      >
                        Dispatch Contractor
                      </Button>
                    )}

                    {canProcessRequests && tkt.status !== 'COMPLETED' ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                        onClick={() => updateTicketStatus(tkt.id, 'COMPLETED')}
                      >
                        Resolve
                      </Button>
                    ) : (
                      <Badge variant="success" size="sm">Completed</Badge>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: INTERVENTIONS */}
      {activeTab === 'INTERVENTIONS' && canUpdateInterventions && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {interventions.map((intv) => (
              <Card key={intv.id} className="space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                      {intv.maintenanceRequest?.title || 'Maintenance request title unavailable'}
                    </h3>
                    <p className="text-xs text-[#234B3A] dark:text-[#8FAF9A] font-semibold mt-0.5">
                      Vendor: {intv.serviceProvider?.name || 'Provider name unavailable'}
                    </p>
                  </div>
                  <Badge variant={intv.status === 'COMPLETED' ? 'success' : 'warning'} size="sm">
                    {intv.status}
                  </Badge>
                </div>

                <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] space-y-2 text-xs">
                  <p className="text-[#78847C] dark:text-[#B1BDB4]">
                    <strong>Instructions:</strong> {intv.instructions}
                  </p>
                  {intv.plannedDate && (
                    <p className="text-[#78847C] dark:text-[#B1BDB4]">
                      <strong>Planned Service Date:</strong> {intv.plannedDate}
                    </p>
                  )}
                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span>Execution Progress</span>
                      <span>{intv.progress}%</span>
                    </div>
                    <div className="w-full bg-[#E3EAE4] dark:bg-[#354A3D] rounded-full h-2">
                      <div
                        className="bg-[#234B3A] dark:bg-[#8FAF9A] h-2 rounded-full transition-all"
                        style={{ width: `${intv.progress}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  {canUpdateInterventions && (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Sliders className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setProgressTarget(intv);
                        setNewProgress(intv.progress);
                        setNewStatus(intv.status);
                      }}
                    >
                      Update Progress
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Submit Maintenance Request Modal */}
      <Modal
        isOpen={isSubmitModalOpen && canSubmitRequest}
        onClose={() => setIsSubmitModalOpen(false)}
        title="Submit Maintenance Request"
        description="Report a physical defect, leak, breakdown, or required repair"
      >
        <form onSubmit={handleCreateRequest} className="space-y-4">
          <Input
            label="Issue Summary"
            placeholder="e.g. Water leak under main kitchen riser"
            value={reqTitle}
            onChange={(e) => setReqTitle(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select label="Apartment (optional)" value={reqUnitId} onChange={(e) => setReqUnitId(e.target.value)}>
              <option value="">Common area / no apartment</option>
              {units.map((unit) => <option key={unit.id} value={unit.id}>Unit {unit.unitNumber}</option>)}
            </Select>
            <Select label="Issue Category" value={reqCategory} onChange={(e) => setReqCategory(e.target.value)}>
              {['PLUMBING', 'ELECTRICAL', 'HVAC', 'STRUCTURAL', 'ELEVATOR', 'CLEANING', 'GENERAL'].map((category) => <option key={category} value={category}>{category.replace(/_/g, ' ')}</option>)}
            </Select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Priority Level"
              value={reqPriority}
              onChange={(e) => setReqPriority(e.target.value as any)}
            >
              <option value="LOW">Low - Routine</option>
              <option value="MEDIUM">Medium - Normal</option>
              <option value="HIGH">High - Urgent</option>
              <option value="URGENT">Urgent - Immediate Hazard</option>
            </Select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase tracking-wider mb-1.5">
              Defect Description
            </label>
            <textarea
              className="w-full rounded-xl bg-white dark:bg-[#26372E] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] text-sm p-3 outline-none"
              rows={3}
              placeholder="Provide symptoms, damage observed, and access requirements..."
              value={reqDesc}
              onChange={(e) => setReqDesc(e.target.value)}
              required
            />
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsSubmitModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Submit Ticket
            </Button>
          </div>
        </form>
      </Modal>

      {/* Review Ticket Modal */}
      <Modal
        isOpen={!!reviewTarget}
        onClose={() => setReviewTarget(null)}
        title={`Review Request: ${reviewTarget?.ticketNumber}`}
        description="Inspect resident submission and approve for contractor assignment"
      >
        <form onSubmit={handleReviewSubmit} className="space-y-4">
          <Select
            label="Review Decision"
            value={reviewDecision}
            onChange={(e) => setReviewDecision(e.target.value as any)}
          >
            <option value="APPROVED">Approve & Queue for Dispatch</option>
            <option value="REJECTED">Decline Request</option>
          </Select>

          <Input
            label="Review Notes / Remarks"
            placeholder="e.g. Verified by building manager"
            value={reviewNotes}
            onChange={(e) => setReviewNotes(e.target.value)}
          />

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setReviewTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Confirm Decision
            </Button>
          </div>
        </form>
      </Modal>

      {/* Dispatch Contractor Modal */}
      <Modal
        isOpen={!!dispatchTicket}
        onClose={() => setDispatchTicket(null)}
        title={`Dispatch Contractor for ${dispatchTicket?.ticketNumber}`}
        description="Assign a licensed service provider and create work order intervention"
      >
        <form onSubmit={handleDispatchSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#78847C] dark:text-[#B1BDB4] mb-1">
              Select Contractor
            </label>
            <select
              value={dispatchProviderId}
              onChange={(e) => setDispatchProviderId(e.target.value)}
              className="w-full text-xs rounded-xl bg-white dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] p-2.5 outline-none font-medium"
              required
            >
              <option value="">-- Choose Contractor --</option>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}{p.category ? ` (${p.category})` : ''}
                </option>
              ))}
            </select>
            {dispatchProviderId && (() => {
              const selectedProv = providers.find((p) => p.id === dispatchProviderId);
              if (!selectedProv) return null;
              return (
                <div className="mt-2.5 p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#202E27] border border-[#E3EAE4] dark:border-[#354A3D] text-xs space-y-1">
                  <div className="flex items-center justify-between font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                    <span>{selectedProv.name}</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-mono">{selectedProv.hourlyRate == null ? 'Rate not provided' : `$${selectedProv.hourlyRate}/hr`}</span>
                  </div>
                  <p className="text-[#78847C] dark:text-[#B1BDB4]">Contact: {selectedProv.contactPerson}</p>
                  <div className="flex items-center gap-3 text-[#78847C] dark:text-[#B1BDB4] pt-1">
                    {selectedProv.phone && <span>📞 {selectedProv.phone}</span>}
                    {selectedProv.email && <span>✉️ {selectedProv.email}</span>}
                  </div>
                </div>
              );
            })()}
          </div>

          <Input
            label="Planned Date"
            type="date"
            value={dispatchPlannedDate}
            onChange={(e) => setDispatchPlannedDate(e.target.value)}
          />

          <Input
            label="Work Instructions"
            placeholder="e.g. Inspect riser and replace gasket"
            value={dispatchInstructions}
            onChange={(e) => setDispatchInstructions(e.target.value)}
            required
          />

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setDispatchTicket(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={!dispatchProviderId}>
              Dispatch Contractor
            </Button>
          </div>
        </form>
      </Modal>

      {/* Provider Progress Modal */}
      <Modal
        isOpen={!!progressTarget}
        onClose={() => setProgressTarget(null)}
        title="Update Intervention Progress"
        description="Update execution milestone and completion state"
      >
        <form onSubmit={handleProgressSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#78847C] dark:text-[#B1BDB4] mb-1">
              Progress: {newProgress}%
            </label>
            <input
              type="range"
              min="0"
              max="100"
              value={newProgress}
              onChange={(e) => setNewProgress(Number(e.target.value))}
              className="w-full"
            />
          </div>

          <Select
            label="Work Order Status"
            value={newStatus}
            onChange={(e) => setNewStatus(e.target.value)}
          >
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed & Verified</option>
          </Select>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setProgressTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Save Progress
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
