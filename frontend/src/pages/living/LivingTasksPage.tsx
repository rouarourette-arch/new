import React, { useState } from 'react';
import {
  CheckSquare,
  Plus,
  Filter,
  CheckCircle2,
  Clock,
  Sparkles,
  Calendar,
  Trash2,
  Edit2,
  ListTodo,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';
import { ChoreTask } from '../../types';

export const LivingTasksPage: React.FC = () => {
  const { tasks, addTask, updateTask, updateTaskStatus, deleteTask, members, activeWorkspace } = useData();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<ChoreTask | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedToId, setAssignedToId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [formError, setFormError] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setAssignedToId('');
    setDueDate('');
    setPriority('MEDIUM');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (task: ChoreTask) => {
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description || '');
    setAssignedToId(task.assignedToId ?? '');
    setDueDate(task.dueDate ?? '');
    setPriority(task.priority ?? 'MEDIUM');
    setFormError(null);
    setIsModalOpen(true);
  };

  const filteredTasks = tasks;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Enter a task title.');
      return;
    }
    setFormError(null);
    const assignee = assignedToId ? members.find((m) => m.userId === assignedToId) : undefined;
    if (assignedToId && !assignee) {
      setFormError('Select an active workspace member.');
      return;
    }

    try {
      if (editingTask) {
        await updateTask?.(editingTask.id, {
        title: title.trim(),
        description: description.trim(),
        priority,
        ...(assignee ? { assignedToId: assignee.userId } : {}),
        ...(dueDate ? { dueDate } : {}),
        });
      } else {
        await addTask({
        title: title.trim(),
        description: description.trim(),
        priority,
        ...(assignee ? { assignedToId: assignee.userId } : {}),
        ...(dueDate ? { dueDate } : {}),
        status: 'TODO',
        });
      }

      setIsModalOpen(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Task could not be saved.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Household Tasks
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Tasks, priorities, and assignments in {activeWorkspace.name}
          </p>
        </div>
        <Button
          variant="primary"
          icon={<Plus className="w-4 h-4" />}
          onClick={openCreateModal}
        >
          Assign New Chore
        </Button>
      </div>

      {/* Task Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredTasks.length === 0 && <Card className="md:col-span-2 text-center py-10 text-sm text-[#78847C] dark:text-[#B1BDB4]">No tasks have been created for this workspace.</Card>}
        {filteredTasks.map((task) => {
          const isDone = task.status === 'COMPLETED';
          return (
            <Card
              key={task.id}
              className={`flex flex-col justify-between transition-all ${
                isDone
                  ? 'bg-white/60 dark:bg-[#26372E]/40 border-emerald-200/50 dark:border-emerald-900/30'
                  : 'hover:shadow-md'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <Badge variant="primary" size="sm">{task.priority ?? 'Priority unavailable'}</Badge>
                  </div>
                </div>

                <div>
                  <h3
                    className={`text-base font-bold ${
                      isDone
                        ? 'line-through text-[#78847C] dark:text-[#B1BDB4]'
                        : 'text-[#202B25] dark:text-[#F1F4F0]'
                    }`}
                  >
                    {task.title}
                  </h3>
                  {task.description && (
                    <p className="text-xs text-[#78847C] dark:text-[#B1BDB4] mt-1 leading-relaxed">
                      {task.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {task.assignedAvatar ? <img src={task.assignedAvatar} alt={task.assignedToName} className="w-7 h-7 rounded-full object-cover border" /> : <div aria-label="Profile image unavailable" className="w-7 h-7 rounded-full border bg-[#F3F5F2] dark:bg-[#1D2A23]" />}
                  <div>
                    <p className="text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0] leading-none">
                      {task.assignedToName}
                    </p>
                    <p className="text-[10px] text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
                      Due {task.dueDate}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    variant={isDone ? 'secondary' : 'primary'}
                    size="sm"
                    icon={isDone ? <CheckCircle2 className="w-3.5 h-3.5" /> : undefined}
                    onClick={() =>
                      updateTaskStatus(task.id, isDone ? 'TODO' : 'COMPLETED')
                    }
                  >
                    {isDone ? 'Completed' : 'Mark Done'}
                  </Button>
                  <button
                    onClick={() => openEditModal(task)}
                    className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 p-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                    title="Edit task"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => deleteTask(task.id)}
                    className="text-red-500 hover:text-red-700 p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                    title="Delete task"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Add / Edit Chore Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingTask ? 'Edit Household Chore' : 'Assign New Household Chore'}
        description="Create a task using fields supported by the workspace API"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Chore Title"
            placeholder="e.g. Wipe Down Microwave & Clean Oven"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />

          <Select label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="URGENT">Urgent</option>
          </Select>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Assigned Roommate"
              value={assignedToId}
              onChange={(e) => setAssignedToId(e.target.value)}
            >
              {members.map((m) => (
                <option key={m.id} value={m.userId}>
                  {m.name ?? m.email}
                </option>
              ))}
            </Select>

            <Input
              label="Due Date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
          {formError && <p role="alert" className="text-sm text-red-600">{formError}</p>}

          <div>
            <label className="block text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase tracking-wider mb-1.5">
              Task Checklist Instructions
            </label>
            <textarea
              className="w-full rounded-xl bg-white dark:bg-[#26372E] border border-[#E3EAE4] dark:border-[#354A3D] text-[#202B25] dark:text-[#F1F4F0] text-sm p-3 outline-none"
              rows={2}
              placeholder="Provide clean steps..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="ghost" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              {editingTask ? 'Save Changes' : 'Schedule Chore'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
