import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Filter,
  Trash2,
  Edit2,
  Loader2,
  CheckSquare,
  RotateCw,
  Clock,
  AlertCircle,
  CheckCircle2,
  Calendar,
  Search,
  RotateCcw,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { Tabs } from '../../components/ui/Tabs';
import { useData } from '../../contexts/DataContext';
import { ChoreTask } from '../../types';
import { getTaskActionErrorMessage, getTaskPageLoadState, runExclusiveTaskAction } from '../../services/taskReliability';
import { hasWorkspacePermission } from '../../services/workspaceNavigation';
import { livingService } from '../../services/livingService';
import {
  DEFAULT_TASK_FILTERS,
  filterTaskList,
  formatTaskDateDisplay,
  getActiveAssigneeOptions,
  getOverdueDurationLabel,
  getTaskStatusLabel,
  getWorkspaceTodayIsoDate,
  groupTasksByCategory,
  resetTaskFilters,
  TASK_PRIORITIES,
  TASK_STATUSES,
  toTaskApiFilters,
  type TaskListFilters,
  type TaskVisualCategory,
} from './livingTasksModel';
import { LivingChoresSection } from './LivingChoresPage';
import { canViewRecurringChores } from './livingChoresModel';

export const TaskResourceNotice: React.FC<{
  state: 'loading' | 'empty' | 'success' | 'error';
  onRetry: () => Promise<void>;
  emptyMessage?: string;
}> = ({ state, onRetry, emptyMessage }) => {
  if (state === 'success') return null;
  if (state === 'loading') {
    return <Card role="status" className="md:col-span-2 flex items-center justify-center gap-2 py-10 text-sm text-[#78847C] dark:text-[#B1BDB4]">
      <Loader2 className="h-4 w-4 animate-spin" /> Loading household tasks…
    </Card>;
  }
  if (state === 'error') {
    return <Card role="alert" className="md:col-span-2 flex flex-col items-center gap-3 py-10 text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">
      <p>Tasks could not be loaded. Check your connection and try again.</p>
      <Button variant="outline" size="sm" onClick={() => { void onRetry(); }}>Retry</Button>
    </Card>;
  }
  return <Card className="md:col-span-2 text-center py-10 text-sm text-[#78847C] dark:text-[#B1BDB4]">{emptyMessage ?? 'No tasks have been created for this workspace.'}</Card>;
};

