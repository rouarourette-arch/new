import React, { useState, useEffect, useCallback } from 'react';
import { Bell, Plus, Trash2, Edit2, CheckCircle2, Circle, AlertTriangle, Clock, Tag } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { livingService } from '../../services/livingService';
import { hasWorkspacePermission } from '../../services/workspaceNavigation';

type Reminder = import('../../services/livingService').LivingReminder;
const toLocalDateTimeInput = (value: string) => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

const CATEGORIES = [
  { value: 'GENERAL', label: 'General' },
  { value: 'BILL', label: 'Bill' },
  { value: 'TASK', label: 'Task' },
  { value: 'EVENT', label: 'Event' },
  { value: 'MAINTENANCE', label: 'Maintenance' },
];

const categoryColors: Record<string, string> = {
  GENERAL: 'bg-[#E3EAE4] text-[#354A3D]',
  BILL: 'bg-amber-100 text-amber-800',
  TASK: 'bg-blue-100 text-blue-800',
  EVENT: 'bg-purple-100 text-purple-800',
  MAINTENANCE: 'bg-orange-100 text-orange-800',
};

export const LivingRemindersPage: React.FC = () => {
  const { activeWorkspaceId, activeWorkspace, members } = useData();

  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [showCompleted, setShowCompleted] = useState(false);

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    message: '',
    reminderDate: '',
    category: 'GENERAL',
    assignedMemberId: '',
  });
  const canManageReminders = hasWorkspacePermission(activeWorkspace, 'reminders:manage') || hasWorkspacePermission(activeWorkspace, '*');
  const activeHouseholdMembers = members.filter((member) => member.status === 'ACTIVE' && ['OWNER', 'ROOMMATE'].includes(member.role.toUpperCase()) && member.userId);

  const fetchReminders = useCallback(async () => {
    if (!activeWorkspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await livingService.getReminders(activeWorkspaceId);
      setReminders(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load reminders.');
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    fetchReminders();
  }, [fetchReminders]);

  const handleToggleComplete = async (reminder: Reminder) => {
    if (!activeWorkspaceId) return;
    try {
      const updated = await livingService.updateReminder(activeWorkspaceId, reminder.id, {
        isCompleted: !reminder.isCompleted,
      });
      setReminders((prev) => prev.map((r) => (r.id === reminder.id ? { ...r, ...updated } : r)));
    } catch {
      alert('Failed to update reminder.');
    }
  };

  const handleDelete = async (id: string) => {
    if (!activeWorkspaceId) return;
    if (!confirm('Delete this reminder?')) return;
    try {
      await livingService.deleteReminder(activeWorkspaceId, id);
      setReminders((prev) => prev.filter((r) => r.id !== id));
    } catch {
      alert('Failed to delete reminder.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId) return;
    if (!form.title.trim() || !form.reminderDate) {
      setFormError('Title and reminder date are required.');
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      const values = {
        title: form.title.trim(),
        message: form.message.trim(),
        reminderDate: new Date(form.reminderDate).toISOString(),
        category: form.category,
        assignedMemberId: form.assignedMemberId || null,
      };
      if (editingReminder) {
        const updated = await livingService.updateReminder(activeWorkspaceId, editingReminder.id, values);
        setReminders((prev) => prev.map((r) => r.id === editingReminder.id ? updated : r));
      } else {
        const created = await livingService.createReminder(activeWorkspaceId, values);
        setReminders((prev) => [created, ...prev]);
      }
      setShowModal(false);
      setEditingReminder(null);
      setForm({ title: '', message: '', reminderDate: '', category: 'GENERAL', assignedMemberId: '' });
    } catch (err: any) {
      setFormError(err?.message || 'Failed to create reminder.');
    } finally {
      setSubmitting(false);
    }
  };

  const openCreate = () => {
    setEditingReminder(null);
    setForm({ title: '', message: '', reminderDate: '', category: 'GENERAL', assignedMemberId: '' });
    setFormError(null);
    setShowModal(true);
  };

  const openEdit = (reminder: Reminder) => {
    setEditingReminder(reminder);
    setForm({ title: reminder.title, message: reminder.message ?? '', reminderDate: toLocalDateTimeInput(reminder.reminderDate), category: reminder.category, assignedMemberId: reminder.assignedMemberId ?? '' });
    setFormError(null);
    setShowModal(true);
  };

  const now = new Date();
  const filtered = reminders.filter((r) => {
    if (!showCompleted && r.isCompleted) return false;
    if (filterCategory !== 'ALL' && r.category !== filterCategory) return false;
    return true;
  });

  const isOverdue = (r: Reminder) =>
    !r.isCompleted && new Date(r.reminderDate) < now;

  const pending = reminders.filter((r) => !r.isCompleted).length;
  const overdue = reminders.filter(isOverdue).length;

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#202B25] dark:text-[#F1F4F0]">Reminders</h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Shared household reminders — visible to all members
          </p>
        </div>
        {canManageReminders && <Button variant="primary" onClick={openCreate}>
          <Plus className="w-4 h-4 mr-1" />
          Add Reminder
        </Button>}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <Card className="p-4 text-center">
          <div className="text-2xl font-bold text-[#234B3A]">{reminders.length}</div>
          <div className="text-xs text-[#78847C] mt-0.5">Total</div>
        </Card>
        <Card className="p-4 text-center">
          <div className="text-2xl font-bold text-[#234B3A]">{pending}</div>
          <div className="text-xs text-[#78847C] mt-0.5">Pending</div>
        </Card>
        <Card className="p-4 text-center">
          <div className={`text-2xl font-bold ${overdue > 0 ? 'text-red-600' : 'text-[#234B3A]'}`}>{overdue}</div>
          <div className="text-xs text-[#78847C] mt-0.5">Overdue</div>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {['ALL', ...CATEGORIES.map((c) => c.value)].map((cat) => (
          <button
            key={cat}
            onClick={() => setFilterCategory(cat)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
              filterCategory === cat
                ? 'bg-[#234B3A] text-white'
                : 'bg-[#E3EAE4] text-[#354A3D] hover:bg-[#8FAF9A] hover:text-white'
            }`}
          >
            {cat === 'ALL' ? 'All' : CATEGORIES.find((c) => c.value === cat)?.label}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-sm text-[#78847C] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showCompleted}
            onChange={(e) => setShowCompleted(e.target.checked)}
            className="rounded"
          />
          Show completed
        </label>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-[#78847C]">
          <Clock className="w-5 h-5 mr-2 animate-spin" />
          Loading reminders…
        </div>
      ) : error ? (
        <Card className="p-6 text-center">
          <AlertTriangle className="w-8 h-8 text-red-500 mx-auto mb-2" />
          <p className="text-red-600 font-medium">{error}</p>
          <Button variant="outline" size="sm" onClick={fetchReminders} className="mt-3">
            Retry
          </Button>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="p-12 text-center">
          <Bell className="w-12 h-12 text-[#8FAF9A] mx-auto mb-3" />
          <h3 className="text-lg font-semibold text-[#202B25] dark:text-[#F1F4F0]">No reminders yet</h3>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-1">
            {filterCategory !== 'ALL'
              ? 'No reminders in this category.'
              : 'Create a reminder to keep your household on track.'}
          </p>
          {canManageReminders && <Button variant="primary" onClick={openCreate} className="mt-4">
            <Plus className="w-4 h-4 mr-1" />
            Add Reminder
          </Button>}
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((reminder) => {
            const overdueFl = isOverdue(reminder);
            const dueDate = new Date(reminder.reminderDate);
            return (
              <Card
                key={reminder.id}
                className={`p-4 flex items-start gap-3 transition-all ${
                  reminder.isCompleted ? 'opacity-60' : ''
                } ${overdueFl ? 'border-l-4 border-l-red-400' : ''}`}
              >
                {canManageReminders && <button
                  onClick={() => handleToggleComplete(reminder)}
                  className="mt-0.5 flex-shrink-0 text-[#234B3A] hover:text-[#8FAF9A] transition-colors"
                  title={reminder.isCompleted ? 'Mark as pending' : 'Mark as done'}
                >
                  {reminder.isCompleted ? (
                    <CheckCircle2 className="w-5 h-5 text-green-600" />
                  ) : (
                    <Circle className="w-5 h-5" />
                  )}
                </button>}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`font-semibold text-[#202B25] dark:text-[#F1F4F0] ${
                        reminder.isCompleted ? 'line-through text-[#78847C]' : ''
                      }`}
                    >
                      {reminder.title}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                        categoryColors[reminder.category] || categoryColors.GENERAL
                      }`}
                    >
                      <Tag className="w-3 h-3" />
                      {CATEGORIES.find((c) => c.value === reminder.category)?.label || reminder.category}
                    </span>
                    {overdueFl && (
                      <Badge variant="danger" className="text-xs">
                        Overdue
                      </Badge>
                    )}
                    {reminder.isCompleted && (
                      <Badge variant="success" className="text-xs">
                        Done
                      </Badge>
                    )}
                  </div>
                  {reminder.message && (
                    <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">{reminder.message}</p>
                  )}
                  <div className="flex items-center gap-3 mt-1 text-xs text-[#78847C]">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {dueDate.toLocaleDateString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {reminder.createdBy && <span>by {reminder.createdBy.fullName}</span>}
                  </div>
                  <div className="mt-1 text-xs text-[#78847C]">Assigned to: {reminder.assignedMember?.fullName || 'No one'}</div>
                </div>

                {canManageReminders && <button
                  onClick={() => openEdit(reminder)}
                  className="flex-shrink-0 text-[#78847C] hover:text-[#234B3A] transition-colors"
                  title="Edit reminder"
                >
                  <Edit2 className="w-4 h-4" />
                </button>}
                {canManageReminders && <button
                  onClick={() => handleDelete(reminder.id)}
                  className="flex-shrink-0 text-[#78847C] hover:text-red-500 transition-colors"
                  title="Delete reminder"
                >
                  <Trash2 className="w-4 h-4" />
                </button>}
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false);
          setEditingReminder(null);
          setFormError(null);
          setForm({ title: '', message: '', reminderDate: '', category: 'GENERAL', assignedMemberId: '' });
        }}
        title={editingReminder ? 'Edit Reminder' : 'New Reminder'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#202B25] dark:text-[#F1F4F0] mb-1">
              Title <span className="text-red-500">*</span>
            </label>
            <Input
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. Pay electricity bill"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#202B25] dark:text-[#F1F4F0] mb-1">
              Message / Note
            </label>
            <Input
              value={form.message}
              onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))}
              placeholder="Optional description…"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#202B25] dark:text-[#F1F4F0] mb-1">
              Reminder Date &amp; Time <span className="text-red-500">*</span>
            </label>
            <Input
              type="datetime-local"
              value={form.reminderDate}
              onChange={(e) => setForm((p) => ({ ...p, reminderDate: e.target.value }))}
              required
            />
          </div>

          <Select
            label="Category"
            value={form.category}
            onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>

          <Select label="Assigned member" value={form.assignedMemberId} onChange={(e) => setForm((p) => ({ ...p, assignedMemberId: e.target.value }))}>
            <option value="">No one</option>
            {activeHouseholdMembers.map((member) => <option key={member.userId} value={member.userId}>{member.name || member.email}</option>)}
          </Select>

          {formError && (
            <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{formError}</p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setShowModal(false);
                setEditingReminder(null);
                setFormError(null);
                setForm({ title: '', message: '', reminderDate: '', category: 'GENERAL', assignedMemberId: '' });
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Saving…' : editingReminder ? 'Save Changes' : 'Create Reminder'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
