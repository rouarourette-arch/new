import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BillReminder, ChoreTask, Expense, MasterCalendarEvent, ShoppingItem, Workspace, WorkspaceMember } from '../types';
import { apiClient } from '../services/apiClient';
import { livingService } from '../services/livingService';
import { classifyDashboardTasks, getCalendarMonthRange, getTasksAssignedToUser, getUserRelevantExpenses, isDashboardStateForWorkspace, sumExpenseAmounts } from '../pages/living/livingDashboardModel';
import { DashboardTaskOverview, DebtSummaryPanel, LivingDashboardPage, mapDashboardDebtSummary } from '../pages/living/LivingDashboardPage';

const contextMock = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('../contexts/DataContext', () => ({ useData: () => contextMock.value }));
vi.mock('../services/apiClient', () => ({ apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));

const task = (id: string, status: ChoreTask['status'], dueDate?: string): ChoreTask => ({
  id, title: id, status, dueDate: dueDate ?? null,
});

const baseContext = (role: Workspace['role'] = 'WORKSPACE_OWNER') => {
  const permissions = role === 'WORKSPACE_OWNER'
    ? ['members:view', 'expenses:view', 'expenses:create']
    : ['expenses:view'];
  const workspace: Workspace = { id: 'living-one', name: 'Maple House', type: 'LIVING', role, permissions };
  return {
    currentUser: { id: 'user-1', name: 'Jamie Rivera' },
    activeWorkspace: workspace,
    members: [] as WorkspaceMember[], tasks: [] as ChoreTask[], updateTaskStatus: vi.fn(), shoppingList: [] as ShoppingItem[], toggleShoppingItem: vi.fn(),
    expenses: [] as Expense[], bills: [] as BillReminder[], calendarEvents: [] as MasterCalendarEvent[], isWorkspaceDataLoading: false, workspaceDataErrors: [] as string[],
    workspaceResourceStates: {
      members: { workspaceId: workspace.id, workspaceType: 'LIVING', status: 'empty' },
      tasks: { workspaceId: workspace.id, workspaceType: 'LIVING', status: 'empty' },
      expenses: { workspaceId: workspace.id, workspaceType: 'LIVING', status: 'empty' },
      shoppingItems: { workspaceId: workspace.id, workspaceType: 'LIVING', status: 'empty' },
      bills: { workspaceId: workspace.id, workspaceType: 'LIVING', status: 'empty' },
    },
  };
};

describe('Living household dashboard', () => {
  beforeEach(() => {
    contextMock.value = baseContext();
    vi.clearAllMocks();
  });

  it('uses inclusive UTC calendar-month boundaries across month and year transitions', () => {
    expect(getCalendarMonthRange(new Date('2026-01-31T23:45:00-08:00'))).toEqual({
      fromDate: '2026-02-01T00:00:00.000Z',
      toDate: '2026-02-28T23:59:59.999Z',
    });
    expect(getCalendarMonthRange(new Date('2024-12-31T23:59:59.999Z'))).toEqual({
      fromDate: '2024-12-01T00:00:00.000Z',
      toDate: '2024-12-31T23:59:59.999Z',
    });
    expect(getCalendarMonthRange(new Date('2024-02-14T12:00:00.000Z')).toDate).toBe('2024-02-29T23:59:59.999Z');
  });

  it('passes explicit date boundaries to the existing expense API and totals only returned records', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ expenses: [{ id: 'e1', amount: '12.50' }] });
    const range = getCalendarMonthRange(new Date('2026-06-15T12:00:00Z'));
    const result = await livingService.getExpenses('living-one', range);
    expect(apiClient.get).toHaveBeenCalledWith('/households/living-one/expenses', { params: range });
    expect(sumExpenseAmounts(result)).toBe(12.5);
  });

  it('sends assignedUserIds arrays and maps every assignee from create and update responses', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ task: {
      id: 'task-created', title: 'Clean', status: 'TODO',
      assignees: [{ id: 'user-a', fullName: 'A' }, { id: 'user-b', fullName: 'B' }],
    } });
    const created = await livingService.createTask('living-one', {
      title: 'Clean', priority: 'MEDIUM', assignedUserIds: ['user-a', 'user-b'],
    });
    expect(apiClient.post).toHaveBeenCalledWith('/households/living-one/tasks', expect.objectContaining({
      assignedUserIds: ['user-a', 'user-b'],
    }));
    expect(created.assignedUserIds).toEqual(['user-a', 'user-b']);
    expect(created.assignees?.map(({ fullName }) => fullName)).toEqual(['A', 'B']);

    vi.mocked(apiClient.post).mockResolvedValueOnce({ task: {
      id: 'task-unassigned', title: 'Sweep', status: 'TODO', assignees: [],
    } });
    await livingService.createTask('living-one', {
      title: 'Sweep', priority: 'LOW', assignedUserIds: [],
    });
    expect(apiClient.post).toHaveBeenLastCalledWith('/households/living-one/tasks', expect.objectContaining({ assignedUserIds: [] }));

    vi.mocked(apiClient.patch).mockResolvedValueOnce({ task: {
      id: 'task-created', title: 'Clean', status: 'TODO',
      assignees: [{ id: 'user-b', fullName: 'B' }],
    } });
    const updated = await livingService.updateTask('living-one', 'task-created', { assignedUserIds: ['user-b'] });
    expect(apiClient.patch).toHaveBeenCalledWith('/households/living-one/tasks/task-created', { assignedUserIds: ['user-b'] });
    expect(updated.assignedUserIds).toEqual(['user-b']);
    expect(updated.assignees?.[0]).toMatchObject({ id: 'user-b', fullName: 'B' });

    vi.mocked(apiClient.patch).mockResolvedValueOnce({ task: {
      id: 'task-created', title: 'Clean', status: 'COMPLETED',
      assignees: [{ id: 'user-b', fullName: 'B' }],
    } });
    const statusUpdated = await livingService.updateTaskStatus('living-one', 'task-created', 'COMPLETED');
    expect(statusUpdated.status).toBe('COMPLETED');
    expect(statusUpdated.assignedUserIds).toEqual(['user-b']);
  });

  it('uses the existing household and authenticated-member debt summary endpoints', async () => {
    vi.mocked(apiClient.get)
      .mockResolvedValueOnce({ household: { name: 'Maple House', memberCount: 3, status: 'ACTIVE' } })
      .mockResolvedValueOnce({ summary: { totalIOwe: 8, totalOwedToMe: 20, netBalance: 12 } });
    await expect(livingService.getHousehold('living-one')).resolves.toMatchObject({ memberCount: 3, status: 'ACTIVE' });
    await expect(livingService.getDebtsSummary('living-one')).resolves.toMatchObject({ totalIOwe: 8, totalOwedToMe: 20, netBalance: 12 });
    expect(apiClient.get).toHaveBeenNthCalledWith(1, '/households/living-one');
    expect(apiClient.get).toHaveBeenNthCalledWith(2, '/households/living-one/debts/summary');
  });

  it('classifies tasks once by status and due date, leaving incomplete tasks without dates outside date sections', () => {
    const tasks = [
      task('tomorrow', 'TODO', '2026-06-16'),
      task('today', 'IN_PROGRESS', '2026-06-15'),
      task('past', 'TODO', '2026-06-14'),
      task('done-past', 'COMPLETED', '2026-06-13'),
      task('no-date', 'TODO'),
    ];
    const sections = classifyDashboardTasks(tasks, '2026-06-15');
    expect(sections.upcoming.map(({ id }) => id)).toEqual(['today', 'tomorrow']);
    expect(sections.overdue.map(({ id }) => id)).toEqual(['past']);
    expect(sections.completed.map(({ id }) => id)).toEqual(['done-past']);
    expect([...sections.upcoming, ...sections.overdue, ...sections.completed].map(({ id }) => id)).not.toContain('no-date');
  });

  it('includes tasks for the current user when they are any member of the assignee list', () => {
    const assigned: ChoreTask = {
      id: 'multi', title: 'Shared chore', status: 'TODO', assignedUserIds: ['other-user', 'user-1'],
      assignees: [{ id: 'other-user', fullName: 'Other' }, { id: 'user-1', fullName: 'Jamie' }],
    };
    const unrelated: ChoreTask = { id: 'other', title: 'Other task', status: 'TODO', assignedUserIds: ['other-user'] };
    expect(getTasksAssignedToUser([assigned, unrelated], 'user-1').map(({ id }) => id)).toEqual(['multi']);
  });

  it('limits roommate expense rows to expenses they paid or were included in', () => {
    const makeExpense = (id: string, paidById: string, memberId: string): Expense => ({
      id, title: id, category: 'Other', amount: 30, paidById, splitType: 'EQUAL',
      splitWith: [{ memberId, shareAmount: 30, settled: false }],
    });
    const visible = getUserRelevantExpenses([
      makeExpense('my-share', 'someone-else', 'user-1'),
      makeExpense('paid-by-me', 'user-1', 'someone-else'),
      makeExpense('other-member', 'someone-else', 'someone-else'),
    ], 'user-1');
    expect(visible.map(({ id }) => id)).toEqual(['my-share', 'paid-by-me']);
  });

  it('renders all server-provided debt totals without recalculating them', () => {
    const html = renderToStaticMarkup(<DebtSummaryPanel state={{ status: 'success', workspaceId: 'living-one', data: { totalIOwe: 12.34, totalOwedToMe: 40, netBalance: 27.66 } }} />);
    expect(html).toContain('You owe');
    expect(html).toContain('$12.34');
    expect(html).toContain('Owed to you');
    expect(html).toContain('$40.00');
    expect(html).toContain('Net balance');
    expect(html).toContain('$27.66');
  });

  it('maps the OWNER household total and renders outstanding and empty balances in TND', () => {
    const outstanding = mapDashboardDebtSummary({ scope: 'HOUSEHOLD', totalOutstanding: 42.5, balances: [] }, true);
    expect(outstanding?.totalOutstanding).toBe(42.5);
    const outstandingHtml = renderToStaticMarkup(<DebtSummaryPanel state={{ status: 'success', workspaceId: 'living-one', data: outstanding! }} isOwner />);
    expect(outstandingHtml).toContain('Total outstanding shared debts');
    expect(outstandingHtml).toContain('42.500 TND');
    expect(outstandingHtml).not.toContain('Your household balance could not be loaded');

    const empty = mapDashboardDebtSummary({ scope: 'HOUSEHOLD', totalOutstanding: 0, balances: [] }, true);
    expect(empty?.totalOutstanding).toBe(0);
    const emptyHtml = renderToStaticMarkup(<DebtSummaryPanel state={{ status: 'success', workspaceId: 'living-one', data: empty! }} isOwner />);
    expect(emptyHtml).toContain('0.000 TND');
    expect(mapDashboardDebtSummary({ totalIOwe: 0, totalOwedToMe: 0, netBalance: 0 }, true)).toBeNull();
  });

  it('keeps the roommate personal balance mapping unchanged', () => {
    expect(mapDashboardDebtSummary({ scope: 'PERSONAL', totalIOwe: 8, totalOwedToMe: 20, netBalance: 12 }, false))
      .toMatchObject({ totalIOwe: 8, totalOwedToMe: 20, netBalance: 12 });
  });

  it('shows task loading, error, and successful empty states distinctly', () => {
    const sections = classifyDashboardTasks([], '2026-06-15');
    const loading = renderToStaticMarkup(<DashboardTaskOverview state="loading" loading={false} tasks={[]} sections={sections} onToggle={() => {}} />);
    const error = renderToStaticMarkup(<DashboardTaskOverview state="error" loading={false} tasks={[]} sections={sections} onToggle={() => {}} />);
    const empty = renderToStaticMarkup(<DashboardTaskOverview state="empty" loading={false} tasks={[]} sections={sections} onToggle={() => {}} />);
    expect(loading).toContain('Loading tasks');
    expect(error).toContain('Tasks could not be loaded');
    expect(empty).toContain('No household tasks yet');
  });

  it('does not treat a result from a previous workspace as current dashboard state', () => {
    expect(isDashboardStateForWorkspace({ status: 'success', workspaceId: 'living-old' }, 'living-new')).toBe(false);
    expect(isDashboardStateForWorkspace({ status: 'success', workspaceId: 'living-new' }, 'living-new')).toBe(true);
  });

  it('preserves owner quick navigation and management-only dashboard sections', () => {
    contextMock.value = baseContext('WORKSPACE_OWNER');
    const html = renderToStaticMarkup(<MemoryRouter><LivingDashboardPage /></MemoryRouter>);
    expect(html).toContain('Manage Members');
    expect(html).toContain('Household Tasks');
    expect(html).toContain('Open Ledger');
    expect(html).toContain('Pantry List');
    expect(html).toContain('Manage Roommate Profiles');
    expect(html).not.toContain('My Assigned Chores');
  });

  it('preserves roommate-specific task visibility and hides management-only roster', () => {
    contextMock.value = baseContext('ROOMMATE');
    const html = renderToStaticMarkup(<MemoryRouter><LivingDashboardPage /></MemoryRouter>);
    expect(html).toContain('My Assigned Chores');
    expect(html).toContain('Your Household Balance');
    expect(html).toContain('All Tasks');
    expect(html).toContain('Upcoming Household Events');
    expect(html).not.toContain('House Roommates');
    expect(html).not.toContain('Manage Members');
  });
});
