import type {
  ChoreOccurrence,
  ChoreTemplate,
  RecurringChoreFrequency,
  WorkspaceMember,
} from '../../types';
import type {
  ChoreProposalPayload,
  RecurringChorePayload,
} from '../../services/livingService';
import { hasWorkspacePermission } from '../../services/workspaceNavigation';

export interface ChoreFormValues {
  title: string;
  description: string;
  frequency: RecurringChoreFrequency;
  customIntervalDays: string;
  startDate: string;
  endDate: string;
  dueOffsetDays: string;
}

export interface ClassifiedChoreOccurrences {
  overdue: ChoreOccurrence[];
  today: ChoreOccurrence[];
  upcoming: ChoreOccurrence[];
  history: ChoreOccurrence[];
  other: ChoreOccurrence[];
}

export const CHORE_ROLE_UPPER = (role?: string | null): string =>
  role?.toUpperCase() ?? '';

export const isChoreOwner = (role?: string | null): boolean =>
  ['OWNER', 'WORKSPACE_OWNER'].includes(CHORE_ROLE_UPPER(role));

export const isChoreRoommate = (role?: string | null): boolean =>
  CHORE_ROLE_UPPER(role) === 'ROOMMATE';

export const canManageRecurringChores = (
  role: string | undefined | null,
  permissions: readonly string[] = [],
): boolean =>
  isChoreOwner(role) &&
  (permissions.includes('*') || permissions.includes('tasks:create'));

export const canViewRecurringChores = (
  workspace: {
    type?: string;
    role?: string;
    permissions?: string[];
  } | null | undefined,
): boolean => {
  if (!workspace || workspace.type !== 'LIVING') return false;
  const role = CHORE_ROLE_UPPER(workspace.role);
  if (['PROVIDER', 'WORKSPACE_MANAGER', 'MANAGER', 'RESIDENT'].includes(role)) {
    return false;
  }
  const permissions = workspace.permissions ?? [];
  return permissions.includes('*') || hasWorkspacePermission(workspace as never, 'expenses:view');
};

export const canCompleteChoreOccurrence = (
  workspace: {
    role?: string;
    permissions?: string[];
  } | null | undefined,
  occurrence: Pick<ChoreOccurrence, 'status' | 'assignedUserId'>,
  currentUserId: string,
): boolean => {
  if (occurrence.status !== 'TODO' && occurrence.status !== 'IN_PROGRESS') {
    return false;
  }
  const permissions = workspace?.permissions ?? [];
  const hasPermission =
    permissions.includes('*') || permissions.includes('tasks:update_status');
  if (!hasPermission) return false;
  if (isChoreOwner(workspace?.role)) return true;
  if (isChoreRoommate(workspace?.role)) {
    return Boolean(currentUserId && occurrence.assignedUserId === currentUserId);
  }
  return false;
};

export const canCancelChoreOccurrence = (
  workspace: {
    role?: string;
    permissions?: string[];
  } | null | undefined,
  occurrence: Pick<ChoreOccurrence, 'status'>,
): boolean => {
  if (occurrence.status !== 'TODO' && occurrence.status !== 'IN_PROGRESS') {
    return false;
  }
  const permissions = workspace?.permissions ?? [];
  const hasPermission =
    permissions.includes('*') || permissions.includes('tasks:update_status');
  return isChoreOwner(workspace?.role) && hasPermission;
};

export const getEligibleChoreMembers = (
  members: readonly WorkspaceMember[],
): WorkspaceMember[] =>
  members.filter(
    (member) =>
      member.status === 'ACTIVE' &&
      Boolean(member.userId) &&
      ['OWNER', 'WORKSPACE_OWNER', 'ROOMMATE'].includes(
        CHORE_ROLE_UPPER(member.role),
      ),
  );

export const isChoreOccurrenceOverdue = (
  occurrence: Pick<ChoreOccurrence, 'status' | 'dueDate' | 'dueAt'>,
  now: Date,
  today: string,
): boolean => {
  if (occurrence.status !== 'TODO' && occurrence.status !== 'IN_PROGRESS') {
    return false;
  }
  if (occurrence.dueAt) {
    const dueInstant = new Date(occurrence.dueAt).getTime();
    if (!Number.isNaN(dueInstant)) {
      return dueInstant < now.getTime();
    }
  }
  return Boolean(occurrence.dueDate && occurrence.dueDate < today);
};

