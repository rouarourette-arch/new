import React, { useState, useMemo } from 'react';
import {
  CalendarDays,
  Plus,
  Clock,
  MapPin,
  Users,
  Wrench,
  DollarSign,
  CheckCircle2,
  Trash2,
  Edit2,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { Tabs } from '../../components/ui/Tabs';
import { useData } from '../../contexts/DataContext';

export const LivingCalendarPage: React.FC = () => {
  const {
    calendarEvents,
    addCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
    tasks,
    bills,
    reservations,
    activeWorkspace,
    currentUser,
  } = useData();

  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day'>('month');
  const [currentDate, setCurrentDate] = useState<Date>(new Date(2026, 10, 20)); // Nov 2026

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<any | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('Household');
  const [startDate, setStartDate] = useState('2026-11-20T10:00');
  const [endDate, setEndDate] = useState('2026-11-20T12:00');
  const [description, setDescription] = useState('');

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

  // Unified items
  const unifiedEvents = useMemo(() => {
    return [
      ...calendarEvents.map((e) => ({
        id: e.id,
        rawId: e.id,
        title: e.title,
        date: e.date || '2026-11-20',
        time: e.time || '10:00',
        type: 'EVENT',
        location: e.location || 'Location not provided',
        description: e.description,
        organizer: e.organizer || 'Roommate',
        isDbEvent: true,
      })),
      ...tasks
        .filter((t) => t.dueDate)
        .map((t) => ({
          id: `task_${t.id}`,
          rawId: t.id,
          title: `Chore: ${t.title}`,
          date: t.dueDate,
          time: 'All Day',
          type: 'TASK',
          location: t.area || 'Location not provided',
          description: t.description || 'Description not provided',
          organizer: t.assignedToName || 'Assignee not provided',
          isDbEvent: false,
        })),
      ...bills
        .filter((b) => b.dueDate)
        .map((b) => ({
          id: `bill_${b.id}`,
          rawId: b.id,
          title: `Bill Due: ${b.title} ($${b.amount})`,
          date: b.dueDate,
          time: 'Deadline',
          type: 'BILL',
          location: 'Shared Expenses',
          description: `Split due for ${b.frequency}`,
          organizer: 'Household Ledger',
          isDbEvent: false,
        })),
      ...reservations
        .filter((r) => r.status === 'CONFIRMED')
        .map((r) => ({
          id: `res_${r.id}`,
          rawId: r.id,
          title: `Space Booking: ${r.title}`,
          date: r.startTime ? r.startTime.slice(0, 10) : '2026-11-20',
          time: r.startTime ? r.startTime.slice(11, 16) : '18:00',
          type: 'RESERVATION',
          location: r.facility?.name || 'Facility not provided',
          description: r.notes || 'Reservation details not provided',
          organizer: r.reserver?.fullName || 'Name not provided',
          isDbEvent: false,
        })),
    ];
  }, [calendarEvents, tasks, bills, reservations]);

  const filtered = useMemo(() => {
    return unifiedEvents.filter((ev) => {
      return selectedType === 'ALL' || ev.type === selectedType;
    });
  }, [unifiedEvents, selectedType]);

  const openCreateModal = (presetDate?: string) => {
    setEditingEvent(null);
    setTitle('');
    setLocation('Household');
    const d = presetDate || currentDate.toISOString().slice(0, 10);
    setStartDate(`${d}T10:00`);
    setEndDate(`${d}T12:00`);
    setDescription('');
    setIsModalOpen(true);
  };

  const openEditModal = (item: any) => {
    if (!item.isDbEvent) return;
    setEditingEvent(item);
    setTitle(item.title);
    setLocation(item.location || '');
    setStartDate(`${item.date}T${item.time}`);
    setEndDate(`${item.date}T12:00`);
    setDescription(item.description || '');
    setIsModalOpen(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startDate) return;

    if (editingEvent) {
      await updateCalendarEvent?.(editingEvent.rawId, {
        title: title.trim(),
        location: location.trim(),
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate).toISOString(),
        description: description.trim(),
      });
    } else {
      await addCalendarEvent?.({
        title: title.trim(),
        location: location.trim(),
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate).toISOString(),
        description: description.trim(),
      });
    }

    setIsModalOpen(false);
  };

  const handleDelete = async (id: string, isDbEvent: boolean) => {
    if (!isDbEvent) return;
    if (window.confirm('Delete this calendar event?')) {
      await deleteCalendarEvent?.(id);
    }
  };

  const getEventBadge = (type: string) => {
    switch (type) {
      case 'TASK':
        return <Badge variant="warning" size="sm" dot>Chore Due</Badge>;
      case 'BILL':
        return <Badge variant="danger" size="sm" dot>Bill Due</Badge>;
      case 'RESERVATION':
        return <Badge variant="primary" size="sm" dot>Facility Booking</Badge>;
      default:
        return <Badge variant="success" size="sm" dot>Shared Event</Badge>;
    }
  };

  // Month grid day calculations
  const monthDays = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay(); // 0 is Sunday
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const days = [];
    // padding for days before month starts
    for (let i = 0; i < firstDay; i++) {
      days.push({ day: null, dateStr: '' });
    }
    // real days of the month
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
            Household Calendar & Schedule
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Shared social events, chore deadlines, utility payment dates, and amenity bookings in {activeWorkspace.name}
          </p>
        </div>
        <Button
          variant="primary"
          icon={<Plus className="w-4 h-4" />}
          onClick={() => openCreateModal()}
        >
          Schedule Event
        </Button>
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

      {/* Type Filter Tabs */}
      <Tabs
        activeTab={selectedType}
        onChange={setSelectedType}
        tabs={[
          { id: 'ALL', label: 'All Schedule', count: unifiedEvents.length },
          { id: 'EVENT', label: 'Events' },
          { id: 'TASK', label: 'Chores' },
          { id: 'BILL', label: 'Bills' },
          { id: 'RESERVATION', label: 'Bookings' },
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
                    key={`empty_${index}`}
                    className="min-h-[105px] bg-black/[0.01] dark:bg-white/[0.01] p-2"
                  />
                );
              }

              const dayEvents = filtered.filter((ev) => ev.date === d.dateStr);

              return (
                <div
                  key={d.dateStr}
                  onClick={() => openCreateModal(d.dateStr)}
                  className="min-h-[105px] p-2 hover:bg-emerald-50/20 dark:hover:bg-emerald-950/10 transition-colors cursor-pointer flex flex-col justify-between group"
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
                          if (ev.isDbEvent) openEditModal(ev);
                        }}
                        className={`text-[10px] px-1.5 py-0.5 rounded truncate font-medium cursor-pointer ${
                          ev.type === 'TASK'
                            ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                            : ev.type === 'BILL'
                            ? 'bg-rose-100 text-rose-900 dark:bg-rose-950/60 dark:text-rose-300'
                            : ev.type === 'RESERVATION'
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

      {/* WEEK & DAY VIEWS / EVENTS LIST */}
      {(viewMode === 'week' || viewMode === 'day') && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.length === 0 ? (
            <Card className="col-span-2 text-center py-12 space-y-3">
              <CalendarIcon className="w-10 h-10 mx-auto text-[#78847C] dark:text-[#B1BDB4] opacity-50" />
              <h3 className="text-base font-semibold text-[#202B25] dark:text-[#F1F4F0]">
                No scheduled events
              </h3>
              <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] max-w-sm mx-auto">
                Schedule a group dinner, movie night, chore due date, or facility reservation.
              </p>
              <Button variant="primary" size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => openCreateModal()}>
                Schedule First Event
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
                      <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-0.5 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#234B3A] dark:text-[#8FAF9A]" />
                        {item.location}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {getEventBadge(item.type)}
                    </div>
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
                        Date:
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
                  <span>Host: {item.organizer}</span>
                  <div className="flex items-center gap-1">
                    {item.isDbEvent && (
                      <>
                        <button
                          onClick={() => openEditModal(item)}
                          className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 p-1 rounded hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                          title="Edit event"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(item.rawId, item.isDbEvent)}
                          className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                          title="Delete event"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Add / Edit Event Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingEvent ? 'Edit Calendar Event' : 'Schedule Shared Household Event'}
        description="Coordinates gatherings, communal meals, chore reminders, and facility bookings"
      >
        <form onSubmit={handleSaveEvent} className="space-y-4">
          <Input
            label="Event Title"
            placeholder="e.g. Sunday Group Brunch & Planning"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />

          <Input
            label="Location / Room"
            placeholder="e.g. Shared Kitchen / Patio"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Start Date & Time"
              type="datetime-local"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />

            <Input
              label="End Date & Time"
              type="datetime-local"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase tracking-wider mb-1.5">
              Description / Notes
            </label>
            <textarea
              className="w-full rounded-xl bg-white dark:bg-[#26372E] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] text-sm p-3 outline-none"
              rows={2}
              placeholder="What to bring, details for roommates..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              {editingEvent ? 'Save Changes' : 'Schedule Event'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
