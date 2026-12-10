import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Megaphone,
  Plus,
  Pin,
  Users,
  Calendar,
  AlertTriangle,
  User,
  Sparkles,
  Edit2,
  Trash2,
  AlertCircle,
  Archive,
  RotateCcw,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { Announcement } from '../../types';
import { buildingsService } from '../../services/buildingsService';

export const BuildingsAnnouncementsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const {
    announcements,
    addAnnouncement,
    updateAnnouncement,
    deleteAnnouncement,
    acknowledgeAnnouncement,
    activeWorkspace,
    isWorkspaceDataLoading,
    workspaceDataErrors,
    refreshBuildingData,
  } = useData();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Announcement['category']>('General Notice');
  const [targetAudience, setTargetAudience] = useState<'ALL_RESIDENTS' | 'OWNERS_ONLY' | 'BOARD_ONLY'>('ALL_RESIDENTS');
  const [content, setContent] = useState('');
  const [pinned, setPinned] = useState(false);

  // Edit announcement state
  const [editTarget, setEditTarget] = useState<Announcement | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editCategory, setEditCategory] = useState<Announcement['category']>('General Notice');
  const [editTargetAudience, setEditTargetAudience] = useState<'ALL_RESIDENTS' | 'OWNERS_ONLY' | 'BOARD_ONLY'>('ALL_RESIDENTS');
  const [editPinned, setEditPinned] = useState(false);

  // Delete announcement state
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [archivedAnnouncements, setArchivedAnnouncements] = useState<Announcement[]>([]);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [archiveBusyId, setArchiveBusyId] = useState<string | null>(null);
  const [isLoadingArchived, setIsLoadingArchived] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [acknowledgementBusyId, setAcknowledgementBusyId] = useState<string | null>(null);
  const [acknowledgementError, setAcknowledgementError] = useState<string | null>(null);
  const isResident = activeWorkspace?.role?.toUpperCase() === 'RESIDENT';

  useEffect(() => {
    const announcementId = searchParams.get('announcementId');
    if (!announcementId) return;
    const timer = window.setTimeout(() => document.getElementById(`building-announcement-${announcementId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200);
    return () => window.clearTimeout(timer);
  }, [searchParams, announcements]);

  const canPublishAnnouncements = (
    ['OWNER', 'MANAGER', 'WORKSPACE_OWNER', 'WORKSPACE_MANAGER'].includes(activeWorkspace?.role?.toUpperCase() ?? '')
      && activeWorkspace?.permissions?.includes('announcements:publish') === true
  );
  const announcementLoadError = workspaceDataErrors.find((error) => /announcement/i.test(error)) ?? null;
  const workspaceId = activeWorkspace?.id;

  useEffect(() => {
    let cancelled = false;
    setArchivedAnnouncements([]);
    setArchiveError(null);
    if (!showArchived || !workspaceId || !canPublishAnnouncements) return () => { cancelled = true; };
    setIsLoadingArchived(true);
    void buildingsService.getAnnouncements(workspaceId, true).then((items) => {
      if (!cancelled) setArchivedAnnouncements(items);
    }).catch((error) => {
      if (!cancelled) setArchiveError(error instanceof Error ? error.message : 'Archived announcements could not be loaded.');
    }).finally(() => {
      if (!cancelled) setIsLoadingArchived(false);
    });
    return () => { cancelled = true; };
  }, [showArchived, workspaceId, canPublishAnnouncements]);

  const handleArchive = async (item: Announcement) => {
    if (!workspaceId) return;
    setArchiveBusyId(item.id); setArchiveError(null);
    try {
      await buildingsService.archiveAnnouncement(workspaceId, item.id);
      setArchivedAnnouncements(await buildingsService.getAnnouncements(workspaceId, true));
      await refreshBuildingData();
    } catch (error) {
      setArchiveError(error instanceof Error ? error.message : 'Announcement could not be archived.');
    } finally { setArchiveBusyId(null); }
  };

  const handleRestore = async (item: Announcement) => {
    if (!workspaceId) return;
    setArchiveBusyId(item.id); setArchiveError(null);
    try {
      await buildingsService.restoreAnnouncement(workspaceId, item.id);
      setArchivedAnnouncements(await buildingsService.getAnnouncements(workspaceId, true));
      await refreshBuildingData();
    } catch (error) {
      setArchiveError(error instanceof Error ? error.message : 'Announcement could not be restored.');
    } finally { setArchiveBusyId(null); }
  };
  const displayedAnnouncements = showArchived ? archivedAnnouncements : announcements;

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !content) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      await addAnnouncement({ title, category, targetAudience, content, pinned });
      await refreshBuildingData();
      setIsModalOpen(false); setTitle(''); setContent(''); setPinned(false);
      setActionSuccess('Announcement published successfully.');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Announcement could not be published.');
    }
  };

  const openEdit = (anc: Announcement) => {
    setEditTarget(anc);
    setEditTitle(anc.title);
    setEditContent(anc.content);
    setEditCategory(anc.category);
    setEditTargetAudience(anc.targetAudience || 'ALL_RESIDENTS');
    setEditPinned(anc.pinned);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || !editTitle) return;

    setActionError(null);
    setActionSuccess(null);
    try {
      await updateAnnouncement(editTarget.id, { title: editTitle, content: editContent, category: editCategory, targetAudience: editTargetAudience, pinned: editPinned });
      setEditTarget(null);
      setActionSuccess('Announcement changes saved. No new-announcement notification was sent.');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Announcement changes could not be saved.');
    }
  };

  const handleDeleteSubmit = async () => {
    if (!deleteTarget) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      await deleteAnnouncement(deleteTarget.id);
      setDeleteTarget(null);
      setActionSuccess('Announcement archived and removed from residents’ active boards.');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Announcement could not be deleted.');
    }
  };

  const handleAcknowledge = async (announcementId: string) => {
    setAcknowledgementError(null);
    setAcknowledgementBusyId(announcementId);
    try {
      await acknowledgeAnnouncement(announcementId);
    } catch (error) {
      setAcknowledgementError(error instanceof Error ? error.message : 'Announcement could not be marked as read.');
    } finally {
      setAcknowledgementBusyId(null);
    }
  };

  const getCategoryBadge = (cat: string) => {
    switch (cat) {
      case 'Maintenance Window':
        return <Badge variant="warning" size="sm" dot>{cat}</Badge>;
      case 'Community Event':
        return <Badge variant="success" size="sm" dot>{cat}</Badge>;
      case 'Urgent Alert':
        return <Badge variant="danger" size="sm" dot>{cat}</Badge>;
      default:
        return <Badge variant="primary" size="sm" dot>{cat}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Announcements & Community Notices
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Building-wide broadcasts, scheduled service outages, and community updates for {activeWorkspace.name}
          </p>
        </div>
        {canPublishAnnouncements && (
          <div className="flex gap-2">
            <Button variant="outline" icon={<Archive className="w-4 h-4" />} onClick={() => setShowArchived((value) => !value)}>{showArchived ? 'Active notices' : 'Archived notices'}</Button>
            {!showArchived && <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setIsModalOpen(true)}>Post Announcement</Button>}
          </div>
        )}
      </div>

      {announcementLoadError && (
        <div role="alert" className="flex items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/20 dark:text-rose-200">
          <span>{announcementLoadError}</span>
          <Button variant="outline" size="sm" onClick={() => void refreshBuildingData()}>Retry</Button>
        </div>
      )}
      {archiveError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{archiveError}</div>}
      {actionError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{actionError}</div>}
      {actionSuccess && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{actionSuccess}</div>}
      {acknowledgementError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{acknowledgementError}</div>}

      {isWorkspaceDataLoading || (showArchived && isLoadingArchived) ? (
        <div role="status" className="rounded-xl border border-[#E3EAE4] p-8 text-center text-sm text-[#78847C]">Loading announcements…</div>
      ) : !announcementLoadError && !archiveError && displayedAnnouncements.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#C7D3CA] p-10 text-center text-sm text-[#78847C]">{showArchived ? 'No archived announcements.' : 'No published announcements yet.'}</div>
      ) : !announcementLoadError && <div className="space-y-4">
        {displayedAnnouncements.map((anc) => (
          <Card
            id={`building-announcement-${anc.id}`}
            key={anc.id}
            className={`space-y-4 transition-all ${
              anc.pinned
                ? 'border-[#234B3A]/40 dark:border-[#8FAF9A]/40 bg-gradient-to-r from-white to-[#E7EFE8]/20 dark:from-[#26372E] dark:to-[#354A3D]/20'
                : ''
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  {anc.pinned && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#D9A66F]">
                      <Pin className="w-3.5 h-3.5 fill-[#D9A66F]" />
                      PINNED NOTICE
                    </span>
                  )}
                  {getCategoryBadge(anc.category)}
                  {anc.targetAudience && (
                    <Badge variant="neutral" size="sm">
                      Audience: {anc.targetAudience.replace('_', ' ')}
                    </Badge>
                  )}
                </div>
                <h3 className="text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">
                  {anc.title}
                </h3>
                <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                  Posted by <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{anc.author || 'Not provided'}</span>{anc.authorRole ? ` (${anc.authorRole})` : ''}{anc.date ? ` • ${anc.date}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {isResident && <Badge variant={anc.isAcknowledged ? 'success' : 'warning'} size="sm">{anc.isAcknowledged ? 'Read' : 'Unread'}</Badge>}
                {canPublishAnnouncements && (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="p-1.5"
                      title="Edit Notice"
                      onClick={() => openEdit(anc)}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="p-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      title="Delete Notice"
                      onClick={() => setDeleteTarget(anc)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                    {showArchived ? (
                      <Button variant="ghost" size="sm" title="Restore Notice" disabled={archiveBusyId === anc.id} onClick={() => void handleRestore(anc)}><RotateCcw className="w-3.5 h-3.5" /></Button>
                    ) : (
                      <Button variant="ghost" size="sm" title="Archive Notice" disabled={archiveBusyId === anc.id} onClick={() => void handleArchive(anc)}><Archive className="w-3.5 h-3.5" /></Button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <p className="text-sm text-[#202B25] dark:text-[#F1F4F0] leading-relaxed">
              {anc.content}
            </p>

            {isResident && !anc.isAcknowledged && (
              <div><Button variant="primary" size="sm" disabled={acknowledgementBusyId === anc.id} isLoading={acknowledgementBusyId === anc.id} onClick={() => void handleAcknowledge(anc.id)}>I’ve Seen This</Button></div>
            )}

            {canPublishAnnouncements && !showArchived && (
              <section aria-label="Acknowledgement tracking" className="rounded-xl border border-[#E3EAE4] dark:border-[#354A3D] bg-[#F7F9F6] dark:bg-[#1D2A23] p-3 text-xs space-y-2">
                <p className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">Acknowledgements: {anc.acknowledgedCount ?? 0} acknowledged · {anc.unacknowledgedCount ?? 0} not acknowledged · {anc.eligibleResidentCount ?? 0} eligible residents</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <p><span className="font-semibold">Acknowledged:</span> {(anc.acknowledgedResidents ?? []).join(', ') || 'No residents yet'}</p>
                  <p><span className="font-semibold">Not acknowledged:</span> {(anc.unacknowledgedResidents ?? []).join(', ') || 'No residents remaining'}</p>
                </div>
              </section>
            )}

            <div className="pt-3 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
              <span className="text-xs text-[#78847C]">Published to {anc.targetAudience === 'ALL_RESIDENTS' ? 'all residents' : anc.targetAudience === 'OWNERS_ONLY' ? 'owners only' : 'the board'}</span>
            </div>
          </Card>
        ))}
      </div>}

      {/* Post Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Publish Community Notice"
        description="Broadcast an announcement to residents and property owners"
      >
        <form onSubmit={handlePost} className="space-y-4">
          <Input
            label="Notice Title"
            placeholder="e.g. Scheduled Fire Sprinkler Flow Test"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
            >
              <option value="General Notice">General Notice</option>
              <option value="Maintenance Window">Maintenance Window</option>
              <option value="Community Event">Community Event</option>
              <option value="Urgent Alert">Urgent Alert</option>
              <option value="Policy Update">Policy Update</option>
            </Select>

            <Select
              label="Target Audience"
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value as any)}
            >
              <option value="ALL_RESIDENTS">All Residents & Owners</option>
              <option value="OWNERS_ONLY">Title Deed Owners Only</option>
              <option value="BOARD_ONLY">Board & Management Only</option>
            </Select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase tracking-wider mb-1.5">
              Notice Content
            </label>
            <textarea
              className="w-full rounded-xl bg-white dark:bg-[#26372E] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] text-sm p-3 outline-none"
              rows={4}
              placeholder="State the time window, contractor details, actions required..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              required
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="pin-check"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="w-4 h-4 text-[#234B3A] rounded border-[#E3EAE4]"
            />
            <label htmlFor="pin-check" className="text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0]">
              Pin to top of announcement feed
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Broadcast Notice
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={!!editTarget}
        onClose={() => setEditTarget(null)}
        title="Edit Community Notice"
        description="Update published announcement details"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <Input
            label="Notice Title"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Category"
              value={editCategory}
              onChange={(e) => setEditCategory(e.target.value as any)}
            >
              <option value="General Notice">General Notice</option>
              <option value="Maintenance Window">Maintenance Window</option>
              <option value="Community Event">Community Event</option>
              <option value="Urgent Alert">Urgent Alert</option>
              <option value="Policy Update">Policy Update</option>
            </Select>

            <Select
              label="Target Audience"
              value={editTargetAudience}
              onChange={(e) => setEditTargetAudience(e.target.value as any)}
            >
              <option value="ALL_RESIDENTS">All Residents & Owners</option>
              <option value="OWNERS_ONLY">Title Deed Owners Only</option>
              <option value="BOARD_ONLY">Board & Management Only</option>
            </Select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase tracking-wider mb-1.5">
              Notice Content
            </label>
            <textarea
              className="w-full rounded-xl bg-white dark:bg-[#26372E] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] text-sm p-3 outline-none"
              rows={4}
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              required
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="edit-pin-check"
              checked={editPinned}
              onChange={(e) => setEditPinned(e.target.checked)}
              className="w-4 h-4 text-[#234B3A] rounded border-[#E3EAE4]"
            />
            <label htmlFor="edit-pin-check" className="text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0]">
              Pin to top of announcement feed
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Save Notice
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete Community Notice"
        description="Archive this announcement and remove it from residents’ active boards. Historical acknowledgements and notifications will be retained."
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-300 text-xs space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <span>Confirm Removal: {deleteTarget.title}</span>
              </div>
              <p>
                This will remove the announcement for all recipients.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={handleDeleteSubmit}>
                Confirm Delete
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
