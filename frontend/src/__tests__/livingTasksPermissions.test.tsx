import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const context = vi.hoisted(() => ({ value: {} as Record<string, any> }));
vi.mock('../contexts/DataContext', () => ({ useData: () => context.value }));

import { getAssignableTaskMembers, getTaskAssignmentUpdate, getTaskAssigneesForDisplay, LivingTasksPage, TaskAssignmentField } from '../pages/living/LivingTasksPage';

describe('Living Tasks effective-permission UI', () => {
  const workspace = (role: string, permissions: string[]) => ({
    id: 'living-1', name: 'Home', type: 'LIVING', role, permissions,
  });

  beforeEach(() => {
    context.value = {
      tasks: [{ id: 'task-1', title: 'Take out bins', description: '', priority: 'MEDIUM', status: 'TODO', dueDate: 'Tomorrow' }],
      members: [{ id: 'membership-1', userId: 'member-1', name: 'Member', email: 'member@example.test', status: 'ACTIVE' }],
      addTask: vi.fn(), updateTask: vi.fn(), updateTaskStatus: vi.fn(), deleteTask: vi.fn(), refreshTasks: vi.fn(),
      activeWorkspace: workspace('ROOMMATE', ['tasks:create', 'tasks:update_status']),
      workspaceResourceStates: { tasks: { workspaceId: 'living-1', workspaceType: 'LIVING', status: 'success' } },
    };
  });

  it('shows only actions granted to OWNER and ROOMMATE effective permissions', () => {
    context.value.activeWorkspace = workspace('WORKSPACE_OWNER', ['tasks:create', 'tasks:assign', 'tasks:update_status', 'tasks:delete']);
    const ownerMarkup = renderToStaticMarkup(<LivingTasksPage />);
    expect(ownerMarkup).toContain('Assign New Chore');
    expect(ownerMarkup).toContain('Change status for Take out bins');
    expect(ownerMarkup).toContain('value="TODO"');
    expect(ownerMarkup).toContain('value="IN_PROGRESS"');
    expect(ownerMarkup).toContain('value="COMPLETED"');
    expect(ownerMarkup).toContain('value="CANCELLED"');
    expect(ownerMarkup).toContain('Edit task');
    expect(ownerMarkup).toContain('Delete task');
    expect(renderToStaticMarkup(<TaskAssignmentField canAssign members={context.value.members} selectedUserIds={[]} onChange={() => {}} />)).toContain('Assigned household members');

    context.value.activeWorkspace = workspace('ROOMMATE', ['tasks:create', 'tasks:update_status']);
    const roommateMarkup = renderToStaticMarkup(<LivingTasksPage />);
    expect(roommateMarkup).toContain('Assign New Chore');
    expect(roommateMarkup).toContain('Change status for Take out bins');
    expect(roommateMarkup).toContain('Edit task');
    expect(roommateMarkup).not.toContain('Delete task');
    expect(renderToStaticMarkup(<TaskAssignmentField canAssign={false} members={context.value.members} selectedUserIds={[]} onChange={() => {}} />)).not.toContain('Assigned household members');
  });

  it('hides every mutation control for PROVIDER and read-only custom roles', () => {
    for (const selectedWorkspace of [
      workspace('PROVIDER', ['expenses:view']),
      workspace('CUSTOM', ['expenses:view']),
    ]) {
      context.value.activeWorkspace = selectedWorkspace;
      const markup = renderToStaticMarkup(<LivingTasksPage />);
      expect(markup).not.toContain('Assign New Chore');
      expect(markup).not.toContain('Change status for Take out bins');
      expect(markup).not.toContain('Edit task');
      expect(markup).not.toContain('Delete task');
      expect(renderToStaticMarkup(<TaskAssignmentField canAssign={false} members={context.value.members} selectedUserIds={[]} onChange={() => {}} />)).not.toContain('Assigned household members');
    }
  });

  it('limits assignment options to active members and preserves assignments for ROOMMATE edits', () => {
    const members = [
      ...context.value.members,
      { id: 'inactive', userId: 'inactive-user', name: 'Inactive', email: 'inactive@example.test', status: 'SUSPENDED' },
      { id: 'no-user-id', name: 'External', email: 'external@example.test', status: 'ACTIVE' },
    ];
    expect(getAssignableTaskMembers(members).map(({ userId }) => userId)).toEqual(['member-1']);
    expect(getTaskAssignmentUpdate(false, ['member-1'])).toEqual({});
    expect(getTaskAssignmentUpdate(true, [])).toEqual({ assignedUserIds: [] });
    expect(getTaskAssignmentUpdate(true, ['member-1', 'second'])).toEqual({ assignedUserIds: ['member-1', 'second'] });
  });

  it('renders all distinct assignees and returns an empty list for unassigned tasks', () => {
    const assigned = getTaskAssigneesForDisplay({
      id: 'multi', title: 'Shared task', status: 'TODO', assignedToId: 'first',
      assignees: [{ id: 'first', fullName: 'First' }, { id: 'second', fullName: 'Second' }, { id: 'first', fullName: 'First duplicate' }],
    });
    expect(assigned.map(({ fullName }) => fullName)).toEqual(['First', 'Second']);
    expect(getTaskAssigneesForDisplay({ id: 'none', title: 'Unassigned', status: 'TODO', assignedUserIds: [], assignees: [] })).toEqual([]);

    context.value.tasks = [
      { id: 'multi', title: 'Shared task', status: 'TODO', assignees: [{ id: 'first', fullName: 'First' }, { id: 'second', fullName: 'Second' }] },
      { id: 'unassigned', title: 'Solo task', status: 'TODO', assignees: [] },
    ];
    const markup = renderToStaticMarkup(<LivingTasksPage />);
    expect(markup).toContain('First, Second');
    expect(markup).toContain('Unassigned');
  });
});
