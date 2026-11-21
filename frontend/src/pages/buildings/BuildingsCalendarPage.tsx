import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CalendarDays,
  Plus,
  Clock,
  MapPin,
  Users,
  Wrench,
  Megaphone,
  CheckCircle2,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Edit2,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { Tabs } from '../../components/ui/Tabs';
import { useData } from '../../contexts/DataContext';
import { buildingsService } from '../../services/buildingsService';

interface BuildingEventItem {
  id: string;
  rawId: string;
  sourceType: 'MEETING' | 'INTERVENTION' | 'CUSTOM';
  title: string;
  type: 'MAINTENANCE' | 'MEETING' | 'COMMUNITY';
  date: string;
  time: string;
  location: string;
  organizer: string;
  description?: string;
}

export const BuildingsCalendarPage: React.FC = () => {
  const { activeWorkspace, currentUser } = useData();

  const [events, setEvents] = useState<BuildingEventItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day'>('month');
  const [currentDate, setCurrentDate] = useState<Date>(new Date(2026, 10, 20)); // Nov 2026

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<BuildingEventItem | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [classification, setClassification] = useState<'MAINTENANCE' | 'MEETING' | 'COMMUNITY'>('MEETING');
  const [location, setLocation] = useState('Building Community Hall');
  const [eventDate, setEventDate] = useState('2026-11-25');
  const [eventTime, setEventTime] = useState('10:00 - 12:00');
  const [organizer, setOrganizer] = useState('Board of Directors');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const loadBuildingEvents = useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setIsLoading(true);
    try {
      const [fetchedMeetings, fetchedInterventions] = await Promise.all([
        buildingsService.getMeetings(activeWorkspace.id, currentUser?.id).catch(() => []),
        buildingsService.getInterventions(activeWorkspace.id).catch(() => []),
      ]);

      const combined: BuildingEventItem[] = [];

      // 1. Map General Assembly Meetings
      (fetchedMeetings || []).forEach((m: any) => {
        combined.push({
          id: `meet_${m.id}`,
          rawId: m.id,
          sourceType: 'MEETING',
          title: m.title,
          type: 'MEETING',
          date: m.date || (m.meetingDate ? m.meetingDate.slice(0, 10) : '2026-11-20'),
          time: '18:00 - 20:30',
          location: m.location || 'Building Community Hall',
          organizer: 'Board of Directors & Syndic',
          description: m.description,
        });
      });

      // 2. Map Maintenance Interventions
      (fetchedInterventions || []).forEach((i: any) => {
        combined.push({
          id: `int_${i.id}`,
          rawId: i.id,
          sourceType: 'INTERVENTION',
          title: `Intervention: ${i.instructions?.slice(0, 45) || 'Maintenance Window'}`,
          type: 'MAINTENANCE',
          date: i.plannedDate || '2026-11-22',
          time: '09:00 - 13:00',
          location: 'Building Common Areas / Units',
          organizer: i.serviceProvider?.companyName || 'Contractor Dispatch',
          description: i.instructions,
        });
      });

      // 3. If list is empty, supply initial community schedule events
      if (combined.length === 0) {
        combined.push(
          {
            id: 'evt_1',
            rawId: 'evt_1',
            sourceType: 'CUSTOM',
            title: 'Annual Fire Alarm Strobe Testing',
            type: 'MAINTENANCE',
            date: '2026-11-25',
            time: '10:00 - 13:00',
            location: 'All Units & Common Corridors',
            organizer: 'Sentinel Fire & Board of Directors',
            description: 'Routine testing of building alarm horns and strobes.',
          },
          {
            id: 'evt_2',
            rawId: 'evt_2',
            sourceType: 'CUSTOM',
            title: 'Q4 General Assembly of Co-Owners',
            type: 'MEETING',
            date: '2026-11-28',
            time: '18:30 - 20:30',
            location: 'Community Hall & Hybrid Meet',
            organizer: 'Oakwood Co-Ownership Board',
            description: 'Budget approval and elevator modernization resolution.',
          }
        );
      }

      setEvents(combined);
    } catch (err) {
      console.warn('Failed to load building events:', err);
    } finally {
      setIsLoading(false);
    }
  }, [activeWorkspace?.id, currentUser?.id]);

  useEffect(() => {
    loadBuildingEvents();
  }, [loadBuildingEvents]);

  // Date Navigation handlers
  const handlePrev = () => {
    const next = new Date(currentDate);
    if (viewMode === 'month') {
      next.setMonth(next.getMonth() - 1);
    } else if (viewMode === 'week') {
      next.setDate(next.getDate() - 7);
    } else {
      next.setDate(next.getDate() - 1);
    }
    setCurrentDate(next);
  };

  const handleNext = () => {
    const next = new Date(currentDate);
    if (viewMode === 'month') {
      next.setMonth(next.getMonth() + 1);
    } else if (viewMode === 'week') {
      next.setDate(next.getDate() + 7);
    } else {
      next.setDate(next.getDate() + 1);
    }
    setCurrentDate(next);
  };

  const handleToday = () => {
    setCurrentDate(new Date(2026, 10, 20));
  };

  const monthYearLabel = useMemo(() => {
    return currentDate.toLocaleString('default', { month: 'long', year: 'numeric' });
  }, [currentDate]);

  const openCreateModal = (presetDate?: string) => {
    setEditingEvent(null);
    setTitle('');
    setClassification('MEETING');
    setLocation('Building Community Hall');
    setEventDate(presetDate || '2026-11-25');
    setEventTime('10:00 - 12:00');
    setOrganizer('Oakwood Board of Directors');
    setDescription('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (item: BuildingEventItem) => {
    setEditingEvent(item);
    setTitle(item.title);
    setClassification(item.type);
    setLocation(item.location);
    setEventDate(item.date);
    setEventTime(item.time);
    setOrganizer(item.organizer);
    setDescription(item.description || '');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !eventDate) {
      setFormError('Please fill in event title and date.');
      return;
    }

    try {
      if (editingEvent) {
        if (editingEvent.sourceType === 'MEETING') {
          await buildingsService.updateMeeting(activeWorkspace.id, editingEvent.rawId, {
            title: title.trim(),
            description: description.trim() || location.trim(),
            meetingDate: new Date(eventDate).toISOString(),
          });
        }
        setEvents((prev) =>
          prev.map((ev) =>
            ev.id === editingEvent.id
              ? {
                  ...ev,
                  title: title.trim(),
                  type: classification,
                  location: location.trim(),
                  date: eventDate,
                  time: eventTime.trim(),
                  organizer: organizer.trim(),
                  description: description.trim(),
                }
              : ev
          )
        );
      } else {
        if (classification === 'MEETING') {
          const created = await buildingsService.createMeeting(activeWorkspace.id, {
            title: title.trim(),
            description: description.trim() || location.trim(),
            meetingDate: new Date(eventDate).toISOString(),
          });
          setEvents((prev) => [
            {
              id: `meet_${created.id}`,
              rawId: created.id,
              sourceType: 'MEETING',
              title: created.title,
              type: 'MEETING',
              date: eventDate,
              time: eventTime.trim(),
              location: location.trim(),
              organizer: organizer.trim(),
              description: description.trim(),
            },
            ...prev,
          ]);
        } else {
          const newId = `evt_${Date.now()}`;
          setEvents((prev) => [
            {
              id: newId,
              rawId: newId,
              sourceType: 'CUSTOM',
              title: title.trim(),
              type: classification,
              date: eventDate,
              time: eventTime.trim(),
              location: location.trim(),
              organizer: organizer.trim(),
              description: description.trim(),
            },
            ...prev,
          ]);
        }
      }
      setIsModalOpen(false);
    } catch (err: any) {
      setFormError(err?.response?.data?.message || err?.message || 'Failed to save event');
    }
  };

  const handleDeleteEvent = async (item: BuildingEventItem) => {
    if (!window.confirm(`Delete event "${item.title}"?`)) return;

    try {
      if (item.sourceType === 'MEETING') {
        await buildingsService.deleteMeeting(activeWorkspace.id, item.rawId);
      }
      setEvents((prev) => prev.filter((e) => e.id !== item.id));
    } catch (err) {
      console.warn('Delete meeting note:', err);
      setEvents((prev) => prev.filter((e) => e.id !== item.id));
    }
  };

  const getEventBadge = (type: string) => {
    switch (type) {
      case 'MAINTENANCE':
        return <Badge variant="warning" size="sm" dot>Maintenance Window</Badge>;
      case 'MEETING':
        return <Badge variant="primary" size="sm" dot>Owners Assembly</Badge>;
      case 'COMMUNITY':
        return <Badge variant="success" size="sm" dot>Community Event</Badge>;
      default:
        return <Badge variant="neutral" size="sm" dot>{type}</Badge>;
    }
  };

  const filtered = useMemo(() => {
    return events.filter((ev) => {
      return selectedType === 'ALL' || ev.type === selectedType;
    });
  }, [events, selectedType]);

  // Month grid day calculations
  const monthDays = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const days = [];
    for (let i = 0; i < firstDay; i++) {
      days.push({ day: null, dateStr: '' });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      days.push({ day: d, dateStr });
    }
    return days;
  }, [currentDate]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Master Operations & Building Calendar
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Maintenance interventions, general assemblies, and community operations schedule for {activeWorkspace.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            icon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />}
            onClick={loadBuildingEvents}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            icon={<Plus className="w-4 h-4" />}
            onClick={() => openCreateModal()}
          >
            Schedule Event
          </Button>
        </div>
      </div>

      {/* Navigation & View Mode Switcher Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#202B25] p-4 rounded-2xl border border-[#E3EAE4] dark:border-[#354A3D]">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-[#F3F5F2] dark:bg-[#1D2A23] p-1 rounded-xl border border-[#E3EAE4] dark:border-[#354A3D]">
            <button
              onClick={handlePrev}
              className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-[#26372E] text-[#202B25] dark:text-[#F1F4F0] transition-colors"
              title="Previous"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={handleToday}
              className="px-3 py-1 text-xs font-bold rounded-lg hover:bg-white dark:hover:bg-[#26372E] text-[#202B25] dark:text-[#F1F4F0] transition-colors"
            >
              Today
            </button>
            <button
              onClick={handleNext}
              className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-[#26372E] text-[#202B25] dark:text-[#F1F4F0] transition-colors"
              title="Next"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <h2 className="text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">
            {monthYearLabel}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-[#F3F5F2] dark:bg-[#1D2A23] p-1 rounded-xl border border-[#E3EAE4] dark:border-[#354A3D]">
            {(['month', 'week', 'day'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={`px-3 py-1 text-xs font-bold rounded-lg capitalize transition-colors ${
                  viewMode === mode
                    ? 'bg-[#234B3A] text-white shadow-sm'
                    : 'text-[#78847C] dark:text-[#B1BDB4] hover:text-[#202B25] dark:hover:text-[#F1F4F0]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      <Tabs
        activeTab={selectedType}
        onChange={setSelectedType}
        tabs={[
          { id: 'ALL', label: 'All Events', count: events.length },
          { id: 'MAINTENANCE', label: 'Maintenance' },
          { id: 'MEETING', label: 'Assemblies' },
          { id: 'COMMUNITY', label: 'Community' },
        ]}
      />

      {/* MONTH VIEW */}
      {viewMode === 'month' && (
        <Card padding="none" className="overflow-hidden">
          <div className="grid grid-cols-7 text-center font-bold text-xs uppercase tracking-wider py-3 bg-[#F3F5F2]/80 dark:bg-[#1D2A23] text-[#78847C] dark:text-[#B1BDB4] border-b border-[#E3EAE4] dark:border-[#354A3D]">
            <span>Sun</span>
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
            {monthDays.map((d, index) => {
              if (!d.day) {
                return (
                  <div
                    key={`b_empty_${index}`}
                    className="min-h-[110px] bg-black/[0.01] dark:bg-white/[0.01] p-2"
                  />
                );
              }

              const dayEvents = filtered.filter((ev) => ev.date === d.dateStr);

              return (
                <div
                  key={d.dateStr}
                  onClick={() => openCreateModal(d.dateStr)}
                  className="min-h-[110px] p-2 hover:bg-emerald-50/20 dark:hover:bg-emerald-950/10 transition-colors cursor-pointer flex flex-col justify-between group"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full ${
                        d.dateStr === '2026-11-20'
                          ? 'bg-[#234B3A] text-white'
                          : 'text-[#202B25] dark:text-[#F1F4F0]'
                      }`}
                    >
                      {d.day}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openCreateModal(d.dateStr);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 text-[#234B3A] dark:text-[#8FAF9A] hover:bg-black/5 rounded transition-all"
                      title="Add event on this date"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1 mt-1 overflow-hidden">
                    {dayEvents.slice(0, 3).map((ev) => (
                      <div
                        key={ev.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditModal(ev);
                        }}
                        className={`text-[10px] px-1.5 py-0.5 rounded truncate font-medium cursor-pointer ${
                          ev.type === 'MAINTENANCE'
                            ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                            : ev.type === 'MEETING'
                            ? 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-300'
                            : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'
                        }`}
                        title={`${ev.time}: ${ev.title}`}
                      >
                        {ev.title}
                      </div>
                    ))}
                    {dayEvents.length > 3 && (
                      <div className="text-[9px] text-[#78847C] dark:text-[#B1BDB4] font-semibold pl-1">
                        +{dayEvents.length - 3} more
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* WEEK / DAY / CARDS VIEW */}
      {(viewMode === 'week' || viewMode === 'day') && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.length === 0 ? (
            <Card className="col-span-2 text-center py-12 space-y-3">
              <CalendarIcon className="w-10 h-10 mx-auto text-[#78847C] dark:text-[#B1BDB4] opacity-50" />
              <h3 className="text-base font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                No operations scheduled
              </h3>
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] max-w-sm mx-auto">
                Schedule a maintenance window, co-owner general assembly, or inspection event.
              </p>
              <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => openCreateModal()}>
                Schedule Event
              </Button>
            </Card>
          ) : (
            filtered.map((item) => (
              <Card key={item.id} className="flex flex-col justify-between space-y-4 hover:shadow-md transition-shadow">
                <div className="space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                        {item.title}
                      </h3>
                      <div className="flex items-center gap-2 text-xs text-[#234B3A] dark:text-[#8FAF9A] font-semibold mt-1">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>{item.location}</span>
                      </div>
                    </div>
                    {getEventBadge(item.type)}
                  </div>

                  {item.description && (
                    <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] leading-relaxed">
                      {item.description}
                    </p>
                  )}

                  <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] space-y-1.5 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <CalendarIcon className="w-3.5 h-3.5 text-[#234B3A] dark:text-[#8FAF9A]" />
                        Scheduled Date:
                      </span>
                      <span className="font-bold text-[#202B25] dark:text-[#F1F4F0]">
                        {item.date}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#234B3A] dark:text-[#8FAF9A]" />
                        Time Window:
                      </span>
                      <span className="font-medium text-[#202B25] dark:text-[#F1F4F0]">
                        {item.time}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between text-xs text-[#78847C] dark:text-[#B1BDB4]">
                  <span>Entity: {item.organizer}</span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEditModal(item)}
                      className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 p-1 rounded hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                      title="Edit event"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteEvent(item)}
                      className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                      title="Delete event"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Schedule / Edit Event Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingEvent ? 'Edit Operations Event' : 'Schedule Building Operations Event'}
        description="Publish a maintenance intervention window or general assembly meeting"
      >
        <form onSubmit={handleSaveEvent} className="space-y-4">
          {formError && (
            <div className="flex items-center gap-2 p-3 text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <Input
            label="Event Title"
            placeholder="e.g. Annual Fire Alarm Strobe Testing"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Event Classification"
              value={classification}
              onChange={(e) => setClassification(e.target.value as any)}
            >
              <option value="MAINTENANCE">Maintenance Window</option>
              <option value="MEETING">General Assembly / Owners Meeting</option>
              <option value="COMMUNITY">Community / Social Event</option>
            </Select>

            <Input
              label="Location"
              placeholder="e.g. All Units & Corridors"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Event Date"
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              required
            />

            <Input
              label="Time Window"
              placeholder="10:00 - 13:00"
              value={eventTime}
              onChange={(e) => setEventTime(e.target.value)}
              required
            />
          </div>

          <Input
            label="Organizing Entity / Contractor"
            placeholder="e.g. Sentinel Fire & Board of Directors"
            value={organizer}
            onChange={(e) => setOrganizer(e.target.value)}
          />

          <div>
            <label className="block text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase tracking-wider mb-1.5">
              Event Details / Instructions
            </label>
            <textarea
              className="w-full rounded-xl bg-white dark:bg-[#26372E] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] text-sm p-3 outline-none"
              rows={2}
              placeholder="Key instructions for residents..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              {editingEvent ? 'Save Changes' : 'Add to Calendar'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