export const classifyChoreOccurrences = (
  occurrences: readonly ChoreOccurrence[],
  today: string,
  now: Date = new Date(),
): ClassifiedChoreOccurrences => {
  const overdue: ChoreOccurrence[] = [];
  const todayList: ChoreOccurrence[] = [];
  const upcoming: ChoreOccurrence[] = [];
  const history: ChoreOccurrence[] = [];
  const other: ChoreOccurrence[] = [];

  for (const occurrence of occurrences) {
    if (occurrence.status === 'COMPLETED' || occurrence.status === 'CANCELLED') {
      history.push(occurrence);
      continue;
    }

    if (isChoreOccurrenceOverdue(occurrence, now, today)) {
      overdue.push(occurrence);
      continue;
    }

    if (occurrence.scheduledDate === today || occurrence.dueDate === today) {
      todayList.push(occurrence);
      continue;
    }

    if (
      occurrence.scheduledDate > today ||
      (occurrence.dueDate && occurrence.dueDate > today)
    ) {
      upcoming.push(occurrence);
      continue;
    }

    other.push(occurrence);
  }

  return { overdue, today: todayList, upcoming, history, other };
};

export const validateChoreFormInput = (
  form: ChoreFormValues,
  options: { requireRotationMembers?: boolean; rotationMemberUserIds?: readonly string[] } = {},
): string | null => {
  if (form.title.trim().length < 2) {
    return 'Chore title must contain at least 2 characters.';
  }
  if (!form.startDate) {
    return 'Select a start date.';
  }
  if (form.endDate && form.endDate < form.startDate) {
    return 'End date cannot be earlier than start date.';
  }
  if (form.frequency === 'CUSTOM') {
    const interval = Number(form.customIntervalDays);
    if (!Number.isInteger(interval) || interval < 1 || interval > 365) {
      return 'Custom recurrence interval must be a whole number between 1 and 365 days.';
    }
  }
  const offset = Number(form.dueOffsetDays === '' ? 0 : form.dueOffsetDays);
  if (!Number.isInteger(offset) || offset < 0 || offset > 365) {
    return 'Due offset must be a whole number between 0 and 365 days.';
  }
  if (
    options.requireRotationMembers &&
    (!options.rotationMemberUserIds || options.rotationMemberUserIds.length === 0)
  ) {
    return 'Select at least one eligible rotation member.';
  }
  return null;
};

export const buildCreateChoreTemplatePayload = (
  form: ChoreFormValues,
  rotationMemberUserIds: string[],
): RecurringChorePayload => ({
  title: form.title.trim(),
  ...(form.description.trim() ? { description: form.description.trim() } : {}),
  frequency: form.frequency,
  ...(form.frequency === 'CUSTOM'
    ? { customIntervalDays: Number(form.customIntervalDays) }
    : {}),
  startDate: form.startDate,
  ...(form.endDate ? { endDate: form.endDate } : {}),
  dueOffsetDays: Number(form.dueOffsetDays || 0),
  rotationMemberUserIds,
});

export const buildUpdateChoreTemplatePayload = (
  form: ChoreFormValues,
): Partial<Omit<RecurringChorePayload, 'rotationMemberUserIds'>> & {
  description: string | null;
  endDate: string | null;
} => ({
  title: form.title.trim(),
  description: form.description.trim() ? form.description.trim() : null,
  frequency: form.frequency,
  ...(form.frequency === 'CUSTOM'
    ? { customIntervalDays: Number(form.customIntervalDays) }
    : {}),
  startDate: form.startDate,
  endDate: form.endDate ? form.endDate : null,
  dueOffsetDays: Number(form.dueOffsetDays || 0),
});

export const buildCreateChoreProposalPayload = (
  form: ChoreFormValues,
  rotationMemberUserIds: string[],
): ChoreProposalPayload => ({
  title: form.title.trim(),
  ...(form.description.trim() ? { description: form.description.trim() } : {}),
  frequency: form.frequency,
  ...(form.frequency === 'CUSTOM'
    ? { customIntervalDays: Number(form.customIntervalDays) }
    : {}),
  startDate: form.startDate,
  ...(form.endDate ? { endDate: form.endDate } : {}),
  dueOffsetDays: Number(form.dueOffsetDays || 0),
  rotationMemberUserIds,
});

export const haveRotationMembersChanged = (
  template: Pick<ChoreTemplate, 'rotationMembers'>,
  nextIds: readonly string[],
): boolean => {
  const existingIds = template.rotationMembers
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((member) => member.memberId);
  if (existingIds.length !== nextIds.length) return true;
  return existingIds.some((id, index) => id !== nextIds[index]);
};
