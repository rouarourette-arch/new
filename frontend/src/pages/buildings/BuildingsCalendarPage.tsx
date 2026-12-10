import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Clock, MapPin, Plus, RefreshCw, AlertCircle, Wrench, ReceiptText, Users } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Tabs } from '../../components/ui/Tabs';
import { useData } from '../../contexts/DataContext';
import { buildingsService } from '../../services/buildingsService';
import { providerService } from '../../services/providerService';
import { canViewInterventions } from '../../services/workspaceNavigation';
import type { AssemblyMeeting, Intervention, CommonContribution } from '../../types';
import { buildBuildingCalendarEvents, calendarEventActions, eventsForCalendarPeriod, projectBuildingCalendarSourceResults, toMeetingIsoDate, type BuildingCalendarEvent } from './buildingsCalendarUtils';

type ViewMode = 'month' | 'week' | 'day';
const localDateInput = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const BuildingsCalendarPage: React.FC = () => {
  const { activeWorkspace, currentUser } = useData();
  const role = activeWorkspace?.role?.toUpperCase() ?? '';
  const canManage = ['OWNER', 'MANAGER', 'WORKSPACE_OWNER', 'WORKSPACE_MANAGER'].includes(role)
    && Boolean(activeWorkspace?.permissions?.includes('meetings:organize') || activeWorkspace?.permissions?.includes('*'));
  const isProvider = role === 'PROVIDER';
  const [events, setEvents] = useState<BuildingCalendarEvent[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadWarning, setLoadWarning] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState('ALL');
  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const requestSequence = useRef(0);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<BuildingCalendarEvent | null>(null);
  const [eventActionError, setEventActionError] = useState<string | null>(null);
  const [isDeletingMeeting, setIsDeletingMeeting] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<BuildingCalendarEvent | null>(null);
  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState(() => localDateInput(new Date()));
  const [eventTime, setEventTime] = useState('18:00');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const loadBuildingEvents = useCallback(async () => {
    if (!activeWorkspace?.id) {
      setEvents([]);
      setLoadError(null);
      return;
    }
    const requestId = ++requestSequence.current;
    setIsLoading(true);
    setLoadError(null);
    setLoadWarning(null);
    try {
      let fetchedMeetings: AssemblyMeeting[] = [];
      let fetchedContributions: CommonContribution[] = [];
      let fetchedInterventions: Intervention[] = [];
      let projectedEvents: BuildingCalendarEvent[] = [];
      let providerAssignmentId: string | undefined;
      let failedSources: string[] = [];
      if (!isProvider) {
        const [interventionsResult, meetingsResult, contributionsResult] = await Promise.allSettled([
          canViewInterventions(activeWorkspace, currentUser?.isPlatformAdmin === true)
            ? buildingsService.getInterventions(activeWorkspace.id)
            : Promise.resolve([] as Intervention[]),
          buildingsService.getMeetings(activeWorkspace.id, currentUser?.id),
          buildingsService.getContributions(activeWorkspace.id),
        ]);
        const projected = projectBuildingCalendarSourceResults([
          interventionsResult,
          meetingsResult,
          contributionsResult,
        ]);
        failedSources = projected.failedSources;
        projectedEvents = projected.events;
        fetchedInterventions = interventionsResult.status === 'fulfilled' ? interventionsResult.value : [];
        fetchedMeetings = meetingsResult.status === 'fulfilled' ? meetingsResult.value : [];
        fetchedContributions = contributionsResult.status === 'fulfilled' ? contributionsResult.value : [];
      } else {
        const assignments = await providerService.getMyAssignments();
        const assignment = assignments.find((item) => item.workspaceId === activeWorkspace.id && item.status === 'APPROVED');
        providerAssignmentId = assignment?.id;
        const assignedOperations = assignment ? await providerService.getOperations(assignment.id) : [];
        fetchedInterventions = assignedOperations.map((operation) => ({
          id: operation.id,
          instructions: operation.instructions ?? '',
          plannedDate: operation.plannedDate,
          status: operation.status,
          progress: operation.progress,
          completedAt: operation.completedAt,
          maintenanceRequestId: operation.maintenanceRequest.id,
          serviceProviderId: '',
          maintenanceRequest: {
            id: operation.maintenanceRequest.id,
            title: operation.maintenanceRequest.title,
            description: operation.maintenanceRequest.description,
            location: operation.maintenanceRequest.apartment?.number
              ? `Apartment ${operation.maintenanceRequest.apartment.number}`
              : operation.maintenanceRequest.locationLabel
                ? `Shared area: ${operation.maintenanceRequest.locationLabel}`
                : 'Shared building area',
          },
        }));
      }
      if (requestId !== requestSequence.current) return;
      if (isProvider) {
        projectedEvents = buildBuildingCalendarEvents(fetchedMeetings, fetchedInterventions, fetchedContributions, false);
        setEvents(projectedEvents.map((event) => ({ ...event, providerAssignmentId })));
      } else {
        setEvents(projectedEvents);
      }
      if (failedSources.length) {
        console.warn(`Failed to load building calendar sources: ${failedSources.join(', ')}`);
        if (failedSources.length === 3) {
          setLoadError('Calendar data could not be loaded. Please try again.');
        } else {
          setLoadWarning(`Some calendar items may be missing because ${failedSources.join(', ')} could not be loaded.`);
        }
      }
    } catch (error) {
      console.warn('Failed to load building calendar:', error);
      if (requestId === requestSequence.current) {
        setEvents([]);
        setLoadError('Calendar data could not be loaded. Please try again.');
      }
    } finally {
      if (requestId === requestSequence.current) setIsLoading(false);
    }
  }, [activeWorkspace?.id, currentUser?.id, isProvider]);

  useEffect(() => {
    setEvents([]);
    setCurrentDate(new Date());
    void loadBuildingEvents();
    return () => { requestSequence.current += 1; };
  }, [loadBuildingEvents, activeWorkspace?.id]);

  const manageOpen = (date?: string) => {
    if (!canManage) return;
    setEditingMeeting(null);
    setTitle('');
    setDescription('');
    setEventDate(date || localDateInput(currentDate));
    setEventTime('18:00');
    setFormError(null);
    setIsModalOpen(true);
  };

  const editMeeting = (event: BuildingCalendarEvent) => {
    setSelectedEvent(null);
    setEditingMeeting(event);
    setTitle(event.title);
    setDescription(event.description ?? '');
    setEventDate(event.date);
    setEventTime(event.time ?? '12:00');
    setFormError(null);
    setIsModalOpen(true);
  };

  const saveMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    const meetingDate = toMeetingIsoDate(eventDate, eventTime);
    if (!title.trim() || !meetingDate) {
      setFormError('Enter a meeting title and a valid date and time.');
      return;
    }
    if (!activeWorkspace?.id) return;
    setIsSaving(true);
    setFormError(null);
    try {
      if (editingMeeting) {
        await buildingsService.updateMeeting(activeWorkspace.id, editingMeeting.rawId, {
          title: title.trim(), description: description.trim() || undefined, meetingDate,
        });
      } else {
        await buildingsService.createMeeting(activeWorkspace.id, {
          title: title.trim(), description: description.trim() || undefined, meetingDate,
        });
      }
      setIsModalOpen(false);
      await loadBuildingEvents();
    } catch (error: any) {
      setFormError(error?.response?.data?.message || error?.message || 'The meeting could not be saved.');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteMeeting = async (event: BuildingCalendarEvent) => {
    if (!canManage || event.sourceType !== 'MEETING' || !activeWorkspace?.id) return;
    if (!window.confirm(`Permanently delete the meeting “${event.title}”? This cannot be undone.`)) return;
    setIsDeletingMeeting(true);
    setEventActionError(null);
    try {
      await buildingsService.deleteMeeting(activeWorkspace.id, event.rawId);
      setSelectedEvent(null);
      await loadBuildingEvents();
    } catch (error) {
      console.error('Failed to delete building meeting:', error);
      setEventActionError(error instanceof Error ? error.message : 'The meeting could not be deleted.');
    } finally {
      setIsDeletingMeeting(false);
    }
  };

  const goToPeriod = (amount: number) => setCurrentDate((current) => {
    const next = new Date(current);
    if (viewMode === 'month') next.setMonth(next.getMonth() + amount);
    else next.setDate(next.getDate() + amount * (viewMode === 'week' ? 7 : 1));
    return next;
  });

  const periodEvents = useMemo(() => eventsForCalendarPeriod(events, selectedType, viewMode, currentDate), [events, selectedType, viewMode, currentDate]);
  const monthLabel = currentDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const dateLabel = currentDate.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const monthDays = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const count = new Date(year, month + 1, 0).getDate();
    return [
      ...Array.from<null>({ length: firstWeekday }).fill(null),
      ...Array.from({ length: count }, (_, index) => index + 1),
    ];
  }, [currentDate]);

  const typeLabel = (type: BuildingCalendarEvent['type']) => type === 'MEETING' ? 'Building meeting'
    : type === 'MAINTENANCE' ? 'Scheduled maintenance' : 'Contribution deadline';
  const eventBadge = (type: BuildingCalendarEvent['type']) => <Badge variant={type === 'MEETING' ? 'primary' : type === 'MAINTENANCE' ? 'warning' : 'success'} size="sm" dot>{typeLabel(type)}</Badge>;
  const selectedEventActions = selectedEvent ? calendarEventActions(selectedEvent, role, canManage) : null;
  const sortedVisibleEvents = [...periodEvents].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">Master Building Calendar</h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            {isProvider ? 'Scheduled work assigned to your provider account.' : `Meetings, scheduled work and contribution deadlines for ${activeWorkspace?.name ?? 'this building'}.`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" icon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />} onClick={() => void loadBuildingEvents()} disabled={isLoading}>Refresh</Button>
          {canManage && <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => manageOpen()}>Schedule Meeting</Button>}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#202B25] p-4 rounded-2xl border border-[#E3EAE4] dark:border-[#354A3D]">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-[#F3F5F2] dark:bg-[#1D2A23] p-1 rounded-xl border border-[#E3EAE4] dark:border-[#354A3D]">
            <button onClick={() => goToPeriod(-1)} className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-[#26372E]" aria-label="Previous period"><ChevronLeft className="w-4 h-4" /></button>
            <button onClick={() => setCurrentDate(new Date())} className="px-3 py-1 text-xs font-bold rounded-lg hover:bg-white dark:hover:bg-[#26372E]">Today</button>
            <button onClick={() => goToPeriod(1)} className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-[#26372E]" aria-label="Next period"><ChevronRight className="w-4 h-4" /></button>
          </div>
          <h2 className="text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">{viewMode === 'month' ? monthLabel : dateLabel}</h2>
        </div>
        <div className="flex items-center bg-[#F3F5F2] dark:bg-[#1D2A23] p-1 rounded-xl border border-[#E3EAE4] dark:border-[#354A3D]">
          {(['month', 'week', 'day'] as const).map((mode) => <button key={mode} onClick={() => setViewMode(mode)} className={`px-3 py-1 text-xs font-bold rounded-lg capitalize ${viewMode === mode ? 'bg-[#234B3A] text-white shadow-sm' : 'text-[#78847C]'}`}>{mode}</button>)}
        </div>
      </div>

      {!isProvider && <Tabs activeTab={selectedType} onChange={setSelectedType} tabs={[
        { id: 'ALL', label: 'All Events', count: events.length },
        { id: 'MEETING', label: 'Meetings' },
        { id: 'MAINTENANCE', label: 'Maintenance' },
        { id: 'CONTRIBUTION', label: 'Contribution Deadlines' },
      ]} />}

      {loadWarning && <Card role="status" className="border-amber-200 bg-amber-50 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">{loadWarning}</Card>}
      {loadError ? <Card className="flex items-center justify-between gap-4 border border-rose-200 dark:border-rose-900">
        <div className="flex items-center gap-3 text-sm text-rose-700 dark:text-rose-300"><AlertCircle className="w-5 h-5 shrink-0" />{loadError}</div>
        <Button variant="outline" size="sm" onClick={() => void loadBuildingEvents()} disabled={isLoading}>Retry</Button>
      </Card> : isLoading && events.length === 0 ? <Card className="py-14 text-center text-sm text-[#78847C]">Loading building calendar…</Card> : (
        <>
          {viewMode === 'month' ? <Card padding="none" className="overflow-hidden">
            <div className="grid grid-cols-7 text-center font-bold text-xs uppercase tracking-wider py-3 bg-[#F3F5F2]/80 dark:bg-[#1D2A23] text-[#78847C] border-b border-[#E3EAE4] dark:border-[#354A3D]">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <span key={day}>{day}</span>)}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
              {monthDays.map((day, index) => {
                if (day === null) return <div key={`blank-${index}`} className="min-h-[110px] bg-black/[0.01] dark:bg-white/[0.01] p-2" />;
                const date = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const dayEvents = eventsForCalendarPeriod(events, selectedType, 'day', new Date(currentDate.getFullYear(), currentDate.getMonth(), day));
                return <div key={date} className="min-h-[110px] p-2 flex flex-col gap-1 group">
                  <div className="flex items-center justify-between"><span className={`text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full ${date === localDateInput(new Date()) ? 'bg-[#234B3A] text-white' : ''}`}>{day}</span>
                    {canManage && <button onClick={() => manageOpen(date)} title="Schedule a meeting" className="opacity-0 group-hover:opacity-100 p-1 text-[#234B3A] rounded"><Plus className="w-3.5 h-3.5" /></button>}
                  </div>
                  <div className="space-y-1 overflow-hidden">{dayEvents.slice(0, 3).map((event) => <button key={event.id} onClick={() => { setSelectedEvent(event); setEventActionError(null); }} className={`block w-full text-left text-[10px] px-1.5 py-0.5 rounded truncate font-medium ${event.type === 'MEETING' ? 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-300' : event.type === 'MAINTENANCE' ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300' : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'}`} title={event.title}>{event.title}</button>)}{dayEvents.length > 3 && <span className="text-[9px] text-[#78847C]">+{dayEvents.length - 3} more</span>}</div>
                </div>;
              })}
            </div>
          </Card> : sortedVisibleEvents.length === 0 ? <Card className="text-center py-12 space-y-3">
            <CalendarIcon className="w-10 h-10 mx-auto text-[#78847C] opacity-50" />
            <h3 className="text-base font-semibold text-[#202B25] dark:text-[#F1F4F0]">No events in this {viewMode}</h3>
            {canManage && <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => manageOpen()}>Schedule Meeting</Button>}
          </Card> : <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {sortedVisibleEvents.map((event) => <Card key={event.id} className="flex flex-col justify-between gap-4">
              <div className="space-y-3"><div className="flex items-start justify-between gap-3"><div><button className="text-left text-base font-bold text-[#202B25] dark:text-[#F1F4F0] hover:underline" onClick={() => { setSelectedEvent(event); setEventActionError(null); }}>{event.title}</button><div className="flex items-center gap-2 text-xs text-[#234B3A] dark:text-[#8FAF9A] mt-1"><MapPin className="w-3.5 h-3.5" /><span>{event.location || (event.type === 'MEETING' ? 'Building meeting' : 'Building')}</span></div></div>{eventBadge(event.type)}</div>
                {event.description && <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] leading-relaxed">{event.description}</p>}
                <div className="flex items-center justify-between text-xs text-[#78847C]"><span className="flex items-center gap-1.5"><CalendarIcon className="w-3.5 h-3.5" />{new Date(`${event.date}T12:00:00`).toLocaleDateString()}</span><span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />{event.time || 'All day'}</span></div>
                {event.organizer && <div className="text-xs text-[#78847C]">{event.organizer}</div>}
              </div>
              <div className="pt-3 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                {event.type === 'MAINTENANCE' ? <Link to={isProvider && event.providerAssignmentId ? `/app/provider/assignments/${encodeURIComponent(event.providerAssignmentId)}` : `/app/buildings/maintenance?interventionId=${encodeURIComponent(event.rawId)}${event.maintenanceRequestId ? `&requestId=${encodeURIComponent(event.maintenanceRequestId)}` : ''}`} className="text-xs text-[#234B3A] dark:text-[#8FAF9A] flex gap-1.5 items-center"><Wrench className="w-3.5 h-3.5" />{isProvider ? 'Open assigned work' : 'Open maintenance'}</Link> : event.type === 'CONTRIBUTION' ? <Link to={`/app/buildings/contributions?contributionId=${encodeURIComponent(event.sourceRecordIds?.[0] ?? event.rawId)}`} className="text-xs text-[#234B3A] dark:text-[#8FAF9A] flex gap-1.5 items-center"><ReceiptText className="w-3.5 h-3.5" />Open contributions</Link> : <Link to={`/app/buildings/meetings?meetingId=${encodeURIComponent(event.rawId)}`} className="text-xs text-[#234B3A] dark:text-[#8FAF9A] flex gap-1.5 items-center"><Users className="w-3.5 h-3.5" />Open building meetings</Link>}
                <Button variant="outline" size="sm" onClick={() => { setSelectedEvent(event); setEventActionError(null); }}>Details</Button>
              </div>
            </Card>)}
          </div>}
          {viewMode === 'month' && periodEvents.length === 0 && <p className="text-center text-sm text-[#78847C]">No events in this month.</p>}
        </>
      )}

      <Modal
        isOpen={Boolean(selectedEvent)}
        onClose={() => { setSelectedEvent(null); setEventActionError(null); }}
        title={selectedEvent?.title ?? 'Calendar event'}
        description="Event details and available actions"
      >
        {selectedEvent && <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">{eventBadge(selectedEvent.type)}<Badge variant="neutral" size="sm">{selectedEvent.status.replace(/_/g, ' ') || 'Status unavailable'}</Badge></div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div><dt className="text-xs font-semibold uppercase text-[#78847C]">Date and time</dt><dd className="mt-1 text-[#202B25] dark:text-[#F1F4F0]">{new Date(`${selectedEvent.date}T12:00:00`).toLocaleDateString()}{selectedEvent.time ? ` · ${selectedEvent.time}` : ' · All day'}</dd></div>
            <div><dt className="text-xs font-semibold uppercase text-[#78847C]">Source module</dt><dd className="mt-1 text-[#202B25] dark:text-[#F1F4F0]">{selectedEvent.sourceType === 'MEETING' ? 'Building Meetings' : selectedEvent.sourceType === 'INTERVENTION' ? 'Maintenance Dispatch' : 'Common Contributions'}</dd></div>
            {selectedEvent.location && <div><dt className="text-xs font-semibold uppercase text-[#78847C]">Location</dt><dd className="mt-1 text-[#202B25] dark:text-[#F1F4F0]">{selectedEvent.location}</dd></div>}
            {selectedEvent.organizer && <div><dt className="text-xs font-semibold uppercase text-[#78847C]">Assigned to</dt><dd className="mt-1 text-[#202B25] dark:text-[#F1F4F0]">{selectedEvent.organizer}</dd></div>}
          </dl>
          {selectedEvent.description && <div><h4 className="text-xs font-semibold uppercase text-[#78847C]">Description</h4><p className="mt-1 text-sm text-[#202B25] dark:text-[#F1F4F0] whitespace-pre-wrap">{selectedEvent.description}</p></div>}
          {eventActionError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{eventActionError}</div>}
          <div className="flex flex-wrap justify-end gap-2 border-t border-[#E3EAE4] dark:border-[#354A3D] pt-4">
            {selectedEventActions?.canEdit && <>
              <Button variant="outline" onClick={() => editMeeting(selectedEvent)}>Edit</Button>
              <Button variant="outline" disabled={isDeletingMeeting} onClick={() => void deleteMeeting(selectedEvent)}>{isDeletingMeeting ? 'Deleting…' : 'Delete meeting'}</Button>
            </>}
            {selectedEventActions && <Link to={selectedEventActions.sourcePath}><Button variant={selectedEvent.sourceType === 'MEETING' ? 'outline' : 'primary'}>{selectedEventActions.sourceAction}</Button></Link>}
            <Button variant="ghost" onClick={() => setSelectedEvent(null)}>Close</Button>
          </div>
        </div>}
      </Modal>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingMeeting ? 'Edit Building Meeting' : 'Schedule Building Meeting'} description="Meetings are stored and managed through the existing Building Meetings workflow.">
        <form onSubmit={saveMeeting} className="space-y-4">
          {formError && <div className="flex items-center gap-2 p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl"><AlertCircle className="w-4 h-4 shrink-0" />{formError}</div>}
          <Input label="Meeting title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={160} />
          <Input label="Date" type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} required />
          <Input label="Local time" type="time" value={eventTime} onChange={(e) => setEventTime(e.target.value)} required />
          <div><label className="block text-xs font-semibold text-[#78847C] uppercase tracking-wider mb-1.5">Agenda / description</label><textarea className="w-full rounded-xl bg-white dark:bg-[#26372E] border border-[#E3EAE4] dark:border-[#354A3D] text-sm p-3 outline-none" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
          <div className="flex justify-end gap-3 pt-3"><Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)}>Close</Button><Button variant="primary" type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : editingMeeting ? 'Save Changes' : 'Add Meeting'}</Button></div>
        </form>
      </Modal>
    </div>
  );
};
