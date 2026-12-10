import type { ChoreTask, WorkspaceMember } from '../../types';

export type TaskStatusFilter = 'ALL' | ChoreTask['status'];
export type TaskPriorityFilter = 'ALL' | 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type TaskAssigneeFilter = 'ALL' | 'ME' | string;
export type TaskDueFilter = 'ALL' | 'OVERDUE' | 'UPCOMING';
export type TaskVisualCategory = 'UPCOMING' | 'OVERDUE' | 'COMPLETED';
export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;

export interface TaskListFilters {
  status: TaskStatusFilter;
  priority: TaskPriorityFilter;
  assignee: TaskAssigneeFilter;
  due: TaskDueFilter;
}

export interface TaskApiFilters {
  status?: ChoreTask['status'];
  priority?: string;
  assignedUserId?: string;
}

export const DEFAULT_TASK_FILTERS: TaskListFilters = {
  status: 'ALL',
  priority: 'ALL',
  assignee: 'ALL',
  due: 'ALL',
};

export function resetTaskFilters(): TaskListFilters {
  return { ...DEFAULT_TASK_FILTERS };
}

export function getTaskStatusLabel(status: ChoreTask['status']): string {
  return status === 'TODO' ? 'To do' : status.replace('_', ' ').toLowerCase().replace(/^./, (letter) => letter.toUpperCase());
}

export function toTaskApiFilters(filters: TaskListFilters, currentUserId: string): TaskApiFilters {
  return {
    ...(filters.status !== 'ALL' ? { status: filters.status } : {}),
    ...(filters.priority !== 'ALL' ? { priority: filters.priority } : {}),
    ...(filters.assignee === 'ME' && currentUserId
      ? { assignedUserId: currentUserId }
      : filters.assignee !== 'ALL' && filters.assignee !== 'ME'
        ? { assignedUserId: filters.assignee }
        : {}),
  };
}

export function filterTaskList(
  tasks: ChoreTask[],
  filters: TaskListFilters,
  currentUserId: string,
  today: string,
): ChoreTask[] {
  return tasks.filter((task) => {
    if (filters.status !== 'ALL' && task.status !== filters.status) return false;
    if (filters.priority !== 'ALL' && task.priority !== filters.priority) return false;

    if (filters.assignee !== 'ALL') {
      const ids = task.assignedUserIds ?? task.assignees?.map(({ id }) => id) ?? [];
      const matchesAssignee = filters.assignee === 'ME'
        ? ids.includes(currentUserId) || task.assignedToId === currentUserId
        : ids.includes(filters.assignee) || task.assignedToId === filters.assignee;
      if (!matchesAssignee) return false;
    }

    if (filters.due !== 'ALL') {
      if (task.status === 'COMPLETED' || task.status === 'CANCELLED' || !task.dueDate) return false;
      if (filters.due === 'OVERDUE' && task.dueDate >= today) return false;
      if (filters.due === 'UPCOMING' && task.dueDate <= today) return false;
    }
    return true;
  });
}

export function getActiveTaskCount(tasks: ChoreTask[]): number {
  return tasks.filter((task) => task.status === 'TODO' || task.status === 'IN_PROGRESS').length;
}

export function getActiveAssigneeOptions(members: WorkspaceMember[]): WorkspaceMember[] {
  return members.filter((member) => member.status === 'ACTIVE' && Boolean(member.userId));
}

export function getWorkspaceTodayIsoDate(timezone?: string | null, now = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      ...(timezone ? { timeZone: timezone } : {}),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const year = parts.find((part) => part.type === 'year')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;
    const day = parts.find((part) => part.type === 'day')?.value;
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Fallback to UTC ISO date if timezone string is invalid
  }
  return now.toISOString().slice(0, 10);
}

const ISO_DATE_PREFIX_RE = /^\d{4}-\d{2}-\d{2}$/;

export function classifyTaskCategory(task: ChoreTask, todayIsoDate: string): TaskVisualCategory {
  if (task.status === 'COMPLETED' || task.status === 'CANCELLED') {
    return 'COMPLETED';
  }
  const dueKey = task.dueDate ? task.dueDate.slice(0, 10) : '';
  if (ISO_DATE_PREFIX_RE.test(dueKey) && dueKey < todayIsoDate) {
    return 'OVERDUE';
  }
  return 'UPCOMING';
}

export function getOverdueDurationLabel(dueDate: string | null | undefined, todayIsoDate: string): string | null {
  if (!dueDate) return null;
  const dueKey = dueDate.slice(0, 10);
  if (!ISO_DATE_PREFIX_RE.test(dueKey) || !ISO_DATE_PREFIX_RE.test(todayIsoDate) || dueKey >= todayIsoDate) {
    return null;
  }
  const [dy, dm, dd] = dueKey.split('-').map(Number);
  const [ty, tm, td] = todayIsoDate.split('-').map(Number);
  const diffDays = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(dy, dm - 1, dd)) / 86_400_000);
  if (diffDays <= 0) return null;
  return diffDays === 1 ? 'Overdue by 1 day' : `Overdue by ${diffDays} days`;
}

export function formatTaskDateDisplay(value?: string | null): string {
  if (!value) return 'No due date';
  const trimmed = value.trim();
  if (!trimmed) return 'No due date';
  if (ISO_DATE_PREFIX_RE.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    return new Intl.DateTimeFormat(undefined, {
      timeZone: 'UTC',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(Date.UTC(y, m - 1, d)));
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime()) && trimmed.includes('T')) {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(parsed);
  }
  return trimmed;
}

export function groupTasksByCategory(tasks: ChoreTask[], todayIsoDate: string) {
  const overdue: ChoreTask[] = [];
  const upcoming: ChoreTask[] = [];
  const completed: ChoreTask[] = [];

  for (const task of tasks) {
    const category = classifyTaskCategory(task, todayIsoDate);
    if (category === 'OVERDUE') overdue.push(task);
    else if (category === 'COMPLETED') completed.push(task);
    else upcoming.push(task);
  }

  return { overdue, upcoming, completed };
}
