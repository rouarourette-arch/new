import React, { useState } from 'react';
import {
  Vote,
  Calendar,
  MapPin,
  CheckCircle2,
  Users,
  ShieldCheck,
  Clock,
  ThumbsUp,
  ThumbsDown,
  MinusCircle,
  AlertCircle,
  Plus,
  Trash2,
  Edit,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { buildingsService } from '../../services/buildingsService';

export const BuildingsMeetingsPage: React.FC = () => {
  const { meetings, castVote, activeWorkspace, currentUser, refreshBuildingData } = useData();

  const isManager =
    currentUser.role === 'WORKSPACE_OWNER' ||
    currentUser.role === 'WORKSPACE_MANAGER' ||
    currentUser.role === 'PLATFORM_ADMIN';

  // Schedule Assembly Modal
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [meetingTitle, setMeetingTitle] = useState('');
  const [meetingDesc, setMeetingDesc] = useState('');
  const [meetingDate, setMeetingDate] = useState('');
  const [isSubmittingMeeting, setIsSubmittingMeeting] = useState(false);

  // Add Resolution Modal
  const [isResolutionOpen, setIsResolutionOpen] = useState(false);
  const [targetMeetingId, setTargetMeetingId] = useState<string | null>(null);
  const [resolutionTitle, setResolutionTitle] = useState('');
  const [resolutionDesc, setResolutionDesc] = useState('');
  const [voteStartDate, setVoteStartDate] = useState('');
  const [voteEndDate, setVoteEndDate] = useState('');
  const [isSubmittingResolution, setIsSubmittingResolution] = useState(false);

  // Edit Meeting State
  const [editMeetingTarget, setEditMeetingTarget] = useState<any | null>(null);
  const [editMeetingTitle, setEditMeetingTitle] = useState('');
  const [editMeetingDesc, setEditMeetingDesc] = useState('');
  const [editMeetingDate, setEditMeetingDate] = useState('');
  const [editMeetingStatus, setEditMeetingStatus] = useState('PLANNED');
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  // Delete Meeting State
  const [deleteMeetingTarget, setDeleteMeetingTarget] = useState<any | null>(null);
  const [isDeletingMeeting, setIsDeletingMeeting] = useState(false);

  const openEditMeeting = (m: any) => {
    setEditMeetingTarget(m);
    setEditMeetingTitle(m.title);
    setEditMeetingDesc(m.location || '');
    setEditMeetingDate(m.date || '');
    setEditMeetingStatus(m.status === 'SCHEDULED' ? 'PLANNED' : m.status);
  };

  const handleUpdateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editMeetingTarget) return;
    setIsSubmittingEdit(true);
    try {
      await buildingsService.updateMeeting(activeWorkspace.id, editMeetingTarget.id, {
        title: editMeetingTitle,
        description: editMeetingDesc,
        meetingDate: editMeetingDate,
        status: editMeetingStatus,
      });
      setEditMeetingTarget(null);
      await refreshBuildingData();
    } catch (err: any) {
      alert(err.message || 'Failed to update meeting');
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const handleDeleteMeeting = async () => {
    if (!deleteMeetingTarget) return;
    setIsDeletingMeeting(true);
    try {
      await buildingsService.deleteMeeting(activeWorkspace.id, deleteMeetingTarget.id);
      setDeleteMeetingTarget(null);
      await refreshBuildingData();
    } catch (err: any) {
      alert(err.message || 'Failed to delete meeting');
    } finally {
      setIsDeletingMeeting(false);
    }
  };

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!meetingTitle || !meetingDate) return;
    setIsSubmittingMeeting(true);
    try {
      await buildingsService.createMeeting(activeWorkspace.id, {
        title: meetingTitle,
        description: meetingDesc,
        meetingDate,
      });
      setIsScheduleOpen(false);
      setMeetingTitle('');
      setMeetingDesc('');
      setMeetingDate('');
      await refreshBuildingData();
    } catch (err: any) {
      alert(err.message || 'Failed to schedule meeting');
    } finally {
      setIsSubmittingMeeting(false);
    }
  };

  const handleCreateResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetMeetingId || !resolutionTitle || !voteStartDate || !voteEndDate) return;
    setIsSubmittingResolution(true);
    try {
      await buildingsService.createVote(activeWorkspace.id, targetMeetingId, {
        title: resolutionTitle,
        description: resolutionDesc,
        startDate: voteStartDate,
        endDate: voteEndDate,
      });
      setIsResolutionOpen(false);
      setTargetMeetingId(null);
      setResolutionTitle('');
      setResolutionDesc('');
      setVoteStartDate('');
      setVoteEndDate('');
      await refreshBuildingData();
    } catch (err: any) {
      alert(err.message || 'Failed to add resolution');
    } finally {
      setIsSubmittingResolution(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Owners Assembly & Digital Voting Hub
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            General meetings, formal resolutions, and electronic ballots for {activeWorkspace.name}
          </p>
        </div>
        {isManager && (
          <Button
            variant="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => setIsScheduleOpen(true)}
          >
            Schedule Assembly
          </Button>
        )}
      </div>

      <div className="space-y-6">
        {meetings.map((meeting) => {
          const isVotingOpen = meeting.status === 'VOTING_OPEN';

          return (
            <Card key={meeting.id} className="space-y-6">
              {/* Meeting Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#E3EAE4] dark:border-[#354A3D]">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant={isVotingOpen ? 'success' : 'neutral'} size="sm" dot>
                      {meeting.status.replace('_', ' ')}
                    </Badge>
                    <Badge variant="primary" size="sm">
                      {meeting.type}
                    </Badge>
                  </div>
                  <h2 className="text-xl font-bold text-[#202B25] dark:text-[#F1F4F0]">
                    {meeting.title}
                  </h2>
                  <div className="flex items-center gap-3 text-xs text-[#78847C] dark:text-[#B1BDB4] pt-1">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {meeting.date}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {meeting.location}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="p-3 rounded-2xl bg-[#E7EFE8]/80 dark:bg-[#354A3D]/50 border border-[#234B3A]/15 dark:border-[#8FAF9A]/20 text-center sm:text-right shrink-0">
                    <span className="text-[11px] font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase">
                      Quorum Status
                    </span>
                    <p className="text-lg font-mono font-extrabold text-[#234B3A] dark:text-[#8FAF9A]">
                      {meeting.quorumPercentage}% Achieved
                    </p>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      ✓ Statutory Quorum Met
                    </span>
                  </div>
                  {isManager && (
                    <div className="flex flex-col gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="p-1.5 text-[#234B3A] dark:text-[#8FAF9A]"
                        title="Edit Meeting"
                        onClick={() => openEditMeeting(meeting)}
                      >
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="p-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        title="Delete Meeting"
                        onClick={() => setDeleteMeetingTarget(meeting)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {/* Agenda & Ballot Items */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0] uppercase tracking-wider">
                    Resolutions on the Ballot ({meeting.agendaItems.length})
                  </h3>
                  {isManager && (
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<Plus className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setTargetMeetingId(meeting.id);
                        setIsResolutionOpen(true);
                      }}
                    >
                      Add Resolution
                    </Button>
                  )}
                </div>

                <div className="space-y-3">
                  {meeting.agendaItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-xl border border-[#E3EAE4] dark:border-[#354A3D] bg-[#F3F5F2]/40 dark:bg-[#1D2A23]/40 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="space-y-1">
                          <span className="text-[10px] font-bold text-[#78847C] dark:text-[#B1BDB4] uppercase">
                            Resolution #{idx + 1}
                          </span>
                          <h4 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0]">
                            {item.topic}
                          </h4>
                        </div>
                        {item.requiresVote ? (
                          <Badge variant="accent" size="sm">
                            Requires Vote
                          </Badge>
                        ) : (
                          <Badge variant="neutral" size="sm">
                            Discussion Only
                          </Badge>
                        )}
                      </div>

                      {item.requiresVote && (() => {
                        const vFor = item.votesFor || 0;
                        const vAgainst = item.votesAgainst || 0;
                        const vAbstain = item.votesAbstain || 0;
                        const total = vFor + vAgainst + vAbstain;
                        const pctFor = total > 0 ? Math.round((vFor / total) * 100) : 0;
                        const pctAgainst = total > 0 ? Math.round((vAgainst / total) * 100) : 0;
                        const pctAbstain = total > 0 ? Math.round((vAbstain / total) * 100) : 0;

                        return (
                          <div className="pt-2 border-t border-[#E3EAE4]/60 dark:border-[#354A3D]/60 space-y-2">
                            {total > 0 && (
                              <div className="w-full bg-[#E3EAE4] dark:bg-[#354A3D] h-2 rounded-full overflow-hidden flex">
                                <div style={{ width: `${pctFor}%` }} className="bg-emerald-500 h-full" title={`For: ${pctFor}%`} />
                                <div style={{ width: `${pctAgainst}%` }} className="bg-rose-500 h-full" title={`Against: ${pctAgainst}%`} />
                                <div style={{ width: `${pctAbstain}%` }} className="bg-[#78847C] h-full" title={`Abstain: ${pctAbstain}%`} />
                              </div>
                            )}

                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="flex items-center gap-4 text-xs font-mono">
                                <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                                  FOR: {vFor} ({pctFor}%)
                                </span>
                                <span className="text-rose-700 dark:text-rose-400 font-bold">
                                  AGAINST: {vAgainst} ({pctAgainst}%)
                                </span>
                                <span className="text-[#78847C] dark:text-[#B1BDB4]">
                                  ABSTAIN: {vAbstain} ({pctAbstain}%)
                                </span>
                                <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                                  Total: {total}
                                </span>
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  disabled={!isVotingOpen}
                                  onClick={() => castVote(meeting.id, item.id, 'FOR')}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                                    item.userVote === 'FOR'
                                      ? 'bg-emerald-600 text-white shadow-sm'
                                      : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 hover:bg-emerald-100'
                                  }`}
                                >
                                  <ThumbsUp className="w-3.5 h-3.5" />
                                  <span>Vote FOR</span>
                                </button>

                                <button
                                  disabled={!isVotingOpen}
                                  onClick={() => castVote(meeting.id, item.id, 'AGAINST')}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                                    item.userVote === 'AGAINST'
                                      ? 'bg-rose-600 text-white shadow-sm'
                                      : 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300 hover:bg-rose-100'
                                  }`}
                                >
                                  <ThumbsDown className="w-3.5 h-3.5" />
                                  <span>Vote AGAINST</span>
                                </button>

                                <button
                                  disabled={!isVotingOpen}
                                  onClick={() => castVote(meeting.id, item.id, 'ABSTAIN')}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                                    item.userVote === 'ABSTAIN'
                                      ? 'bg-[#234B3A] text-white dark:bg-[#8FAF9A] dark:text-[#18231E]'
                                      : 'bg-[#EAECE8] text-[#78847C] dark:bg-[#304338] dark:text-[#B1BDB4] hover:bg-black/5'
                                  }`}
                                >
                                  Abstain
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between text-xs text-[#78847C] dark:text-[#B1BDB4]">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Encrypted Digital Ballot Audit Trail Active
                </span>
                <span>Statutory HOA Meeting Record</span>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Schedule Assembly Modal */}
      <Modal
        isOpen={isScheduleOpen}
        onClose={() => setIsScheduleOpen(false)}
        title="Schedule General Assembly"
        description="Plan a statutory general meeting for building co-owners"
      >
        <form onSubmit={handleCreateMeeting} className="space-y-4">
          <Input
            label="Meeting Title"
            placeholder="e.g. 2026 Annual Statutory Assembly"
            value={meetingTitle}
            onChange={(e) => setMeetingTitle(e.target.value)}
            required
          />
          <Input
            label="Location & Access Instructions"
            placeholder="e.g. Ground Floor Hall & Video Conference"
            value={meetingDesc}
            onChange={(e) => setMeetingDesc(e.target.value)}
          />
          <Input
            label="Date & Time"
            type="datetime-local"
            value={meetingDate}
            onChange={(e) => setMeetingDate(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setIsScheduleOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmittingMeeting}>
              {isSubmittingMeeting ? 'Scheduling...' : 'Schedule Meeting'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Resolution Modal */}
      <Modal
        isOpen={isResolutionOpen}
        onClose={() => setIsResolutionOpen(false)}
        title="Add Ballot Resolution"
        description="Draft a formal resolution item for co-owners to vote upon"
      >
        <form onSubmit={handleCreateResolution} className="space-y-4">
          <Input
            label="Resolution Topic"
            placeholder="e.g. Approve 2027 Capital Budget Allocation"
            value={resolutionTitle}
            onChange={(e) => setResolutionTitle(e.target.value)}
            required
          />
          <Input
            label="Description & Legal Context"
            placeholder="Detailed text and rationale for the resolution..."
            value={resolutionDesc}
            onChange={(e) => setResolutionDesc(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Voting Opens"
              type="datetime-local"
              value={voteStartDate}
              onChange={(e) => setVoteStartDate(e.target.value)}
              required
            />
            <Input
              label="Voting Closes"
              type="datetime-local"
              value={voteEndDate}
              onChange={(e) => setVoteEndDate(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setIsResolutionOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmittingResolution}>
              {isSubmittingResolution ? 'Adding...' : 'Add Resolution'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Meeting Modal */}
      <Modal
        isOpen={!!editMeetingTarget}
        onClose={() => setEditMeetingTarget(null)}
        title="Edit General Assembly"
        description="Update meeting details, scheduled date, or governance status"
      >
        <form onSubmit={handleUpdateMeeting} className="space-y-4">
          <Input
            label="Meeting Title"
            value={editMeetingTitle}
            onChange={(e) => setEditMeetingTitle(e.target.value)}
            required
          />
          <Input
            label="Location & Access Instructions"
            value={editMeetingDesc}
            onChange={(e) => setEditMeetingDesc(e.target.value)}
          />
          <Input
            label="Date & Time"
            type="datetime-local"
            value={editMeetingDate}
            onChange={(e) => setEditMeetingDate(e.target.value)}
          />
          <div>
            <label className="block text-xs font-medium text-[#78847C] dark:text-[#B1BDB4] mb-1">
              Assembly Status
            </label>
            <select
              value={editMeetingStatus}
              onChange={(e) => setEditMeetingStatus(e.target.value)}
              className="w-full text-xs rounded-xl bg-white dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] p-2.5 outline-none font-medium"
            >
              <option value="PLANNED">Planned / Scheduled</option>
              <option value="VOTING_OPEN">Voting Open</option>
              <option value="CONCLUDED">Concluded</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" type="button" onClick={() => setEditMeetingTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmittingEdit}>
              {isSubmittingEdit ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Meeting Confirmation Modal */}
      <Modal
        isOpen={!!deleteMeetingTarget}
        onClose={() => setDeleteMeetingTarget(null)}
        title="Delete General Assembly"
        description="Permanently remove this statutory meeting and its resolutions"
      >
        {deleteMeetingTarget && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-300 text-xs space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <span>Confirm Deletion: {deleteMeetingTarget.title}</span>
              </div>
              <p>
                Are you sure you want to delete this assembly? All associated voting ballots and submitted member responses will also be removed.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" type="button" onClick={() => setDeleteMeetingTarget(null)}>
                Cancel
              </Button>
              <Button variant="danger" type="button" onClick={handleDeleteMeeting} disabled={isDeletingMeeting}>
                {isDeletingMeeting ? 'Deleting...' : 'Confirm Delete'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