export const TaskAssignmentField: React.FC<{
  canAssign: boolean;
  members: ReturnType<typeof useData>['members'];
  selectedUserIds: string[];
  onChange: (value: string[]) => void;
}> = ({ canAssign, members, selectedUserIds, onChange }) => {
  if (!canAssign) return null;
  const activeMembers = getAssignableTaskMembers(members);
  const toggleMember = (userId: string, checked: boolean) => {
    onChange(checked
      ? Array.from(new Set([...selectedUserIds, userId]))
      : selectedUserIds.filter((id) => id !== userId));
  };

  return (
    <fieldset className="w-full space-y-2">
      <legend className="block text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase tracking-wider mb-1.5">
        Assigned household members
      </legend>
      {activeMembers.length ? (
        <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-[#E3EAE4] dark:border-[#354A3D] p-2">
          {activeMembers.map((member) => {
            const userId = member.userId!;
            return <label key={member.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-[#202B25] hover:bg-[#F3F5F2] dark:text-[#F1F4F0] dark:hover:bg-[#1D2A23]">
              <input
                type="checkbox"
                checked={selectedUserIds.includes(userId)}
                onChange={(event) => toggleMember(userId, event.target.checked)}
                className="accent-[#234B3A]"
              />
              <span>{member.name ?? member.email}</span>
            </label>;
          })}
        </div>
      ) : <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">No active household members available.</p>}
      <div className="flex flex-wrap items-center gap-2">
        {selectedUserIds.length === 0
          ? <span className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Unassigned</span>
          : selectedUserIds.map((userId) => {
            const member = activeMembers.find((item) => item.userId === userId);
            return <span key={userId} className="inline-flex items-center gap-1 rounded-full bg-[#E8F0EA] px-2.5 py-1 text-xs text-[#234B3A] dark:bg-[#26372E] dark:text-[#C8DCCB]">
              {member?.name ?? member?.email ?? 'Household member'}
              <button type="button" aria-label={`Remove ${member?.name ?? member?.email ?? 'assignee'}`} onClick={() => toggleMember(userId, false)} className="font-bold">×</button>
            </span>;
          })}
        {selectedUserIds.length > 0 && <button type="button" onClick={() => onChange([])} className="text-xs text-[#78847C] underline">Clear all</button>}
      </div>
    </fieldset>
  );
};

export function getAssignableTaskMembers(members: ReturnType<typeof useData>['members']) {
  return getActiveAssigneeOptions(members);
}

export function getTaskAssignmentUpdate(canAssign: boolean, assignedUserIds: string[]): Partial<ChoreTask> {
  return canAssign ? { assignedUserIds: [...assignedUserIds] } : {};
}

export function getTaskAssigneesForDisplay(task: ChoreTask) {
  const source = task.assignees ?? (task.assignedToId
    ? [{ id: task.assignedToId, fullName: task.assignedToName, avatarUrl: task.assignedAvatar }]
    : []);
  const seenIds = new Set<string>();
  return source.filter((assignee) => {
    if (!assignee.id || seenIds.has(assignee.id)) return false;
    seenIds.add(assignee.id);
    return true;
  });
}

export type HouseholdTasksTab = 'tasks' | 'chores';

const resolveInitialTab = (defaultTab?: HouseholdTasksTab): HouseholdTasksTab => {
  if (defaultTab) return defaultTab;
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('tab');
    if (param === 'chores') return 'chores';
  }
  return 'tasks';
};

export const LivingTasksPage: React.FC<{ defaultTab?: HouseholdTasksTab }> = ({
  defaultTab,
}) => {
  const { currentUser, tasks, addTask, updateTask, updateTaskStatus, deleteTask, refreshTasks, members, activeWorkspace, workspaceResourceStates } = useData();
  const canViewChores = canViewRecurringChores(activeWorkspace);
  const [activeTab, setActiveTab] = useState<HouseholdTasksTab>(() =>
    resolveInitialTab(defaultTab),
  );
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<ChoreTask | null>(null);
  const [pendingSave, setPendingSave] = useState<string | null>(null);
  const [pendingStatusTaskId, setPendingStatusTaskId] = useState<string | null>(null);
  const [pendingDeleteTaskId, setPendingDeleteTaskId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [filters, setFilters] = useState<TaskListFilters>(DEFAULT_TASK_FILTERS);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<'ALL' | TaskVisualCategory>('ALL');
  const [filterRefreshVersion, setFilterRefreshVersion] = useState(0);
  const [remoteTasks, setRemoteTasks] = useState<{ key: string; status: 'loading' | 'success' | 'error'; tasks: ChoreTask[] }>({ key: '', status: 'loading', tasks: [] });
  const savePendingRef = useRef<string | null>(null);
  const statusPendingRef = useRef<string | null>(null);
  const deletePendingRef = useRef<string | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedUserIds, setAssignedUserIds] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [formError, setFormError] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setAssignedUserIds([]);
    setDueDate('');
    setPriority('MEDIUM');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (task: ChoreTask) => {
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description || '');
    setAssignedUserIds(task.assignedUserIds ?? (task.assignedToId ? [task.assignedToId] : []));
    setDueDate(task.dueDate ?? '');
    setPriority(task.priority ?? 'MEDIUM');
    setFormError(null);
    setIsModalOpen(true);
  };

  const resourceState = workspaceResourceStates.tasks;
  const hasTaskPermission = (permission: string) =>
    hasWorkspacePermission(activeWorkspace, permission) || hasWorkspacePermission(activeWorkspace, '*');
  const canCreateTasks = hasTaskPermission('tasks:create');
  const canAssignTasks = hasTaskPermission('tasks:assign');
  const canUpdateTaskStatus = hasTaskPermission('tasks:update_status');
  const canDeleteTasks = hasTaskPermission('tasks:delete');
  const apiFilters = toTaskApiFilters(filters, currentUser?.id ?? '');
  const hasApiFilters = Object.keys(apiFilters).length > 0;
  const filterKey = JSON.stringify({
    workspaceId: activeWorkspace.id,
    userId: currentUser?.id ?? '',
    ...apiFilters,
    refresh: filterRefreshVersion,
  });

  useEffect(() => {
    if (!hasApiFilters) return;
    let cancelled = false;
    setRemoteTasks({ key: filterKey, status: 'loading', tasks: [] });
    livingService.getTasks(activeWorkspace.id, apiFilters)
      .then((result) => {
        if (!cancelled) setRemoteTasks({ key: filterKey, status: 'success', tasks: result });
      })
      .catch(() => {
        if (!cancelled) setRemoteTasks({ key: filterKey, status: 'error', tasks: [] });
      });
    return () => { cancelled = true; };
  }, [activeWorkspace.id, currentUser?.id, apiFilters.status, apiFilters.priority, apiFilters.assignedUserId, hasApiFilters, filterKey]);

  const taskLoadState = hasApiFilters
    ? remoteTasks.key !== filterKey || remoteTasks.status === 'loading'
      ? 'loading'
      : remoteTasks.status
    : getTaskPageLoadState(resourceState, activeWorkspace.id, activeWorkspace.type);
  const sourceTasks = hasApiFilters ? remoteTasks.tasks : tasks;
  const today = getWorkspaceTodayIsoDate((activeWorkspace as { timezone?: string | null })?.timezone);
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const visibleTasks = taskLoadState === 'success'
    ? filterTaskList(sourceTasks, filters, currentUser?.id ?? '', today).filter((task) => {
        if (!normalizedSearch) return true;
        return (
          task.title.toLowerCase().includes(normalizedSearch) ||
          (task.description ?? '').toLowerCase().includes(normalizedSearch)
        );
      })
    : [];
  const categorizedTasks = groupTasksByCategory(visibleTasks, today);
  const assignableMembers = getActiveAssigneeOptions(members);
  const filtersAreDefault =
    Object.entries(filters).every(([key, value]) => value === DEFAULT_TASK_FILTERS[key as keyof TaskListFilters]) &&
    normalizedSearch === '' &&
    activeCategoryFilter === 'ALL';
  const retryTaskLoad = async () => {
    if (hasApiFilters) setFilterRefreshVersion((version) => version + 1);
    else await refreshTasks();
  };
  const refreshCurrentFilteredList = () => {
    if (hasApiFilters) setFilterRefreshVersion((version) => version + 1);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Enter a task title.');
      return;
    }
    const activeAssigneeIds = new Set(getAssignableTaskMembers(members).map((member) => member.userId!));
    if (canAssignTasks && assignedUserIds.some((userId) => !activeAssigneeIds.has(userId))) {
      setFormError('Select an active workspace member.');
      return;
    }
    setFormError(null);

    const result = await runExclusiveTaskAction(savePendingRef, 'save', setPendingSave, async () => {
      if (editingTask) {
        await updateTask?.(editingTask.id, {
          title: title.trim(),
          description: description.trim(),
          priority,
          ...getTaskAssignmentUpdate(canAssignTasks, assignedUserIds),
          ...(dueDate ? { dueDate } : {}),
        });
      } else {
        await addTask({
          title: title.trim(),
          description: description.trim(),
          priority,
          ...getTaskAssignmentUpdate(canAssignTasks, assignedUserIds),
          ...(dueDate ? { dueDate } : {}),
          status: 'TODO',
        });
      }
    });

    if (!result.started) return;
    if (!result.success) {
      setFormError(getTaskActionErrorMessage(result.error, 'Task could not be saved.'));
      return;
    }
    refreshCurrentFilteredList();
    setIsModalOpen(false);
  };

  const handleStatusChange = async (task: ChoreTask, status: ChoreTask['status']) => {
    setActionError(null);
    const result = await runExclusiveTaskAction(statusPendingRef, task.id, setPendingStatusTaskId, () =>
      updateTaskStatus(task.id, status),
    );
    if (result.started && !result.success) {
      setActionError(getTaskActionErrorMessage(result.error, 'Task status could not be updated.'));
    } else if (result.started && result.success) refreshCurrentFilteredList();
  };

  const handleDelete = async (taskId: string) => {
    setActionError(null);
    const result = await runExclusiveTaskAction(deletePendingRef, taskId, setPendingDeleteTaskId, () => deleteTask(taskId));
    if (result.started && !result.success) {
      setActionError(getTaskActionErrorMessage(result.error, 'Task could not be deleted.'));
    } else if (result.started && result.success) refreshCurrentFilteredList();
  };

  const handleTabChange = (nextTabId: string) => {
    const nextTab: HouseholdTasksTab =
      nextTabId === 'chores' && canViewChores ? 'chores' : 'tasks';
    setActiveTab(nextTab);
    if (
      typeof window !== 'undefined' &&
      window.location.pathname === '/app/living/tasks'
    ) {
      const url = new URL(window.location.href);
      if (nextTab === 'chores') url.searchParams.set('tab', 'chores');
      else url.searchParams.delete('tab');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  };

  useEffect(() => {
    if (!canViewChores && activeTab === 'chores') {
      setActiveTab('tasks');
    }
  }, [activeWorkspace?.id, canViewChores, activeTab]);

  const taskTabs = canViewChores
    ? [
        {
          id: 'tasks',
          label: 'One-time Tasks',
          icon: <CheckSquare className="w-3.5 h-3.5" />,
        },
        {
          id: 'chores',
          label: 'Recurring Chores',
          icon: <RotateCw className="w-3.5 h-3.5" />,
        },
      ]
    : [
        {
          id: 'tasks',
          label: 'One-time Tasks',
          icon: <CheckSquare className="w-3.5 h-3.5" />,
        },
      ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Household Tasks
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Tasks, recurring chores, priorities, and assignments in {activeWorkspace.name}
          </p>
        </div>
        {activeTab === 'tasks' && canCreateTasks && <Button
          variant="primary"
          icon={<Plus className="w-4 h-4" />}
          onClick={openCreateModal}
        >
          Assign New Chore
        </Button>}
      </div>

      <Tabs
        tabs={taskTabs}
        activeTab={activeTab}
        onChange={handleTabChange}
        variant="pill"
      />

      {activeTab === 'chores' ? (
        <LivingChoresSection embedded />
      ) : (
        <>
          {actionError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">{actionError}</div>}

          <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#202B25] dark:text-[#F1F4F0]">
            <Filter className="h-4 w-4 text-[#234B3A] dark:text-[#8FAF9A]" /> Filter & search tasks
          </div>
          {!filtersAreDefault && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFilters(resetTaskFilters());
                setSearchQuery('');
                setActiveCategoryFilter('ALL');
              }}
            >
              Reset filters
            </Button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <div className="w-full">
            <label className="block text-xs font-semibold text-[#78847C] dark:text-[#B1BDB4] uppercase tracking-wider mb-1.5">
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#78847C] dark:text-[#B1BDB4]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search tasks..."
                className="w-full rounded-xl border border-[#E3EAE4] bg-white pl-9 pr-3 py-2 text-sm text-[#202B25] placeholder-[#78847C] outline-none focus:border-[#234B3A] dark:border-[#354A3D] dark:bg-[#26372E] dark:text-[#F1F4F0] dark:placeholder-[#B1BDB4]"
              />
            </div>
          </div>
          <Select label="Status" value={filters.status} onChange={(event) => setFilters((value) => ({ ...value, status: event.target.value as TaskListFilters['status'] }))}>
            <option value="ALL">All statuses</option>
            {TASK_STATUSES.map((status) => <option key={status} value={status}>{getTaskStatusLabel(status)}</option>)}
          </Select>
          <Select label="Priority" value={filters.priority} onChange={(event) => setFilters((value) => ({ ...value, priority: event.target.value as TaskListFilters['priority'] }))}>
            <option value="ALL">All priorities</option>
            {TASK_PRIORITIES.map((priority) => <option key={priority} value={priority}>{priority[0] + priority.slice(1).toLowerCase()}</option>)}
          </Select>
          <Select label="Assignee" value={filters.assignee} onChange={(event) => setFilters((value) => ({ ...value, assignee: event.target.value }))}>
            <option value="ALL">All assignees</option>
            <option value="ME">Me</option>
            {assignableMembers.map((member) => <option key={member.userId} value={member.userId}>{member.name ?? member.email}</option>)}
          </Select>
          <Select label="Due date" value={filters.due} onChange={(event) => setFilters((value) => ({ ...value, due: event.target.value as TaskListFilters['due'] }))}>
            <option value="ALL">Any due date</option>
            <option value="OVERDUE">Overdue</option>
            <option value="UPCOMING">Upcoming</option>
          </Select>
        </div>
      </Card>

      {/* Status Category Summary Counters */}
      {taskLoadState === 'success' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setActiveCategoryFilter((prev) => (prev === 'OVERDUE' ? 'ALL' : 'OVERDUE'))}
            aria-pressed={activeCategoryFilter === 'OVERDUE'}
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left transition-all ${
              activeCategoryFilter === 'OVERDUE'
                ? 'border-rose-400 bg-rose-50 ring-1 ring-rose-300 dark:border-rose-700 dark:bg-rose-950/40 dark:ring-rose-800'
                : 'border-rose-200/80 bg-rose-50/60 hover:bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/20 dark:hover:bg-rose-950/30'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300">
                <AlertCircle className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300">Overdue</p>
                <p className="text-[11px] text-rose-600/80 dark:text-rose-400/80">Past due & incomplete</p>
              </div>
            </div>
            <span className="text-xl font-bold tabular-nums text-rose-800 dark:text-rose-200">{categorizedTasks.overdue.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveCategoryFilter((prev) => (prev === 'UPCOMING' ? 'ALL' : 'UPCOMING'))}
            aria-pressed={activeCategoryFilter === 'UPCOMING'}
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left transition-all ${
              activeCategoryFilter === 'UPCOMING'
                ? 'border-slate-400 bg-slate-100/90 ring-1 ring-slate-300 dark:border-slate-500 dark:bg-slate-800/60 dark:ring-slate-600'
                : 'border-slate-200/90 bg-white hover:bg-slate-50/80 dark:border-[#354A3D] dark:bg-[#26372E] dark:hover:bg-[#2C3F35]'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <Clock className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">Upcoming</p>
                <p className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">Scheduled & active</p>
              </div>
            </div>
            <span className="text-xl font-bold tabular-nums text-[#202B25] dark:text-[#F1F4F0]">{categorizedTasks.upcoming.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveCategoryFilter((prev) => (prev === 'COMPLETED' ? 'ALL' : 'COMPLETED'))}
            aria-pressed={activeCategoryFilter === 'COMPLETED'}
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left transition-all ${
              activeCategoryFilter === 'COMPLETED'
                ? 'border-emerald-400 bg-emerald-50 ring-1 ring-emerald-300 dark:border-emerald-700 dark:bg-emerald-950/40 dark:ring-emerald-800'
                : 'border-emerald-200/80 bg-emerald-50/50 hover:bg-emerald-50 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:hover:bg-emerald-950/30'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Completed</p>
                <p className="text-[11px] text-emerald-700/75 dark:text-emerald-400/80">Finished tasks</p>
              </div>
            </div>
            <span className="text-xl font-bold tabular-nums text-emerald-800 dark:text-emerald-200">{categorizedTasks.completed.length}</span>
          </button>
        </div>
      )}

      {/* Categorized Task Sections */}
      {taskLoadState !== 'success' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TaskResourceNotice state={taskLoadState} onRetry={retryTaskLoad} />
        </div>
      ) : visibleTasks.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TaskResourceNotice state="empty" onRetry={retryTaskLoad} emptyMessage={filtersAreDefault ? undefined : 'No tasks match the selected filters.'} />
        </div>
      ) : (
        <div className="space-y-6">
          {(
            [
              {
                key: 'OVERDUE' as const,
                title: 'Overdue',
                subtitle: 'Incomplete tasks past their due date',
                items: categorizedTasks.overdue,
                emptyText: 'No overdue tasks.',
                headerClass: 'border-rose-200/80 bg-rose-50/70 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/25 dark:text-rose-200',
                badgeVariant: 'danger' as const,
                icon: <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />,
              },
              {
                key: 'UPCOMING' as const,
                title: 'Upcoming',
                subtitle: 'Active tasks scheduled ahead or without a due date',
                items: categorizedTasks.upcoming,
                emptyText: 'No upcoming tasks.',
                headerClass: 'border-slate-200/90 bg-slate-50/80 text-[#202B25] dark:border-slate-700/60 dark:bg-slate-900/30 dark:text-[#F1F4F0]',
                badgeVariant: 'info' as const,
                icon: <Clock className="h-4 w-4 text-slate-600 dark:text-slate-300" />,
              },
              {
                key: 'COMPLETED' as const,
                title: 'Completed',
                subtitle: 'Tasks marked as completed',
                items: categorizedTasks.completed,
                emptyText: 'No completed tasks yet.',
                headerClass: 'border-emerald-200/80 bg-emerald-50/60 text-emerald-900 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-200',
                badgeVariant: 'success' as const,
                icon: <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
              },
            ]
          )
            .filter((section) => activeCategoryFilter === 'ALL' || activeCategoryFilter === section.key)
            .map((section) => (
              <section key={section.key} aria-label={`${section.title} tasks`} className="space-y-3">
                <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 ${section.headerClass}`}>
                  <div className="flex items-center gap-2">
                    {section.icon}
                    <h2 className="text-sm font-bold">{section.title}</h2>
                    <span className="text-xs opacity-75 hidden sm:inline">· {section.subtitle}</span>
                  </div>
                  <Badge variant={section.badgeVariant} size="sm">
                    {section.items.length}
                  </Badge>
                </div>

                {section.items.length === 0 ? (
                  <Card className="py-6 text-center text-xs text-[#78847C] dark:text-[#B1BDB4]">
                    {section.emptyText}
                  </Card>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {section.items.map((task) => {
                      const isOverdue = section.key === 'OVERDUE';
                      const isCompleted = section.key === 'COMPLETED';
                      const isCancelled = task.status === 'CANCELLED';
                      const overdueLabel = isOverdue ? getOverdueDurationLabel(task.dueDate, today) : null;
                      const assignees = getTaskAssigneesForDisplay(task);
                      const isChangingStatus = pendingStatusTaskId === task.id;
                      const isDeleting = pendingDeleteTaskId === task.id;
                      const priorityVariant =
                        task.priority === 'URGENT' || task.priority === 'HIGH'
                          ? 'warning'
                          : task.priority === 'LOW'
                            ? 'neutral'
                            : 'primary';

                      return (
                        <Card
                          key={task.id}
                          className={`flex flex-col justify-between gap-4 transition-all ${
                            isOverdue
                              ? 'border-rose-200 bg-rose-50/40 hover:shadow-sm dark:border-rose-900/50 dark:bg-rose-950/20'
                              : isCompleted
                                ? 'border-emerald-200/80 bg-emerald-50/35 dark:border-emerald-900/40 dark:bg-emerald-950/15'
                                : 'border-slate-200/90 bg-white hover:shadow-sm dark:border-[#354A3D] dark:bg-[#26372E]'
                          }`}
                        >
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {isOverdue ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-900/50 dark:text-rose-300">
                                    <AlertCircle className="h-3.5 w-3.5" />
                                    <span>Overdue</span>
                                  </span>
                                ) : isCompleted ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    <span>{isCancelled ? 'Cancelled' : 'Completed'}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                    <Clock className="h-3.5 w-3.5" />
                                    <span>Upcoming</span>
                                  </span>
                                )}
                                {overdueLabel && (
                                  <span className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                                    {overdueLabel}
                                  </span>
                                )}
                              </div>
                              {task.priority && (
                                <Badge variant={priorityVariant} size="sm">
                                  {task.priority[0] + task.priority.slice(1).toLowerCase()}
                                </Badge>
                              )}
                            </div>

                            <div>
                              <h3
                                className={`text-base font-bold leading-snug ${
                                  isCompleted
                                    ? 'text-[#59665E] dark:text-[#B1BDB4]'
                                    : 'text-[#202B25] dark:text-[#F1F4F0]'
                                }`}
                              >
                                {task.title}
                              </h3>
                              {task.description && (
                                <p className="mt-1 text-xs text-[#78847C] dark:text-[#B1BDB4] leading-relaxed line-clamp-2">
                                  {task.description}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="pt-3 border-t border-[#E3EAE4]/80 dark:border-[#354A3D]/80 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <div className="flex -space-x-2 shrink-0">
                                {assignees.map((assignee) => {
                                  const name = assignee.fullName ?? assignee.name ?? 'Household member';
                                  const avatar = assignee.avatarUrl ?? assignee.avatar;
                                  return avatar
                                    ? <img key={assignee.id} src={avatar} alt={name} title={name} className="h-7 w-7 rounded-full border-2 border-white object-cover dark:border-[#26372E]" />
                                    : <div key={assignee.id} title={name} aria-label={`Profile image unavailable for ${name}`} className="h-7 w-7 rounded-full border-2 border-white bg-[#EAECE8] dark:border-[#26372E] dark:bg-[#1D2A23] flex items-center justify-center text-[10px] font-bold text-[#59665E] dark:text-[#B1BDB4]">{name.slice(0, 1).toUpperCase()}</div>;
                                })}
                              </div>
                              <div className="min-w-0">
                                <p className="max-w-44 truncate text-xs font-semibold text-[#202B25] dark:text-[#F1F4F0] leading-none">
                                  {assignees.length
                                    ? assignees.map((assignee) => assignee.fullName ?? assignee.name ?? 'Household member').join(', ')
                                    : 'Unassigned'}
                                </p>
                                <p className={`mt-1 flex items-center gap-1 text-[11px] ${isOverdue ? 'font-medium text-rose-700 dark:text-rose-300' : 'text-[#78847C] dark:text-[#B1BDB4]'}`}>
                                  <Calendar className="h-3 w-3 shrink-0" />
                                  <span>
                                    {isCompleted
                                      ? task.lastCompletedDate
                                        ? `Completed ${formatTaskDateDisplay(task.lastCompletedDate)}`
                                        : task.dueDate
                                          ? `Due ${formatTaskDateDisplay(task.dueDate)}`
                                          : 'Marked completed'
                                      : task.dueDate
                                        ? `Due ${formatTaskDateDisplay(task.dueDate)}`
                                        : 'No due date'}
                                  </span>
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {!isCompleted && canUpdateTaskStatus && (
                                <div className="flex items-center gap-1.5">
                                  {isChangingStatus && <Loader2 aria-label="Updating task status" className="h-4 w-4 animate-spin text-[#234B3A]" />}
                                  <select
                                    aria-label={`Change status for ${task.title}`}
                                    value={task.status}
                                    disabled={pendingStatusTaskId !== null}
                                    onChange={(event) => { void handleStatusChange(task, event.target.value as ChoreTask['status']); }}
                                    className="max-w-36 rounded-lg border border-[#E3EAE4] bg-white px-2 py-1.5 text-xs text-[#202B25] dark:border-[#354A3D] dark:bg-[#26372E] dark:text-[#F1F4F0] disabled:opacity-60"
                                  >
                                    {TASK_STATUSES.map((status) => <option key={status} value={status}>{getTaskStatusLabel(status)}</option>)}
                                  </select>
                                </div>
                              )}
                              {isCompleted && canUpdateTaskStatus && (
                                <button
                                  type="button"
                                  disabled={pendingStatusTaskId !== null}
                                  onClick={() => { void handleStatusChange(task, 'TODO'); }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-[#1D2A23] dark:text-emerald-300 dark:hover:bg-emerald-950/40 disabled:opacity-50"
                                  title="Reopen task"
                                >
                                  {isChangingStatus ? <Loader2 className="h-3 w-3 animate-spin" /> : <RotateCcw className="h-3 w-3" />}
                                  <span>Reopen</span>
                                </button>
                              )}
                              {!isCompleted && canCreateTasks && (
                                <button
                                  type="button"
                                  disabled={pendingSave !== null || pendingDeleteTaskId !== null}
                                  onClick={() => openEditModal(task)}
                                  className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 p-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                                  title="Edit task"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                              )}
                              {canDeleteTasks && (
                                <button
                                  type="button"
                                  disabled={pendingDeleteTaskId !== null}
                                  onClick={() => { void handleDelete(task.id); }}
                                  className="text-red-500 hover:text-red-700 p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                                  title={isDeleting ? 'Deleting task' : 'Delete task'}
                                  aria-label={isDeleting ? 'Deleting task' : `Delete task ${task.title}`}
                                >
                                  {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                </button>
                              )}
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </section>
            ))}
        </div>
      )}

      {/* Add / Edit Chore Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => pendingSave === null && setIsModalOpen(false)}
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
            <TaskAssignmentField
              canAssign={canAssignTasks}
              members={assignableMembers}
              selectedUserIds={assignedUserIds}
              onChange={setAssignedUserIds}
            />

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
            <Button variant="ghost" type="button" disabled={pendingSave !== null} onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={pendingSave !== null} isLoading={pendingSave !== null}>
              {pendingSave ? 'Saving…' : editingTask ? 'Save Changes' : 'Schedule Chore'}
            </Button>
          </div>
        </form>
      </Modal>
        </>
      )}
    </div>
  );
};
