import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChoreOccurrence, Workspace, WorkspaceMember } from '../types';
import { apiClient } from '../services/apiClient';
import { livingService } from '../services/livingService';
import { ChoreMemberPicker, LivingChoresPage } from '../pages/living/LivingChoresPage';
import { LivingTasksPage } from '../pages/living/LivingTasksPage';
import {
  buildCreateChoreProposalPayload,
  buildCreateChoreTemplatePayload,
  buildUpdateChoreTemplatePayload,
  canCancelChoreOccurrence,
  canCompleteChoreOccurrence,
  canManageRecurringChores,
  canViewRecurringChores,
  classifyChoreOccurrences,
  getEligibleChoreMembers,
  haveRotationMembersChanged,
  isChoreOccurrenceOverdue,
  validateChoreFormInput,
} from '../pages/living/livingChoresModel';

const contextMock = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));

vi.mock('../contexts/DataContext', () => ({ useData: () => contextMock.value }));
vi.mock('../services/apiClient', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const makeMembers = (): WorkspaceMember[] => [
  { id: 'm1', userId: 'owner-1', name: 'Owner One', email: 'owner@example.test', role: 'WORKSPACE_OWNER', status: 'ACTIVE' },
  { id: 'm2', userId: 'roommate-1', name: 'Roommate One', email: 'r1@example.test', role: 'ROOMMATE', status: 'ACTIVE' },
  { id: 'm3', userId: 'provider-1', name: 'Plumber Sam', email: 'prov@example.test', role: 'PROVIDER', status: 'ACTIVE' },
  { id: 'm4', userId: 'suspended-1', name: 'Suspended User', email: 'susp@example.test', role: 'ROOMMATE', status: 'SUSPENDED' },
  { id: 'm5', name: 'Invited User', email: 'inv@example.test', role: 'ROOMMATE', status: 'INVITED' },
];

const makeWorkspace = (
  role: Workspace['role'] = 'WORKSPACE_OWNER',
  permissions: string[] = ['expenses:view', 'tasks:create', 'tasks:update_status'],
  type: Workspace['type'] = 'LIVING',
): Workspace => ({
  id: 'living-1',
  name: 'Maple House',
  type,
  role,
  permissions,
});

describe('Living Recurring Chores frontend integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    contextMock.value = {
      activeWorkspace: makeWorkspace(),
      currentUser: { id: 'owner-1', name: 'Owner One' },
      members: makeMembers(),
      tasks: [{ id: 'task-1', title: 'One-time task', description: '', priority: 'MEDIUM', status: 'TODO', dueDate: '2026-12-05' }],
      addTask: vi.fn(),
      updateTask: vi.fn(),
      updateTaskStatus: vi.fn(),
      deleteTask: vi.fn(),
      refreshTasks: vi.fn(),
      workspaceResourceStates: {
        tasks: { workspaceId: 'living-1', workspaceType: 'LIVING', status: 'success' },
      },
    };
  });

  describe('permission and eligibility rules', () => {
    it('enforces OWNER vs ROOMMATE vs PROVIDER access and actions', () => {
      const ownerWs = makeWorkspace('WORKSPACE_OWNER', ['expenses:view', 'tasks:create', 'tasks:update_status']);
      const roommateWs = makeWorkspace('ROOMMATE', ['expenses:view', 'tasks:update_status']);
      const providerWs = makeWorkspace('PROVIDER', ['expenses:view', 'tasks:update_status', 'tasks:create']);
      const buildingWs = makeWorkspace('WORKSPACE_OWNER', ['expenses:view', 'tasks:create'], 'BUILDING');

      expect(canViewRecurringChores(ownerWs)).toBe(true);
      expect(canViewRecurringChores(roommateWs)).toBe(true);
      expect(canViewRecurringChores(providerWs)).toBe(false);
      expect(canViewRecurringChores(buildingWs)).toBe(false);
      expect(canViewRecurringChores(makeWorkspace('ROOMMATE', []))).toBe(false);

      expect(canManageRecurringChores(ownerWs.role, ownerWs.permissions)).toBe(true);
      expect(canManageRecurringChores(roommateWs.role, ['tasks:create'])).toBe(false);
      expect(canManageRecurringChores(providerWs.role, providerWs.permissions)).toBe(false);
      expect(canManageRecurringChores('WORKSPACE_OWNER', ['expenses:view'])).toBe(false);

      const otherOpen = { status: 'TODO' as const, assignedUserId: 'roommate-2' };
      const ownOpen = { status: 'IN_PROGRESS' as const, assignedUserId: 'roommate-1' };
      const completed = { status: 'COMPLETED' as const, assignedUserId: 'roommate-1' };

      expect(canCompleteChoreOccurrence(ownerWs, otherOpen, 'owner-1')).toBe(true);
      expect(canCompleteChoreOccurrence(roommateWs, ownOpen, 'roommate-1')).toBe(true);
      expect(canCompleteChoreOccurrence(roommateWs, otherOpen, 'roommate-1')).toBe(false);
      expect(canCompleteChoreOccurrence(roommateWs, completed, 'roommate-1')).toBe(false);

      expect(canCancelChoreOccurrence(ownerWs, otherOpen)).toBe(true);
      expect(canCancelChoreOccurrence(roommateWs, ownOpen)).toBe(false);
      expect(canCancelChoreOccurrence(ownerWs, completed)).toBe(false);
    });

    it('includes active OWNER and ROOMMATE in rotation eligibility and excludes PROVIDER and inactive members', () => {
      const eligible = getEligibleChoreMembers(makeMembers());
      expect(eligible.map((m) => m.userId)).toEqual(['owner-1', 'roommate-1']);
    });
  });

  describe('occurrence overdue and classification logic', () => {
    it('classifies overdue, today, upcoming, and history occurrences cleanly', () => {
      const now = new Date('2026-12-05T14:00:00.000Z');
      const today = '2026-12-05';
      const items: ChoreOccurrence[] = [
        {
          id: 'occ-overdue',
          templateId: 't1',
          title: 'Trash',
          sequence: 1,
          scheduledDate: '2026-12-04',
          dueDate: '2026-12-04',
          dueAt: '2026-12-04T23:59:59.999Z',
          status: 'TODO',
          events: [],
        },
        {
          id: 'occ-today',
          templateId: 't1',
          title: 'Kitchen',
          sequence: 2,
          scheduledDate: '2026-12-05',
          dueDate: '2026-12-05',
          dueAt: '2026-12-05T23:59:59.999Z',
          status: 'TODO',
          events: [],
        },
        {
          id: 'occ-upcoming',
          templateId: 't1',
          title: 'Bathroom',
          sequence: 3,
          scheduledDate: '2026-12-08',
          dueDate: '2026-12-08',
          dueAt: '2026-12-08T23:59:59.999Z',
          status: 'TODO',
          events: [],
        },
        {
          id: 'occ-completed',
          templateId: 't1',
          title: 'Mop',
          sequence: 4,
          scheduledDate: '2026-12-01',
          dueDate: '2026-12-01',
          status: 'COMPLETED',
          events: [],
        },
        {
          id: 'occ-cancelled',
          templateId: 't1',
          title: 'Hallway',
          sequence: 5,
          scheduledDate: '2026-12-02',
          dueDate: '2026-12-02',
          status: 'CANCELLED',
          events: [],
        },
      ];

      expect(isChoreOccurrenceOverdue(items[0], now, today)).toBe(true);
      expect(isChoreOccurrenceOverdue(items[1], now, today)).toBe(false);
      expect(isChoreOccurrenceOverdue(items[3], now, today)).toBe(false);

      const grouped = classifyChoreOccurrences(items, today, now);
      expect(grouped.overdue.map((i) => i.id)).toEqual(['occ-overdue']);
      expect(grouped.today.map((i) => i.id)).toEqual(['occ-today']);
      expect(grouped.upcoming.map((i) => i.id)).toEqual(['occ-upcoming']);
      expect(grouped.history.map((i) => i.id)).toEqual(['occ-completed', 'occ-cancelled']);
    });
  });

  describe('form validation and DTO payload builders', () => {
    const baseForm = {
      title: 'Clean Kitchen',
      description: '  Wipe counters  ',
      frequency: 'WEEKLY' as const,
      customIntervalDays: '',
      startDate: '2026-12-10',
      endDate: '',
      dueOffsetDays: '1',
    };

    it('validates inputs and omits non-whitelisted or empty optional create fields', () => {
      expect(validateChoreFormInput({ ...baseForm, title: 'A' })).toContain('at least 2 characters');
      expect(validateChoreFormInput({ ...baseForm, endDate: '2026-12-01' })).toContain('earlier than start date');
      expect(validateChoreFormInput({ ...baseForm, frequency: 'CUSTOM', customIntervalDays: '0' })).toContain('between 1 and 365');
      expect(validateChoreFormInput(baseForm, { requireRotationMembers: true, rotationMemberUserIds: [] })).toContain('at least one eligible rotation member');
      expect(validateChoreFormInput(baseForm)).toBeNull();

      const createPayload = buildCreateChoreTemplatePayload(baseForm, ['owner-1', 'roommate-1']);
      expect(createPayload).toEqual({
        title: 'Clean Kitchen',
        description: 'Wipe counters',
        frequency: 'WEEKLY',
        startDate: '2026-12-10',
        dueOffsetDays: 1,
        rotationMemberUserIds: ['owner-1', 'roommate-1'],
      });
      expect('endDate' in createPayload).toBe(false);
      expect('customIntervalDays' in createPayload).toBe(false);

      const proposalPayload = buildCreateChoreProposalPayload(
        { ...baseForm, frequency: 'CUSTOM', customIntervalDays: '10', endDate: '2027-01-10', description: '' },
        ['roommate-1'],
      );
      expect(proposalPayload).toEqual({
        title: 'Clean Kitchen',
        frequency: 'CUSTOM',
        customIntervalDays: 10,
        startDate: '2026-12-10',
        endDate: '2027-01-10',
        dueOffsetDays: 1,
        rotationMemberUserIds: ['roommate-1'],
      });

      const updatePayload = buildUpdateChoreTemplatePayload({ ...baseForm, description: '', endDate: '' });
      expect(updatePayload).toEqual({
        title: 'Clean Kitchen',
        description: null,
        frequency: 'WEEKLY',
        startDate: '2026-12-10',
        endDate: null,
        dueOffsetDays: 1,
      });
      expect('rotationMemberUserIds' in updatePayload).toBe(false);
    });

    it('detects ordered rotation roster changes', () => {
      const template = {
        rotationMembers: [
          { memberId: 'owner-1', displayName: 'Owner', position: 1, active: true, enabled: true },
          { memberId: 'roommate-1', displayName: 'Roommate', position: 2, active: true, enabled: true },
        ],
      };
      expect(haveRotationMembersChanged(template, ['owner-1', 'roommate-1'])).toBe(false);
      expect(haveRotationMembersChanged(template, ['roommate-1', 'owner-1'])).toBe(true);
      expect(haveRotationMembersChanged(template, ['owner-1'])).toBe(true);
    });
  });

  describe('livingService chore endpoints', () => {
    it('calls occurrence, template, rotation, and proposal endpoints with expected payloads', async () => {
      vi.mocked(apiClient.get).mockResolvedValueOnce({
        occurrences: [{
          id: 'occ-1',
          templateId: 'tpl-1',
          sequence: 1,
          scheduledDate: '2026-12-01T00:00:00.000Z',
          dueDate: '2026-12-02T00:00:00.000Z',
          dueAt: '2026-12-02T22:59:59.999Z',
          status: 'TODO',
          assignedUserId: 'roommate-1',
          assignedUser: { id: 'roommate-1', fullName: 'Roommate One' },
          template: { id: 'tpl-1', title: 'Trash', frequency: 'WEEKLY' },
          events: [],
        }],
        pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
      });

      const occPage = await livingService.getChoreOccurrences('living-1', { status: 'TODO', page: 1, limit: 50 });
      expect(apiClient.get).toHaveBeenCalledWith('/households/living-1/chore-occurrences', {
        params: { status: 'TODO', page: 1, limit: 50 },
      });
      expect(occPage.occurrences[0]).toMatchObject({
        id: 'occ-1',
        title: 'Trash',
        assignedUserName: 'Roommate One',
        scheduledDate: '2026-12-01',
        dueDate: '2026-12-02',
      });

      vi.mocked(apiClient.patch).mockResolvedValueOnce({
        occurrence: { id: 'occ-1', templateId: 'tpl-1', sequence: 1, scheduledDate: '2026-12-01', status: 'COMPLETED', events: [] },
      });
      await livingService.completeChoreOccurrence('living-1', 'occ-1');
      expect(apiClient.patch).toHaveBeenCalledWith('/households/living-1/chore-occurrences/occ-1/complete', {});

      vi.mocked(apiClient.patch).mockResolvedValueOnce({
        occurrence: { id: 'occ-1', templateId: 'tpl-1', sequence: 1, scheduledDate: '2026-12-01', status: 'CANCELLED', cancellationReason: 'Holiday', events: [] },
      });
      await livingService.cancelChoreOccurrence('living-1', 'occ-1', 'Holiday');
      expect(apiClient.patch).toHaveBeenCalledWith('/households/living-1/chore-occurrences/occ-1/cancel', { reason: 'Holiday' });

      vi.mocked(apiClient.put).mockResolvedValueOnce({
        members: [{ memberId: 'roommate-1', displayName: 'Roommate One', role: 'ROOMMATE', position: 1, active: true, enabled: true }],
      });
      const updatedRoster = await livingService.replaceChoreRotationMembers('living-1', 'tpl-1', ['roommate-1']);
      expect(apiClient.put).toHaveBeenCalledWith('/households/living-1/chore-templates/tpl-1/rotation-members', {
        memberIds: ['roommate-1'],
      });
      expect(updatedRoster[0].memberId).toBe('roommate-1');

      vi.mocked(apiClient.patch).mockResolvedValueOnce({
        proposal: {
          id: 'prop-1',
          title: 'Trash',
          frequency: 'WEEKLY',
          startDate: '2026-12-10',
          dueOffsetDays: 0,
          rotationMemberUserIds: ['owner-1'],
          proposedRotationMembers: [{ userId: 'owner-1', displayName: 'Owner One', role: 'OWNER', active: true }],
          status: 'APPROVED',
          approvedTemplate: { id: 'tpl-2', title: 'Trash', state: 'ACTIVE' },
          createdAt: '2026-12-01T10:00:00.000Z',
          updatedAt: '2026-12-01T11:00:00.000Z',
        },
        template: {
          id: 'tpl-2',
          title: 'Trash',
          frequency: 'WEEKLY',
          startDate: '2026-12-10',
          dueOffsetDays: 0,
          state: 'ACTIVE',
          rotationMembers: [{ userId: 'owner-1', position: 1, user: { id: 'owner-1', fullName: 'Owner One' } }],
          _count: { occurrences: 0 },
        },
      });
      const approved = await livingService.approveChoreProposal('living-1', 'prop-1');
      expect(apiClient.patch).toHaveBeenCalledWith('/households/living-1/chore-proposals/prop-1/approve', {});
      expect(approved.proposal.status).toBe('APPROVED');
      expect(approved.template.id).toBe('tpl-2');
    });
  });

  describe('permission-aware UI rendering', () => {
    it('integrates Recurring Chores inside LivingTasksPage while preserving One-time Tasks', () => {
      const tasksTabHtml = renderToStaticMarkup(<LivingTasksPage />);
      expect(tasksTabHtml).toContain('Household Tasks');
      expect(tasksTabHtml).toContain('One-time Tasks');
      expect(tasksTabHtml).toContain('Recurring Chores');
      expect(tasksTabHtml).toContain('Assign New Chore');
      expect(tasksTabHtml).toContain('One-time task');

      const choresTabHtml = renderToStaticMarkup(<LivingTasksPage defaultTab="chores" />);
      expect(choresTabHtml).toContain('Household Tasks');
      expect(choresTabHtml).toContain('Add Chore');
      expect(choresTabHtml).toContain('Suggest a chore');
      expect(choresTabHtml).not.toContain('One-time task');

      contextMock.value = {
        ...contextMock.value,
        activeWorkspace: makeWorkspace('PROVIDER', ['expenses:view']),
        currentUser: { id: 'provider-1', name: 'Plumber Sam' },
      };
      const providerTasksHtml = renderToStaticMarkup(<LivingTasksPage />);
      expect(providerTasksHtml).toContain('One-time Tasks');
      expect(providerTasksHtml).not.toContain('Recurring Chores');
    });

    it('renders owner controls, hides template management for roommates, and blocks providers', () => {
      const ownerHtml = renderToStaticMarkup(<LivingChoresPage />);
      expect(ownerHtml).toContain('Household Chores');
      expect(ownerHtml).toContain('Add Chore');
      expect(ownerHtml).toContain('Suggest a chore');
      expect(ownerHtml).toContain('Recurring chore templates');
      expect(ownerHtml).toContain('Chore proposals');
      expect(ownerHtml).toContain('My Chores');
      expect(ownerHtml).toContain('Recurring chores overview');
      expect(ownerHtml).toContain('Active rotations');

      contextMock.value = {
        ...contextMock.value,
        activeWorkspace: makeWorkspace('ROOMMATE', ['expenses:view', 'tasks:update_status']),
        currentUser: { id: 'roommate-1', name: 'Roommate One' },
        members: makeMembers(),
      };
      const roommateHtml = renderToStaticMarkup(<LivingChoresPage />);
      expect(roommateHtml).toContain('Household Chores');
      expect(roommateHtml).toContain('Suggest a chore');
      expect(roommateHtml).toContain('Chore proposals');
      expect(roommateHtml).not.toContain('Add Chore');
      expect(roommateHtml).not.toContain('Recurring chore templates');

      contextMock.value = {
        ...contextMock.value,
        activeWorkspace: makeWorkspace('PROVIDER', ['expenses:view']),
        currentUser: { id: 'provider-1', name: 'Plumber Sam' },
        members: makeMembers(),
      };
      const providerHtml = renderToStaticMarkup(<LivingChoresPage />);
      expect(providerHtml).toContain('Chores are unavailable');
    });

    it('renders only active OWNER/ROOMMATE in ChoreMemberPicker with ordered reorder controls', () => {
      const html = renderToStaticMarkup(
        <ChoreMemberPicker
          members={makeMembers()}
          selectedIds={['roommate-1', 'owner-1']}
          onChange={() => {}}
          label="Rotation roster"
        />,
      );
      expect(html).toContain('Owner One');
      expect(html).toContain('Roommate One');
      expect(html).not.toContain('Plumber Sam');
      expect(html).not.toContain('Suspended User');
      expect(html).not.toContain('Invited User');
      expect(html).toContain('Move Roommate One up');
      expect(html).toContain('Move Roommate One down');
      expect(html).toContain('Remove Owner One');
    });
  });
});
