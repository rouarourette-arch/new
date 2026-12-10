import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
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
  ChevronDown,
  ChevronUp,
  RefreshCw,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { buildingsService } from '../../services/buildingsService';
import type { VoteParticipation } from '../../types';

export const BuildingsMeetingsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { meetings, castVote, refreshMeetings, activeWorkspace, refreshBuildingData } = useData();
  const [submittingChoice, setSubmittingChoice] = useState<'FOR' | 'AGAINST' | 'ABSTAIN' | null>(null);

  const canOrganizeMeetings = activeWorkspace?.permissions?.some((permission) => permission === 'meetings:organize' || permission === '*') === true;
  const canParticipateInVotes = activeWorkspace?.permissions?.some((permission) => permission === 'votes:participate' || permission === '*') === true;
  const [voteActionId, setVoteActionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [expandedParticipationIds, setExpandedParticipationIds] = useState<Record<string, boolean>>({});
  const [participationByVoteId, setParticipationByVoteId] = useState<Record<string, VoteParticipation>>({});
  const [participationLoading, setParticipationLoading] = useState<Record<string, boolean>>({});
  const [participationError, setParticipationError] = useState<Record<string, string | null>>({});
  const autoExpandedWorkspaceRef = useRef<string | null>(null);

  const loadParticipation = async (voteId: string) => {
    if (!activeWorkspace || !canOrganizeMeetings) return;
    setParticipationLoading((prev) => ({ ...prev, [voteId]: true }));
    setParticipationError((prev) => ({ ...prev, [voteId]: null }));
    try {
      const data = await buildingsService.getVoteParticipation(activeWorkspace.id, voteId);
      setParticipationByVoteId((prev) => ({ ...prev, [voteId]: data }));
    } catch (err: any) {
      setParticipationError((prev) => ({
        ...prev,
        [voteId]: err?.message || 'Unable to load voting participation.',
      }));
    } finally {
      setParticipationLoading((prev) => ({ ...prev, [voteId]: false }));
    }
  };

  const toggleParticipation = (voteId: string) => {
    const nextExpanded = !expandedParticipationIds[voteId];
    setExpandedParticipationIds((prev) => ({ ...prev, [voteId]: nextExpanded }));
    if (nextExpanded) {
      void loadParticipation(voteId);
    }
  };

  useEffect(() => {
    if (!canOrganizeMeetings || !activeWorkspace) return;
    const firstVote = meetings.flatMap((m) => m.agendaItems).find((item) => item.requiresVote);
    if (firstVote && autoExpandedWorkspaceRef.current !== activeWorkspace.id) {
      autoExpandedWorkspaceRef.current = activeWorkspace.id;
      setExpandedParticipationIds((prev) => ({ ...prev, [firstVote.id]: true }));
      void loadParticipation(firstVote.id);
    }
  }, [meetings, activeWorkspace?.id, canOrganizeMeetings]);

  useEffect(() => {
    if (!canOrganizeMeetings || !activeWorkspace) return;
    const expandedIds = Object.keys(expandedParticipationIds).filter((id) => expandedParticipationIds[id]);
    for (const voteId of expandedIds) {
      void loadParticipation(voteId);
    }
  }, [meetings, activeWorkspace?.id, canOrganizeMeetings]);

  const localDateTimeToIso = (value: string): string => {
    const date = new Date(value);
    if (!value || Number.isNaN(date.getTime())) throw new Error('Enter a valid date and time.');
    return date.toISOString();
  };

  const runVoteAction = async (voteId: string, action: 'OPEN' | 'CLOSED') => {
    if (!activeWorkspace) return;
    setVoteActionId(voteId);
    setActionError(null);
    setActionSuccess(null);
    try {
      await buildingsService.updateVote(activeWorkspace.id, voteId, { status: action });
      const failed = await refreshBuildingData();
      if (failed.includes('meetings')) throw new Error('The vote was updated, but the meeting list could not be refreshed. Refresh the page to see the latest status.');
      setActionSuccess(action === 'OPEN' ? 'Voting is open.' : 'Voting has been closed and results are available.');
    } catch (err: any) {
      setActionError(err?.message || 'The vote action failed. Please try again.');
    } finally {
      setVoteActionId(null);
    }
  };

  const handleCastVote = async (meetingId: string, voteId: string, choice: 'FOR' | 'AGAINST' | 'ABSTAIN') => {
    setVoteActionId(voteId);
    setSubmittingChoice(choice);
    setActionError(null);
    setActionSuccess(null);
    try {
      await castVote(meetingId, voteId, choice);
      setActionSuccess('Your vote was submitted.');
      if (canOrganizeMeetings && expandedParticipationIds[voteId]) {
        void loadParticipation(voteId);
      }
    } catch (err: any) {
      setActionError(err?.message || 'Your vote could not be submitted. Please try again.');
      await refreshMeetings?.().catch((): void => undefined);
    } finally {
      setVoteActionId(null);
      setSubmittingChoice(null);
    }
  };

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

  useEffect(() => {
    const meetingId = searchParams.get('meetingId');
    const voteId = searchParams.get('voteId');
    if (!meetingId && !voteId) return;
    const timer = window.setTimeout(() => {
      const target = voteId ? document.getElementById(`calendar-vote-${voteId}`) : meetingId ? document.getElementById(`calendar-meeting-${meetingId}`) : null;
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchParams, meetings]);

  const openEditMeeting = (m: any) => {
    setEditMeetingTarget(m);
    setEditMeetingTitle(m.title);
    setEditMeetingDesc(m.description || '');
    const parsedDate = m.meetingDateTime ? new Date(m.meetingDateTime) : null;
    const localDateTime = parsedDate && !Number.isNaN(parsedDate.getTime())
      ? `${parsedDate.getFullYear()}-${String(parsedDate.getMonth() + 1).padStart(2, '0')}-${String(parsedDate.getDate()).padStart(2, '0')}T${String(parsedDate.getHours()).padStart(2, '0')}:${String(parsedDate.getMinutes()).padStart(2, '0')}`
      : '';
    setEditMeetingDate(localDateTime);
    const editableStatuses = ['PLANNED', 'COMPLETED', 'CANCELLED'];
    setEditMeetingStatus(editableStatuses.includes(m.status) ? m.status : '');
  };

  const handleUpdateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editMeetingTarget || !activeWorkspace) return;
    setIsSubmittingEdit(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await buildingsService.updateMeeting(activeWorkspace.id, editMeetingTarget.id, {
        title: editMeetingTitle,
        description: editMeetingDesc,
        meetingDate: localDateTimeToIso(editMeetingDate),
        ...(editMeetingStatus ? { status: editMeetingStatus } : {}),
      });
      setEditMeetingTarget(null);
      const failed = await refreshBuildingData();
      if (failed.includes('meetings')) throw new Error('The meeting was saved, but the list could not be refreshed. Refresh the page to see it.');
      setActionSuccess('Meeting changes saved.');
    } catch (err: any) {
      setActionError(err.message || 'Failed to update meeting');
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const handleDeleteMeeting = async () => {
    if (!deleteMeetingTarget || !activeWorkspace) return;
    setIsDeletingMeeting(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await buildingsService.deleteMeeting(activeWorkspace.id, deleteMeetingTarget.id);
      setDeleteMeetingTarget(null);
      const failed = await refreshBuildingData();
      if (failed.includes('meetings')) throw new Error('The meeting was deleted, but the list could not be refreshed. Refresh the page to see the updated list.');
      setActionSuccess('Meeting deleted.');
    } catch (err: any) {
      setActionError(err.message || 'Failed to delete meeting');
    } finally {
      setIsDeletingMeeting(false);
    }
  };

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!meetingTitle || !meetingDate || !activeWorkspace) return;
    setIsSubmittingMeeting(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await buildingsService.createMeeting(activeWorkspace.id, {
        title: meetingTitle,
        description: meetingDesc,
        meetingDate: localDateTimeToIso(meetingDate),
      });
      setIsScheduleOpen(false);
      setMeetingTitle('');
      setMeetingDesc('');
      setMeetingDate('');
      const failed = await refreshBuildingData();
      if (failed.includes('meetings')) throw new Error('The meeting was created, but the list could not be refreshed. Refresh the page to see it.');
      setActionSuccess('Assembly scheduled.');
    } catch (err: any) {
      setActionError(err.message || 'Failed to schedule meeting');
    } finally {
      setIsSubmittingMeeting(false);
    }
  };

  const handleCreateResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetMeetingId || !resolutionTitle || !voteStartDate || !voteEndDate || !activeWorkspace) return;
    setIsSubmittingResolution(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await buildingsService.createVote(activeWorkspace.id, targetMeetingId, {
        title: resolutionTitle,
        description: resolutionDesc,
        startDate: localDateTimeToIso(voteStartDate),
        endDate: localDateTimeToIso(voteEndDate),
      });
      setIsResolutionOpen(false);
      setTargetMeetingId(null);
      setResolutionTitle('');
      setResolutionDesc('');
      setVoteStartDate('');
      setVoteEndDate('');
      const failed = await refreshBuildingData();
      if (failed.includes('meetings')) throw new Error('The vote was published, but the meeting list could not be refreshed. Refresh the page to see it.');
      setActionSuccess('Vote published for the selected assembly.');
    } catch (err: any) {
      setActionError(err.message || 'Failed to publish vote');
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
            General meetings, formal resolutions, and electronic ballots for {activeWorkspace?.name ?? 'your building'}
          </p>
        </div>
        {canOrganizeMeetings && (
          <Button
            variant="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => setIsScheduleOpen(true)}
          >
            Schedule Assembly
          </Button>
        )}
      </div>

      {(actionError || actionSuccess) && (
        <div role={actionError ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${actionError ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200' : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'}`}>
          {actionError || actionSuccess}
          <button type="button" className="ml-3 underline" onClick={() => { setActionError(null); setActionSuccess(null); }}>Dismiss</button>
        </div>
      )}

      <div className="space-y-6">
        {meetings.length === 0 && <Card className="p-8 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">No assembly meetings have been scheduled yet.</Card>}
        {meetings.map((meeting) => {
          const isVotingOpen = meeting.status === 'VOTING_OPEN';
          const nowMs = Date.now();
          const isItemActiveForResident = (item: typeof meeting.agendaItems[number]) => {
            if (!item.requiresVote) return true;
            const status = (item.voteStatus ?? '').toUpperCase();
            if (!['OPEN', 'ACTIVE'].includes(status)) return false;
            const opensAt = item.startDate ? new Date(item.startDate).getTime() : Number.NEGATIVE_INFINITY;
            const closesAt = item.endDate ? new Date(item.endDate).getTime() : Number.POSITIVE_INFINITY;
            return Number.isFinite(opensAt) && Number.isFinite(closesAt) && nowMs >= opensAt && nowMs < closesAt;
          };
          const isItemPastFinalized = (item: typeof meeting.agendaItems[number]) =>
            item.requiresVote && ['CLOSED', 'FINALIZED'].includes((item.voteStatus ?? '').toUpperCase());

          const activeItems = canOrganizeMeetings
            ? meeting.agendaItems
            : meeting.agendaItems.filter(isItemActiveForResident);
          const pastItems = canOrganizeMeetings
            ? []
            : meeting.agendaItems.filter(isItemPastFinalized);

          const renderAgendaItem = (item: typeof meeting.agendaItems[number], idx: number, allowVotingControls: boolean) => (
                    <div
                      id={`calendar-vote-${item.id}`}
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
                          <Badge variant={isItemPastFinalized(item) ? 'neutral' : 'accent'} size="sm">
                            {isItemPastFinalized(item) ? (item.voteStatus || 'CLOSED') : 'Requires Vote'}
                          </Badge>
                        ) : (
                          <Badge variant="neutral" size="sm">
                            Discussion Only
                          </Badge>
                        )}
                      </div>

                      {item.requiresVote && (() => {
                        const now = Date.now();
                        const opensAt = item.startDate ? new Date(item.startDate).getTime() : Number.POSITIVE_INFINITY;
                        const closesAt = item.endDate ? new Date(item.endDate).getTime() : Number.NEGATIVE_INFINITY;
                        const voteStatusUpper = (item.voteStatus ?? '').toUpperCase();
                        const voteIsOpen = ['OPEN', 'ACTIVE'].includes(voteStatusUpper) && now >= opensAt && now < closesAt;
                        const resultsFinal = ['CLOSED', 'FINALIZED'].includes(voteStatusUpper);
                        const vFor = resultsFinal ? item.votesFor || 0 : 0;
                        const vAgainst = resultsFinal ? item.votesAgainst || 0 : 0;
                        const vAbstain = resultsFinal ? item.votesAbstain || 0 : 0;
                        const total = vFor + vAgainst + vAbstain;
                        const pctFor = total > 0 ? Math.round((vFor / total) * 100) : 0;
                        const pctAgainst = total > 0 ? Math.round((vAgainst / total) * 100) : 0;
                        const pctAbstain = total > 0 ? Math.round((vAbstain / total) * 100) : 0;
                        const confirmedUserVote =
                          item.userVote === 'FOR' || item.userVote === 'AGAINST' || item.userVote === 'ABSTAIN'
                            ? item.userVote
                            : null;

                        return (
                          <div className="pt-2 border-t border-[#E3EAE4]/60 dark:border-[#354A3D]/60 space-y-2">
                            {resultsFinal && total > 0 && (
                              <div className="w-full bg-[#E3EAE4] dark:bg-[#354A3D] h-2 rounded-full overflow-hidden flex">
                                <div style={{ width: `${pctFor}%` }} className="bg-emerald-500 h-full" title={`For: ${pctFor}%`} />
                                <div style={{ width: `${pctAgainst}%` }} className="bg-rose-500 h-full" title={`Against: ${pctAgainst}%`} />
                                <div style={{ width: `${pctAbstain}%` }} className="bg-[#78847C] h-full" title={`Abstain: ${pctAbstain}%`} />
                              </div>
                            )}

                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="flex items-center gap-4 text-xs font-mono">
                                {resultsFinal && <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                                  FOR: {vFor} ({pctFor}%)
                                </span>}
                                {resultsFinal && <span className="text-rose-700 dark:text-rose-400 font-bold">
                                  AGAINST: {vAgainst} ({pctAgainst}%)
                                </span>}
                                {resultsFinal && <span className="text-[#78847C] dark:text-[#B1BDB4]">
                                  ABSTAIN: {vAbstain} ({pctAbstain}%)
                                </span>}
                                {resultsFinal && <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                                  Total: {total}
                                </span>}
                                {!resultsFinal && <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                                  {item.voteStatus === 'SCHEDULED' ? `Opens ${new Date(item.startDate || '').toLocaleString()}` : voteIsOpen ? 'Voting is open' : 'Results are not yet available'}
                                </span>}
                              </div>

                              {allowVotingControls && canParticipateInVotes && voteIsOpen && <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  aria-label={`Vote FOR on ${item.topic}`}
                                  disabled={!voteIsOpen || Boolean(confirmedUserVote) || voteActionId === item.id}
                                  onClick={() => void handleCastVote(meeting.id, item.id, 'FOR')}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed ${
                                    confirmedUserVote === 'FOR'
                                      ? 'bg-emerald-600 text-white shadow-sm'
                                      : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 hover:bg-emerald-100'
                                  }`}
                                >
                                  <ThumbsUp className="w-3.5 h-3.5" />
                                  <span>{voteActionId === item.id && submittingChoice === 'FOR' ? 'Submitting...' : 'Vote FOR'}</span>
                                </button>

                                <button
                                  type="button"
                                  aria-label={`Vote AGAINST on ${item.topic}`}
                                  disabled={!voteIsOpen || Boolean(confirmedUserVote) || voteActionId === item.id}
                                  onClick={() => void handleCastVote(meeting.id, item.id, 'AGAINST')}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed ${
                                    confirmedUserVote === 'AGAINST'
                                      ? 'bg-rose-600 text-white shadow-sm'
                                      : 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300 hover:bg-rose-100'
                                  }`}
                                >
                                  <ThumbsDown className="w-3.5 h-3.5" />
                                  <span>{voteActionId === item.id && submittingChoice === 'AGAINST' ? 'Submitting...' : 'Vote AGAINST'}</span>
                                </button>

                                <button
                                  type="button"
                                  aria-label={`Abstain on ${item.topic}`}
                                  disabled={!voteIsOpen || Boolean(confirmedUserVote) || voteActionId === item.id}
                                  onClick={() => void handleCastVote(meeting.id, item.id, 'ABSTAIN')}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                                    confirmedUserVote === 'ABSTAIN'
                                      ? 'bg-[#234B3A] text-white dark:bg-[#8FAF9A] dark:text-[#18231E]'
                                      : 'bg-[#EAECE8] text-[#78847C] dark:bg-[#304338] dark:text-[#B1BDB4] hover:bg-black/5'
                                  }`}
                                >
                                  {voteActionId === item.id && submittingChoice === 'ABSTAIN' ? 'Submitting...' : 'Abstain'}
                                </button>
                              </div>}
                              {confirmedUserVote && (
                                <Badge variant="success" size="sm">
                                  You voted for: {confirmedUserVote}
                                </Badge>
                              )}
                              {canOrganizeMeetings && (
                                <div className="flex items-center gap-2">
                                  {item.voteStatus === 'SCHEDULED' && now >= opensAt && now < closesAt && (
                                    <Button type="button" size="sm" disabled={voteActionId === item.id} onClick={() => void runVoteAction(item.id, 'OPEN')}>
                                      {voteActionId === item.id ? 'Starting...' : 'Start Vote'}
                                    </Button>
                                  )}
                                  {item.voteStatus === 'OPEN' && (
                                    <Button type="button" size="sm" variant="outline" disabled={voteActionId === item.id} onClick={() => void runVoteAction(item.id, 'CLOSED')}>
                                      {voteActionId === item.id ? 'Closing...' : 'Close Vote'}
                                    </Button>
                                  )}
                                </div>
                              )}
                            </div>

                            {canOrganizeMeetings && (() => {
                              const isExpanded = Boolean(expandedParticipationIds[item.id]);
                              const participation = participationByVoteId[item.id];
                              const isLoadingParticipation = Boolean(participationLoading[item.id]);
                              const participationErr = participationError[item.id];
                              const votedList = (participation?.participants || []).filter((p) => p.status === 'VOTED');
                              const notVotedList = (participation?.participants || []).filter((p) => p.status === 'NOT_VOTED');

                              return (
                                <div className="pt-3 border-t border-[#E3EAE4]/60 dark:border-[#354A3D]/60 space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <button
                                      type="button"
                                      aria-expanded={isExpanded}
                                      onClick={() => toggleParticipation(item.id)}
                                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#D4E0D6] dark:border-[#354A3D] bg-[#E7EFE8]/70 dark:bg-[#24342B] text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0] hover:bg-[#DCE7DD] dark:hover:bg-[#2E4237] transition-colors"
                                    >
                                      <Users className="w-3.5 h-3.5 text-[#234B3A] dark:text-[#8FAF9A]" />
                                      <span>Voting Participation</span>
                                      {participation && (
                                        <span className="text-[11px] font-mono text-[#59665E] dark:text-[#B1BDB4]">
                                          ({participation.votedCount}/{participation.totalEligible})
                                        </span>
                                      )}
                                      <span className="text-[11px] font-medium text-[#234B3A] dark:text-[#8FAF9A]">
                                        {isExpanded ? 'Hide participation' : 'View participation'}
                                      </span>
                                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                    </button>
                                    {isExpanded && (
                                      <button
                                        type="button"
                                        onClick={() => void loadParticipation(item.id)}
                                        disabled={isLoadingParticipation}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E3EAE4] dark:border-[#354A3D] text-[11px] font-medium text-[#59665E] dark:text-[#B1BDB4] hover:text-[#202B25] dark:hover:text-[#F1F4F0] disabled:opacity-50"
                                      >
                                        <RefreshCw className={`w-3 h-3 ${isLoadingParticipation ? 'animate-spin' : ''}`} />
                                        <span>Refresh</span>
                                      </button>
                                    )}
                                  </div>

                                  {isExpanded && (
                                    <div className="rounded-xl border border-[#D4E0D6] dark:border-[#354A3D] bg-white dark:bg-[#16201B] p-4 space-y-4">
                                      <p className="text-xs text-[#59665E] dark:text-[#B1BDB4]">
                                        Participation details are based on recorded ballot submissions.
                                      </p>

                                      {isLoadingParticipation && !participation && (
                                        <p className="text-xs text-[#59665E] dark:text-[#B1BDB4]">Loading voting participation...</p>
                                      )}

                                      {participationErr && (
                                        <div role="alert" className="flex items-center justify-between gap-2 rounded-lg border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
                                          <span>{participationErr}</span>
                                          <button type="button" onClick={() => void loadParticipation(item.id)} className="underline font-semibold">
                                            Retry
                                          </button>
                                        </div>
                                      )}

                                      {participation && (
                                        <>
                                          <div className="flex flex-wrap items-center gap-2 text-xs">
                                            <Badge variant="neutral" size="sm">
                                              Eligible residents: {participation.totalEligible}
                                            </Badge>
                                            <Badge variant="success" size="sm">
                                              Voted: {participation.votedCount}
                                            </Badge>
                                            <Badge variant="warning" size="sm">
                                              Not voted: {participation.notVotedCount}
                                            </Badge>
                                          </div>

                                          {participation.totalEligible === 0 ? (
                                            <p className="text-xs text-[#59665E] dark:text-[#B1BDB4]">
                                              No eligible active residents found in this building.
                                            </p>
                                          ) : (
                                            <div className="space-y-4">
                                              <div className="space-y-2">
                                                <h6 className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                                  Voted ({votedList.length})
                                                </h6>
                                                {votedList.length === 0 ? (
                                                  <p className="text-xs text-[#59665E] dark:text-[#B1BDB4]">No residents have voted yet.</p>
                                                ) : (
                                                  <div className="overflow-x-auto rounded-lg border border-[#E3EAE4] dark:border-[#354A3D]">
                                                    <table className="w-full text-left text-xs border-collapse">
                                                      <thead className="bg-[#F3F5F2] dark:bg-[#1D2A23] text-[#59665E] dark:text-[#B1BDB4]">
                                                        <tr>
                                                          <th className="px-3 py-2 font-semibold">Resident</th>
                                                          <th className="px-3 py-2 font-semibold">Apartment</th>
                                                          <th className="px-3 py-2 font-semibold">Voting Status</th>
                                                          <th className="px-3 py-2 font-semibold">Choice</th>
                                                          <th className="px-3 py-2 font-semibold">Submitted At</th>
                                                        </tr>
                                                      </thead>
                                                      <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                                                        {votedList.map((p) => (
                                                          <tr key={p.userId} className="text-[#202B25] dark:text-[#F1F4F0]">
                                                            <td className="px-3 py-2 font-semibold">{p.fullName}</td>
                                                            <td className="px-3 py-2 text-[#59665E] dark:text-[#B1BDB4]">
                                                              {p.apartmentNumber ? `Unit ${p.apartmentNumber}` : '—'}
                                                            </td>
                                                            <td className="px-3 py-2">
                                                              <Badge variant="success" size="sm">Voted</Badge>
                                                            </td>
                                                            <td className="px-3 py-2">
                                                              {p.choice ? (
                                                                <Badge
                                                                  variant={p.choice === 'FOR' ? 'success' : p.choice === 'AGAINST' ? 'danger' : 'neutral'}
                                                                  size="sm"
                                                                >
                                                                  {p.choice}
                                                                </Badge>
                                                              ) : '—'}
                                                            </td>
                                                            <td className="px-3 py-2 text-[#59665E] dark:text-[#B1BDB4] whitespace-nowrap">
                                                              {p.votedAt ? new Date(p.votedAt).toLocaleString() : '—'}
                                                            </td>
                                                          </tr>
                                                        ))}
                                                      </tbody>
                                                    </table>
                                                  </div>
                                                )}
                                              </div>

                                              <div className="space-y-2">
                                                <h6 className="text-[11px] font-bold uppercase tracking-wider text-[#59665E] dark:text-[#B1BDB4]">
                                                  Not Voted ({notVotedList.length})
                                                </h6>
                                                {notVotedList.length === 0 ? (
                                                  <p className="text-xs text-[#59665E] dark:text-[#B1BDB4]">All eligible residents have voted.</p>
                                                ) : (
                                                  <div className="overflow-x-auto rounded-lg border border-[#E3EAE4] dark:border-[#354A3D]">
                                                    <table className="w-full text-left text-xs border-collapse">
                                                      <thead className="bg-[#F3F5F2] dark:bg-[#1D2A23] text-[#59665E] dark:text-[#B1BDB4]">
                                                        <tr>
                                                          <th className="px-3 py-2 font-semibold">Resident</th>
                                                          <th className="px-3 py-2 font-semibold">Apartment</th>
                                                          <th className="px-3 py-2 font-semibold">Voting Status</th>
                                                          <th className="px-3 py-2 font-semibold">Choice</th>
                                                          <th className="px-3 py-2 font-semibold">Submitted At</th>
                                                        </tr>
                                                      </thead>
                                                      <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
                                                        {notVotedList.map((p) => (
                                                          <tr key={p.userId} className="text-[#202B25] dark:text-[#F1F4F0]">
                                                            <td className="px-3 py-2 font-medium">{p.fullName}</td>
                                                            <td className="px-3 py-2 text-[#59665E] dark:text-[#B1BDB4]">
                                                              {p.apartmentNumber ? `Unit ${p.apartmentNumber}` : '—'}
                                                            </td>
                                                            <td className="px-3 py-2">
                                                              <Badge variant="neutral" size="sm">Not voted</Badge>
                                                            </td>
                                                            <td className="px-3 py-2 text-[#78847C] dark:text-[#B1BDB4]">—</td>
                                                            <td className="px-3 py-2 text-[#78847C] dark:text-[#B1BDB4]">—</td>
                                                          </tr>
                                                        ))}
                                                      </tbody>
                                                    </table>
                                                  </div>
                                                )}
                                              </div>
                                            </div>
                                          )}
                                        </>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        );
                      })()}
                    </div>
          );

          return (
            <Card id={`calendar-meeting-${meeting.id}`} key={meeting.id} className="space-y-6">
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
                  {meeting.description && <p className="max-w-3xl whitespace-pre-wrap text-sm text-[#59665E] dark:text-[#B1BDB4] pt-2">{meeting.description}</p>}
                </div>

                <div className="flex items-center gap-3">
                  <div className="p-3 rounded-2xl bg-[#E7EFE8]/80 dark:bg-[#354A3D]/50 border border-[#234B3A]/15 dark:border-[#8FAF9A]/20 text-center sm:text-right shrink-0">
                    <span className="text-[11px] font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase">
                      Quorum Status
                    </span>
                    <p className="text-lg font-mono font-extrabold text-[#234B3A] dark:text-[#8FAF9A]">
                      {meeting.quorumPercentage == null ? 'Not tracked' : `${meeting.quorumPercentage}% Achieved`}
                    </p>
                    {meeting.quorumPercentage != null && (
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                        ✓ Statutory Quorum Met
                      </span>
                    )}
                  </div>
                  {canOrganizeMeetings && (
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
              {canOrganizeMeetings ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0] uppercase tracking-wider">
                      Resolutions on the Ballot ({activeItems.length})
                    </h3>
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
                  </div>

                  <div className="space-y-3">
                    {activeItems.length === 0 && (
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] py-2">
                        No resolutions have been added to this meeting yet.
                      </p>
                    )}
                    {activeItems.map((item, idx) => renderAgendaItem(item, idx, true))}
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0] uppercase tracking-wider">
                      Active Votes ({activeItems.length})
                    </h3>
                    {activeItems.length === 0 ? (
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] py-2">
                        No active votes are currently open for voting.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {activeItems.map((item, idx) => renderAgendaItem(item, idx, true))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 pt-2 border-t border-[#E3EAE4] dark:border-[#354A3D]">
                    <h3 className="text-sm font-bold text-[#202B25] dark:text-[#F1F4F0] uppercase tracking-wider">
                      Past Votes ({pastItems.length})
                    </h3>
                    {pastItems.length === 0 ? (
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] py-2">
                        No finalized past votes for this meeting yet.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {pastItems.map((item, idx) => renderAgendaItem(item, idx, false))}
                      </div>
                    )}
                  </div>
                </div>
              )}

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
            label="Agenda & Meeting Details"
            placeholder="Meeting agenda and access instructions"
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
            label="Agenda & Meeting Details"
            value={editMeetingDesc}
            onChange={(e) => setEditMeetingDesc(e.target.value)}
          />
          <Input
            label="Date & Time"
            type="datetime-local"
            value={editMeetingDate}
            onChange={(e) => setEditMeetingDate(e.target.value)}
            required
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
              <option value="">Keep current status</option>
              <option value="PLANNED">Planned / Scheduled</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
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
