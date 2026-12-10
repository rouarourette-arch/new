import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChoreTask } from '../types';
import { apiClient } from '../services/apiClient';
import { livingService } from '../services/livingService';
import { classifyDashboardTasks } from '../pages/living/livingDashboardModel';
import {
  classifyTaskCategory,
  DEFAULT_TASK_FILTERS,
  filterTaskList,
  getActiveTaskCount,
  getOverdueDurationLabel,
  getTaskStatusLabel,
  getWorkspaceTodayIsoDate,
  groupTasksByCategory,
  resetTaskFilters,
  TASK_STATUSES,
  toTaskApiFilters,
  type TaskListFilters,
} from '../pages/living/livingTasksModel';

vi.mock('../services/apiClient', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const task = (id: string, status: ChoreTask['status'], dueDate: string | null, extra: Partial<ChoreTask> = {}): ChoreTask => ({
  id, title: id, status, dueDate, ...extra,
});

describe('Living task lifecycle, filters, and dashboard summaries', () => {
  beforeEach(() => vi.clearAllMocks());

  it('supports all backend statuses and exposes labels for each state', () => {
    expect(TASK_STATUSES).toEqual(['TODO', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']);
    expect(TASK_STATUSES.map(getTaskStatusLabel)).toEqual(['To do', 'In progress', 'Completed', 'Cancelled']);
  });

  it('combines status, priority, assignee, and date filters without classifying missing dates', () => {
    const tasks = [
      task('mine-overdue', 'IN_PROGRESS', '2026-06-10', { priority: 'HIGH', assignedUserIds: ['other', 'me'] }),
      task('mine-future', 'TODO', '2026-06-20', { priority: 'HIGH', assignedUserIds: ['me'] }),
      task('mine-today', 'TODO', '2026-06-15', { priority: 'HIGH', assignedUserIds: ['me'] }),
      task('other-overdue', 'TODO', '2026-06-10', { priority: 'HIGH', assignedUserIds: ['other'] }),
      task('no-date', 'TODO', null, { priority: 'HIGH', assignedUserIds: ['me'] }),
      task('cancelled', 'CANCELLED', '2026-06-10', { priority: 'HIGH', assignedUserIds: ['me'] }),
      task('wrong-priority', 'IN_PROGRESS', '2026-06-10', { priority: 'LOW', assignedUserIds: ['me'] }),
    ];
    const filters: TaskListFilters = { status: 'IN_PROGRESS', priority: 'HIGH', assignee: 'ME', due: 'OVERDUE' };
    expect(filterTaskList(tasks, filters, 'me', '2026-06-15').map(({ id }) => id)).toEqual(['mine-overdue']);
    expect(filterTaskList(tasks, { ...filters, due: 'UPCOMING', status: 'ALL' }, 'me', '2026-06-15').map(({ id }) => id)).toEqual(['mine-future']);
    expect(filterTaskList(tasks, { ...filters, status: 'ALL', due: 'OVERDUE' }, 'me', '2026-06-15').map(({ id }) => id)).toEqual(['mine-overdue']);
    expect(filterTaskList(tasks, { ...filters, status: 'ALL', due: 'ALL' }, 'me', '2026-06-15').map(({ id }) => id)).toEqual(['mine-overdue', 'mine-future', 'mine-today', 'no-date', 'cancelled']);
  });

  it('builds supported backend query filters for a member, Me, and combined filters', () => {
    expect(toTaskApiFilters({ status: 'ALL', priority: 'ALL', assignee: 'ALL', due: 'ALL' }, 'me')).toEqual({});
    expect(toTaskApiFilters({ status: 'IN_PROGRESS', priority: 'HIGH', assignee: 'ME', due: 'OVERDUE' }, 'me')).toEqual({
      status: 'IN_PROGRESS', priority: 'HIGH', assignedUserId: 'me',
    });
    expect(toTaskApiFilters({ status: 'ALL', priority: 'ALL', assignee: 'member-2', due: 'UPCOMING' }, 'me')).toEqual({ assignedUserId: 'member-2' });
  });

  it('resets every task filter', () => {
    expect(resetTaskFilters()).toEqual(DEFAULT_TASK_FILTERS);
    expect(resetTaskFilters()).not.toBe(DEFAULT_TASK_FILTERS);
  });

  it('counts TODO and IN_PROGRESS as active but excludes completed and cancelled tasks', () => {
    expect(getActiveTaskCount([
      task('todo', 'TODO', null),
      task('progress', 'IN_PROGRESS', null),
      task('completed', 'COMPLETED', null),
      task('cancelled', 'CANCELLED', null),
    ])).toBe(2);
  });

  it('keeps completed tasks in Completed and excludes cancelled tasks from date sections', () => {
    const sections = classifyDashboardTasks([
      task('todo-future', 'TODO', '2026-06-20'),
      task('progress-overdue', 'IN_PROGRESS', '2026-06-10'),
      task('completed', 'COMPLETED', '2026-06-10'),
      task('cancelled', 'CANCELLED', '2026-06-10'),
      task('no-date', 'TODO', null),
    ], '2026-06-15');
    expect(sections.upcoming.map(({ id }) => id)).toEqual(['todo-future']);
    expect(sections.overdue.map(({ id }) => id)).toEqual(['progress-overdue']);
    expect(sections.completed.map(({ id }) => id)).toEqual(['completed']);
  });

  it('maps filters to the existing list API and persists status changes through its endpoint', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ tasks: [
      { id: 'task-1', title: 'Task', status: 'IN_PROGRESS', priority: 'HIGH', assignees: [{ id: 'me', fullName: 'Me' }] },
    ] });
    const filtered = await livingService.getTasks('living-1', { status: 'IN_PROGRESS', priority: 'HIGH', assignedUserId: 'me' });
    expect(apiClient.get).toHaveBeenCalledWith('/households/living-1/tasks', {
      params: { status: 'IN_PROGRESS', priority: 'HIGH', assignedUserId: 'me' },
    });
    expect(filtered[0]).toMatchObject({ status: 'IN_PROGRESS', assignedUserIds: ['me'] });

    vi.mocked(apiClient.patch).mockResolvedValueOnce({ task: {
      id: 'task-1', title: 'Task', status: 'CANCELLED', assignees: [{ id: 'me', fullName: 'Me' }],
    } });
    await expect(livingService.updateTaskStatus('living-1', 'task-1', 'CANCELLED')).resolves.toMatchObject({
      status: 'CANCELLED', assignedUserIds: ['me'],
    });
    expect(apiClient.patch).toHaveBeenCalledWith('/households/living-1/tasks/task-1/status', { status: 'CANCELLED' });

    vi.mocked(apiClient.get).mockResolvedValueOnce({ tasks: [
      { id: 'task-1', title: 'Task', status: 'CANCELLED', assignees: [{ id: 'me', fullName: 'Me' }] },
    ] });
    await expect(livingService.getTasks('living-1')).resolves.toMatchObject([{ status: 'CANCELLED' }]);
    expect(apiClient.get).toHaveBeenLastCalledWith('/households/living-1/tasks', undefined);
  });

  it('classifies tasks into Overdue, Upcoming, and Completed accurately without marking completed or undated tasks as overdue', () => {
    const today = '2026-12-07';
    const tasks = [
      task('upcoming-future', 'TODO', '2026-12-10'),
      task('upcoming-today', 'IN_PROGRESS', '2026-12-07'),
      task('upcoming-nodate', 'TODO', null),
      task('overdue-incomplete', 'TODO', '2026-12-05'),
      task('completed-past-due', 'COMPLETED', '2026-12-01'),
    ];

    expect(classifyTaskCategory(tasks[0], today)).toBe('UPCOMING');
    expect(classifyTaskCategory(tasks[1], today)).toBe('UPCOMING');
    expect(classifyTaskCategory(tasks[2], today)).toBe('UPCOMING');
    expect(classifyTaskCategory(tasks[3], today)).toBe('OVERDUE');
    expect(classifyTaskCategory(tasks[4], today)).toBe('COMPLETED');

    const grouped = groupTasksByCategory(tasks, today);
    expect(grouped.overdue.map((t) => t.id)).toEqual(['overdue-incomplete']);
    expect(grouped.upcoming.map((t) => t.id)).toEqual(['upcoming-future', 'upcoming-today', 'upcoming-nodate']);
    expect(grouped.completed.map((t) => t.id)).toEqual(['completed-past-due']);

    expect(getOverdueDurationLabel('2026-12-05', today)).toBe('Overdue by 2 days');
    expect(getOverdueDurationLabel('2026-12-06', today)).toBe('Overdue by 1 day');
    expect(getOverdueDurationLabel('2026-12-07', today)).toBeNull();
    expect(getOverdueDurationLabel(null, today)).toBeNull();
    expect(getWorkspaceTodayIsoDate('America/New_York', new Date('2026-12-07T03:00:00.000Z'))).toBe('2026-12-06');
  });
});
