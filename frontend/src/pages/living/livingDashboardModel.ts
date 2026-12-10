import type { ChoreTask, Expense } from '../../types';

export interface DashboardDateRange {
  fromDate: string;
  toDate: string;
}

/** UTC ISO boundaries avoid local-time/DST shifts in date-only expense filters. */
export function getCalendarMonthRange(now: Date): DashboardDateRange {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  return {
    fromDate: new Date(Date.UTC(year, month, 1, 0, 0, 0, 0)).toISOString(),
    toDate: new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999)).toISOString(),
  };
}

export interface DashboardTaskSections {
  upcoming: ChoreTask[];
  overdue: ChoreTask[];
  completed: ChoreTask[];
}

export function getTasksAssignedToUser(tasks: ChoreTask[], userId: string, memberId?: string | null): ChoreTask[] {
  const identities = new Set([userId, ...(memberId ? [memberId] : [])]);
  return tasks.filter((task) => {
    const assigneeIds = task.assignedUserIds ?? task.assignees?.map(({ id }) => id) ?? [];
    if (assigneeIds.some((id) => identities.has(id))) return true;
    // Keep compatibility with task objects created by the older single-assignee mapper.
    return Boolean(task.assignedToId && identities.has(task.assignedToId));
  });
}

export function classifyDashboardTasks(tasks: ChoreTask[], today: string): DashboardTaskSections {
  const upcoming: ChoreTask[] = [];
  const overdue: ChoreTask[] = [];
  const completed: ChoreTask[] = [];

  for (const task of tasks) {
    if (task.status === 'COMPLETED') {
      completed.push(task);
    } else if (task.status !== 'CANCELLED' && task.dueDate) {
      // Due today remains visible in the upcoming/current tasks section.
      if (task.dueDate >= today) upcoming.push(task);
      else overdue.push(task);
    }
    // Incomplete tasks without a due date are intentionally unclassified.
  }

  const byDueDate = (a: ChoreTask, b: ChoreTask) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '');
  upcoming.sort(byDueDate);
  overdue.sort(byDueDate);
  completed.sort((a, b) => (b.lastCompletedDate ?? '').localeCompare(a.lastCompletedDate ?? ''));
  return { upcoming, overdue, completed };
}

export function sumExpenseAmounts(expenses: Array<{ amount: number }>): number {
  return expenses.reduce((sum, expense) => sum + expense.amount, 0);
}

export function getUserRelevantExpenses(expenses: Expense[], userId: string, memberId?: string): Expense[] {
  return expenses.filter((expense) =>
    expense.paidById === userId || expense.splitWith.some((share) =>
      share.memberId === userId || (memberId !== undefined && share.memberId === memberId),
    ),
  );
}

export function isDashboardStateForWorkspace<T extends { workspaceId?: string }>(
  state: T,
  workspaceId?: string | null,
): boolean {
  return Boolean(workspaceId && state.workspaceId === workspaceId);
}
