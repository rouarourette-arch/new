
/**
 * Living Domain Service
 * Connects frontend household management to NestJS backend endpoints.
 */

import { apiClient } from './apiClient';
import {
  Expense,
  InternalSettlement,
  ChoreTask,
  ShoppingItem,
  BillReminder,
  DiscussionTopic,
  DiscussionComment,
  ChatConversation,
  ChatMessage,
  LivingRule,
  LivingMaintenanceRequest,
  RoommateOnboardingItem,
  GuestEntry,
  SharedFacility,
  FacilityReservation,
  ChoreOccurrence,
  ChoreProposal,
  ChoreProposalStatus,
  ChoreRotationMember,
  ChoreTemplate,
  ChoreTemplateState,
  RecurringChoreFrequency,
} from '../types';

type ApiRecord = Record<string, any>;

function requireArray<T>(value: unknown, resource: string): T[] {
  if (!Array.isArray(value)) throw new Error(`The ${resource} response is invalid.`);
  return value as T[];
}

export interface LivingReminder {
  id: string;
  title: string;
  message: string;
  reminderDate: string;
  isCompleted: boolean;
  category: string;
  createdAt: string;
  createdBy?: { fullName: string; id?: string; avatar?: string | null } | null;
  assignedMemberId?: string | null;
  assignedMember?: { id: string; fullName: string; avatar?: string | null } | null;
}

const mapLivingReminder = (reminder: ApiRecord): LivingReminder => ({
  id: reminder.id,
  title: reminder.title,
  message: reminder.message ?? '',
  reminderDate: reminder.reminderDate,
  isCompleted: reminder.isCompleted,
  category: reminder.category ?? 'GENERAL',
  createdAt: reminder.createdAt,
  createdBy: reminder.user ?? null,
  assignedMemberId: reminder.assignedMemberId ?? null,
  assignedMember: reminder.assignedMember ?? null,
});

export interface LivingShoppingList {
  id: string;
  name: string;
  listType?: 'MONTHLY' | 'RESTOCK';
  monthKey?: string | null;
  history?: ApiRecord[];
  items: ApiRecord[];
}

export interface CreateExpensePayload {
  title: string;
  amount: number;
  date?: string;
  category: string;
  payerUserId?: string;
  splitMethod: 'EQUAL' | 'PERCENTAGE' | 'EXACT';
  participants: {
    userId: string;
    percentage?: number;
    amount?: number;
  }[];
  description?: string;
  creationRequestId?: string;
}

export interface CreateTaskPayload {
  title: string;
  priority: string;
  description?: string;
  dueDate?: string;
  assignedUserIds?: string[];
}

export interface ChoreOccurrenceFilters {
  fromDate?: string;
  toDate?: string;
  status?: ChoreOccurrence['status'];
  assignedUserId?: string;
  templateId?: string;
  page?: number;
  limit?: number;
}

export interface RecurringChorePayload {
  title: string;
  description?: string;
  frequency: RecurringChoreFrequency;
  customIntervalDays?: number;
  startDate: string;
  endDate?: string;
  dueOffsetDays?: number;
  rotationMemberUserIds?: string[];
}

export interface UpdateRecurringChorePayload {
  title?: string;
  description?: string | null;
  frequency?: RecurringChoreFrequency;
  customIntervalDays?: number;
  startDate?: string;
  endDate?: string | null;
  dueOffsetDays?: number;
}

export interface ChoreProposalPayload extends Omit<RecurringChorePayload, 'rotationMemberUserIds'> {
  rotationMemberUserIds: string[];
}

export interface ChoreProposalPage {
  proposals: ChoreProposal[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface CreateBillPayload {
  name: string;
  provider?: string;
  category: BillReminder['category'];
  amount: number;
  billingPeriod?: string;
  issueDate?: string;
  dueDate: string;
  isRecurring?: boolean;
  frequency?: string;
  reminderDaysBefore?: number;
  assignedMemberId?: string | null;
}

const toDateString = (value?: string | Date | null): string => {
  if (!value) return '';

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toISOString().split('T')[0];
};

const mapExpense = (exp: ApiRecord): Expense => {
  const debts: ApiRecord[] = exp.debts ?? [];
  const payerShare = (exp.shares ?? []).find((s: ApiRecord) => s.isPaid === true);
  const paidById =
    exp.payerUserId ??
    exp.payer?.id ??
    payerShare?.userId ??
    exp.debts?.[0]?.creditorId ??
    '';
  const paidByName =
    exp.payer?.fullName ??
    exp.payer?.name ??
    payerShare?.user?.fullName ??
    payerShare?.user?.name ??
    exp.debts?.[0]?.creditor?.fullName ??
    exp.debts?.[0]?.creditor?.name ??
    null;

  return {
    id: exp.id,
    createdById: exp.createdById ?? null,
    createdByName: exp.createdBy?.fullName ?? exp.createdBy?.name ?? null,
    title: exp.title,
    category: exp.category,
    amount: Number(exp.amount),
    paidById,
    paidByName,
    date: toDateString(exp.expenseDate ?? exp.date),
    splitType: exp.splitMethod ?? exp.splitType,
    splitWith: (exp.shares ?? []).map((share: ApiRecord) => {
      const debt = debts.find((item) => item.debtorId === share.userId);
      const debtAmount = debt ? Number(debt.amount) : 0;
      const remainingAmount = share.remainingAmount != null
        ? Number(share.remainingAmount)
        : debt ? Number(debt.remainingAmount) : 0;
      const paidAmount = share.paidAmount != null
        ? Number(share.paidAmount)
        : debt
          ? Math.max(0, Math.round((debtAmount - remainingAmount) * 100) / 100)
          : Number(share.isPaid ? share.shareAmount : 0);
      const paymentStatus = share.paymentStatus ?? (debt
        ? remainingAmount <= 0
          ? 'PAID'
          : paidAmount > 0
            ? 'PARTIALLY_PAID'
            : 'UNPAID'
        : share.isPaid
          ? 'PAID'
          : 'UNPAID');

      return {
        memberId: share.userId,
        memberName: share.user?.fullName ?? share.user?.name ?? null,
        shareAmount: Number(share.shareAmount),
        settled: paymentStatus === 'PAID',
        debtId: debt?.id ?? null,
        paymentStatus,
        paidAmount,
        remainingAmount: debt ? remainingAmount : 0,
      };
    }),
    paymentStatus: exp.paymentStatus ?? (debts.length === 0
      ? 'PAID'
      : debts.every((debt) => Number(debt.remainingAmount) <= 0)
        ? 'PAID'
        : debts.some((debt) => Number(debt.remainingAmount) < Number(debt.amount))
          ? 'PARTIALLY_PAID'
          : 'UNPAID'),
    notes: exp.description ?? null,
  };
};

const mapTask = (task: ApiRecord): ChoreTask => {
  const rawAssignees: ApiRecord[] = Array.isArray(task.assignees) ? task.assignees : [];
  const seenAssigneeIds = new Set<string>();
  const assignees = rawAssignees.flatMap((assignee) => {
    const id = assignee.id ?? assignee.userId;
    if (typeof id !== 'string' || seenAssigneeIds.has(id)) return [];
    seenAssigneeIds.add(id);
    return [{
      id,
      fullName: assignee.fullName ?? assignee.name ?? null,
      name: assignee.name ?? assignee.fullName ?? null,
      email: assignee.email ?? null,
      avatar: assignee.avatar ?? assignee.avatarUrl ?? null,
      avatarUrl: assignee.avatarUrl ?? assignee.avatar ?? null,
    }];
  });
  const firstAssignee = assignees[0];

  return {
    id: task.id,
    title: task.title,
    description: task.description ?? null,
    area: task.area ?? null,
    frequency: task.frequency ?? null,
    assignedUserIds: assignees.map(({ id }) => id),
    assignees,
    assignedToId: firstAssignee?.id ?? null,
    assignedToName:
      firstAssignee?.fullName ?? firstAssignee?.name ?? null,
    assignedAvatar: firstAssignee?.avatarUrl ?? null,
    dueDate: toDateString(task.dueDate),
    lastCompletedDate: toDateString(task.lastCompletedAt),
    status: task.status,
    priority: task.priority ?? null,
    points: task.points ?? null,
  };
};

const toDateTimeString = (value?: string | Date | null): string | null => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const mapRotationMember = (member: ApiRecord, index: number): ChoreRotationMember => ({
  memberId: member.memberId ?? member.userId,
  displayName: member.displayName ?? member.user?.fullName ?? 'Household member',
  role: member.role?.name ?? member.role ?? null,
  position: Number(member.position ?? index + 1),
  active: member.active ?? member.status === 'ACTIVE',
  enabled: member.enabled ?? member.user?.isActive ?? true,
});

const mapChoreTemplate = (template: ApiRecord): ChoreTemplate => ({
  id: template.id,
  title: template.title,
  description: template.description ?? null,
  frequency: template.frequency as RecurringChoreFrequency,
  customIntervalDays: template.customIntervalDays ?? null,
  startDate: toDateString(template.startDate),
  endDate: template.endDate ? toDateString(template.endDate) : null,
  dueOffsetDays: Number(template.dueOffsetDays ?? 0),
  state: template.state as ChoreTemplateState,
  nextSequence: Number(template.nextSequence ?? 1),
  nextRotationUserId: template.nextRotationUserId ?? null,
  rotationVersion: Number(template.rotationVersion ?? 1),
  creator: template.creator ? { id: template.creator.id, fullName: template.creator.fullName } : null,
  rotationMembers: requireArray<ApiRecord>(template.rotationMembers ?? [], 'chore template rotation members').map(mapRotationMember),
  occurrenceCount: Number(template._count?.occurrences ?? template.occurrenceCount ?? 0),
});

const mapChoreOccurrence = (occurrence: ApiRecord): ChoreOccurrence => ({
  id: occurrence.id,
  templateId: occurrence.templateId,
  title: occurrence.template?.title ?? occurrence.title ?? 'Recurring chore',
  description: occurrence.template?.description ?? occurrence.description ?? null,
  frequency: occurrence.template?.frequency ?? null,
  sequence: Number(occurrence.sequence ?? 0),
  scheduledDate: toDateString(occurrence.scheduledDate),
  dueDate: occurrence.dueDate ? toDateString(occurrence.dueDate) : null,
  dueAt: toDateTimeString(occurrence.dueAt),
  status: occurrence.status,
  assignedUserId: occurrence.assignedUserId ?? null,
  assignedUserName: occurrence.assignedUser?.fullName ?? occurrence.assignedUserNameSnapshot ?? null,
  completedAt: toDateTimeString(occurrence.completedAt),
  completedByName: occurrence.completedBy?.fullName ?? occurrence.completedByNameSnapshot ?? null,
  cancelledAt: toDateTimeString(occurrence.cancelledAt),
  cancelledByName: occurrence.cancelledBy?.fullName ?? occurrence.cancelledByNameSnapshot ?? null,
  cancellationReason: occurrence.cancellationReason ?? null,
  events: requireArray<ApiRecord>(occurrence.events ?? [], 'chore occurrence events').map((event) => ({
    id: event.id,
    eventType: event.eventType,
    previousStatus: event.previousStatus ?? null,
    newStatus: event.newStatus ?? null,
    actorNameSnapshot: event.actor?.fullName ?? event.actorNameSnapshot ?? null,
    note: event.note ?? null,
    createdAt: toDateTimeString(event.createdAt) ?? '',
  })),
});

const mapChoreProposal = (proposal: ApiRecord): ChoreProposal => ({
  id: proposal.id,
  title: proposal.title,
  description: proposal.description ?? null,
  frequency: proposal.frequency as RecurringChoreFrequency,
  customIntervalDays: proposal.customIntervalDays ?? null,
  startDate: toDateString(proposal.startDate),
  endDate: proposal.endDate ? toDateString(proposal.endDate) : null,
  dueOffsetDays: Number(proposal.dueOffsetDays ?? 0),
  rotationMemberUserIds: requireArray<string>(proposal.rotationMemberUserIds ?? [], 'proposal rotation member IDs'),
  proposedRotationMembers: requireArray<ApiRecord>(proposal.proposedRotationMembers ?? [], 'proposal rotation members').map((member) => ({
    userId: member.userId,
    displayName: member.displayName ?? 'Unavailable member',
    role: member.role ?? null,
    active: member.active === true,
  })),
  status: proposal.status as ChoreProposalStatus,
  proposerNameSnapshot: proposal.proposerNameSnapshot ?? null,
  proposer: proposal.proposer ?? null,
  reviewerNameSnapshot: proposal.reviewerNameSnapshot ?? null,
  reviewer: proposal.reviewer ?? null,
  reviewedAt: toDateTimeString(proposal.reviewedAt),
  rejectionReason: proposal.rejectionReason ?? null,
  approvedTemplate: proposal.approvedTemplate ?? null,
  createdAt: toDateTimeString(proposal.createdAt) ?? '',
  updatedAt: toDateTimeString(proposal.updatedAt) ?? '',
});

const mapBill = (bill: ApiRecord): BillReminder => ({
  id: bill.id,
  title: bill.name,
  provider: bill.provider ?? null,
  category: bill.category,
  amount: Number(bill.amount),
  billingPeriod: bill.billingPeriod ?? null,
  issueDate: toDateString(bill.issueDate),
  dueDate: toDateString(bill.dueDate),
  frequency: bill.frequency ?? (bill.isRecurring ? 'Monthly' : 'One-Time'),
  status: bill.status,
  autoRemindDays: bill.reminderDaysBefore ?? null,
  assignedMemberId: bill.assignedMemberId ?? null,
  assignedMember: bill.assignedMember ?? null,
  payments: Array.isArray(bill.payments) ? bill.payments.map((payment: ApiRecord) => ({
    id: payment.id,
    amount: Number(payment.amount),
    paidAt: toDateTimeString(payment.paidAt) ?? '',
    createdAt: toDateTimeString(payment.createdAt) ?? '',
    payerId: payment.payerId ?? null,
    payerNameSnapshot: payment.payerNameSnapshot,
    billNameSnapshot: payment.billNameSnapshot,
    payer: payment.payer ?? null,
  })) : [],
});

const mapRule = (rule: ApiRecord): LivingRule => ({
  id: rule.id,
  title: rule.title,
  description: rule.description,
  category: rule.category,
  updatedDate: toDateString(rule.updatedAt),
  agreedByCount: rule.agreedByCount ?? null,
  totalMembers: rule.totalMembers ?? null,
  isActive: rule.isActive,
  hasUserAgreed: rule.hasUserAgreed ?? null,
  author: rule.author ?? null,
});

const mapOnboardingItem = (item: ApiRecord): RoommateOnboardingItem => ({
  id: item.id,
  roommateName: item.roommateName,
  email: item.email,
  roomOrUnit: item.roomOrUnit,
  moveInDate: toDateString(item.moveInDate),
  assignedKeys: item.assignedKeys ?? null,
  welcomeGuideAcknowledged: item.welcomeGuideAcknowledged ?? null,
  checklistStatus: item.checklistStatus,
  notes: item.notes ?? null,
  completedAt: item.completedAt ?? null,
  completedBy: item.completedBy ?? null,
  assignedTo: item.assignedTo ?? null,
});

const mapMaintenanceRequest = (request: ApiRecord): LivingMaintenanceRequest => ({
  id: request.id,
  title: request.title,
  category: request.category,
  urgency: request.urgency,
  requestedByName:
    request.requestedBy?.fullName ??
    request.requestedBy?.name ??
    null,
  room: request.room ?? null,
  status: request.status,
  dateSubmitted: toDateString(request.createdAt),
  description: request.description,
  resolvedAt: request.resolvedAt ?? null,
  providerAssignmentId: request.providerAssignmentId ?? null,
});

const mapGuest = (guest: ApiRecord): GuestEntry => ({
  id: guest.id,
  guestName: guest.guestName,
  arrivalDate: toDateString(guest.arrivalDate),
  departureDate: toDateString(guest.departureDate),
  notes: guest.notes ?? null,
  status: guest.status,
  host: guest.host ?? null,
});

const mapFacility = (facility: ApiRecord): SharedFacility => ({
  id: facility.id,
  name: facility.name,
  location: facility.location ?? null,
  hours: facility.hours ?? null,
  equipment: facility.equipment ?? null,
  guidelines: facility.guidelines ?? null,
  status: facility.status ?? null,
  description: facility.description ?? null,
  inspections: facility.inspections,
  issues: facility.issues,
  reservations: facility.reservations,
});

const mapReservation = (reservation: ApiRecord): FacilityReservation => ({
  id: reservation.id,
  facilityId: reservation.facilityId,
  title: reservation.title,
  startTime: reservation.startTime,
  endTime: reservation.endTime,
  status: reservation.status,
  notes: reservation.notes ?? null,
  reserver: reservation.reserver ?? null,
  facility: reservation.facility ?? null,
});

export const livingService = {
  // ----------------- Expenses -----------------

  async getExpenses(
    workspaceId: string,
    params?: { fromDate?: string; toDate?: string }
  ): Promise<Expense[]> {
    const res = await apiClient.get<{ expenses: ApiRecord[] }>(
      `/households/${workspaceId}/expenses`,
      { params }
    );

    return requireArray<ApiRecord>(res.expenses, 'household expenses').map(mapExpense);
  },

  async createExpense(
    workspaceId: string,
    payload: CreateExpensePayload
  ): Promise<Expense> {
    const res = await apiClient.post<{ expense: ApiRecord }>(
      `/households/${workspaceId}/expenses`,
      {
        title: payload.title,
        amount: payload.amount,
        category: payload.category,
        splitMethod: payload.splitMethod,
        participants: payload.participants,
        payerUserId: payload.payerUserId,
        expenseDate: payload.date,
        description: payload.description,
        creationRequestId: payload.creationRequestId,
      }
    );

    return mapExpense(res.expense);
  },

  async deleteExpense(
    workspaceId: string,
    expenseId: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/expenses/${expenseId}`
    );
  },

  async getExpenseById(
    workspaceId: string,
    expenseId: string
  ): Promise<ApiRecord> {
    const res = await apiClient.get<{ expense: ApiRecord }>(
      `/households/${workspaceId}/expenses/${expenseId}`
    );

    return res.expense;
  },

  async updateExpense(
    workspaceId: string,
    expenseId: string,
    payload: ApiRecord
  ): Promise<Expense> {
    const res = await apiClient.patch<{ expense: ApiRecord }>(
      `/households/${workspaceId}/expenses/${expenseId}`,
      payload
    );

    return mapExpense(res.expense);
  },

  // ----------------- Debts & Settlements -----------------

  async getDebts(workspaceId: string): Promise<ApiRecord[]> {
    const res = await apiClient.get<{ debts: ApiRecord[] }>(
      `/households/${workspaceId}/debts`
    );

    return requireArray<ApiRecord>(res.debts, 'household debts');
  },

  async createManualDebt(workspaceId: string, payload: {
    debtorId: string;
    creditorId: string;
    amount: number;
    description: string;
    dueDate?: string;
  }): Promise<ApiRecord> {
    const res = await apiClient.post<{ debt: ApiRecord }>(
      `/households/${workspaceId}/debts`,
      payload,
    );
    return res.debt;
  },

  async getDebtsSummary(workspaceId: string): Promise<ApiRecord | null> {
    const res = await apiClient.get<{ summary: ApiRecord }>(
      `/households/${workspaceId}/debts/summary`
    );

    return res.summary ?? null;
  },

  async getHousehold(workspaceId: string): Promise<ApiRecord | null> {
    const res = await apiClient.get<{ household: ApiRecord }>(
      `/households/${workspaceId}`
    );
    return res.household ?? null;
  },

  async getSettlements(
    workspaceId: string
  ): Promise<InternalSettlement[]> {
    const res = await apiClient.get<{ settlements: ApiRecord[] }>(
      `/households/${workspaceId}/debts/settlements`
    );

    return requireArray<ApiRecord>(res.settlements, 'household settlements').map((settlement) => ({
      id: settlement.id,
      debtId: settlement.debtId,
      fromMemberId: settlement.debt?.debtorId ?? '',
      fromMemberName:
        settlement.debt?.debtor?.fullName ??
        settlement.debt?.debtor?.name ??
        null,
      toMemberId: settlement.debt?.creditorId ?? '',
      toMemberName:
        settlement.debt?.creditor?.fullName ??
        settlement.debt?.creditor?.name ??
        null,
      amount: Number(settlement.amount),
      status: settlement.status ?? 'CONFIRMED',
      submittedById: settlement.user?.id ?? settlement.userId,
      submittedByName: settlement.user?.fullName ?? null,
      submittedAt: settlement.submittedAt ?? settlement.settlementDate,
      decidedAt: settlement.decidedAt ?? null,
      decisionByName: settlement.decisionBy?.fullName ?? null,
      rejectionReason: settlement.rejectionReason ?? null,
      note: settlement.note ?? null,
        method: settlement.method ?? null,
      debtSource: settlement.debt?.source,
      debtDescription: settlement.debt?.description ?? null,
      expenseTitle: settlement.debt?.expense?.title ?? null,
      date: toDateString(settlement.submittedAt ?? settlement.createdAt ?? settlement.settlementDate),
      settlementDate: toDateString(settlement.settlementDate),
    }));
  },

  async recordSettlement(
    workspaceId: string,
    debtId: string,
    payload: {
      amount: number;
      method: string;
      note?: string;
      settlementDate?: string;
    }
  ): Promise<ApiRecord> {
    return apiClient.post(
      `/households/${workspaceId}/debts/${debtId}/settlements`,
      {
        amount: payload.amount,
        method: payload.method,
        note: payload.note,
        settlementDate: payload.settlementDate,
      }
    );
  },

  async confirmDebtPayment(workspaceId: string, debtId: string, settlementId: string): Promise<ApiRecord> {
    return apiClient.post(`/households/${workspaceId}/debts/${debtId}/settlements/${settlementId}/confirm`, {});
  },

  async rejectDebtPayment(workspaceId: string, debtId: string, settlementId: string, reason?: string): Promise<ApiRecord> {
    return apiClient.post(`/households/${workspaceId}/debts/${debtId}/settlements/${settlementId}/reject`, { reason });
  },

  // ----------------- Tasks -----------------

  async getTasks(
    workspaceId: string,
    filters: { status?: ChoreTask['status']; priority?: string; assignedUserId?: string } = {},
  ): Promise<ChoreTask[]> {
    const options = Object.keys(filters).length ? { params: filters } : undefined;
    const res = await apiClient.get<{ tasks: ApiRecord[] }>(
      `/households/${workspaceId}/tasks`,
      options
    );

    return requireArray<ApiRecord>(res.tasks, 'household tasks').map(mapTask);
  },

  async createTask(
    workspaceId: string,
    payload: CreateTaskPayload
  ): Promise<ChoreTask> {
    const body: ApiRecord = {
      title: payload.title,
      priority: payload.priority,
    };

    if (payload.description !== undefined) {
      body.description = payload.description;
    }

    if (payload.dueDate !== undefined) {
      body.dueDate = payload.dueDate;
    }

    if (payload.assignedUserIds !== undefined) {
      body.assignedUserIds = payload.assignedUserIds;
    }

    const res = await apiClient.post<{ task: ApiRecord }>(
      `/households/${workspaceId}/tasks`,
      body
    );

    return mapTask(res.task);
  },

  async updateTaskStatus(
    workspaceId: string,
    taskId: string,
    status: string
  ): Promise<ChoreTask> {
    const res = await apiClient.patch<{ task: ApiRecord }>(
      `/households/${workspaceId}/tasks/${taskId}/status`,
      { status }
    );
    return mapTask(res.task);
  },

  async updateTask(
    workspaceId: string,
    taskId: string,
    payload: ApiRecord
  ): Promise<ChoreTask> {
    const res = await apiClient.patch<{ task: ApiRecord }>(
      `/households/${workspaceId}/tasks/${taskId}`,
      payload
    );

    return mapTask(res.task);
  },

  async deleteTask(
    workspaceId: string,
    taskId: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/tasks/${taskId}`
    );
  },

  // ----------------- Recurring Chores -----------------

  async getChoreOccurrences(
    workspaceId: string,
    filters: ChoreOccurrenceFilters = {},
  ): Promise<{ occurrences: ChoreOccurrence[]; pagination: ChoreProposalPage['pagination'] }> {
    const res = await apiClient.get<{ occurrences: ApiRecord[]; pagination: ChoreProposalPage['pagination'] }>(
      `/households/${workspaceId}/chore-occurrences`,
      { params: { ...filters } },
    );
    return {
      occurrences: requireArray<ApiRecord>(res.occurrences, 'chore occurrences').map(mapChoreOccurrence),
      pagination: res.pagination,
    };
  },

  async completeChoreOccurrence(workspaceId: string, occurrenceId: string): Promise<ChoreOccurrence> {
    const res = await apiClient.patch<{ occurrence: ApiRecord }>(
      `/households/${workspaceId}/chore-occurrences/${occurrenceId}/complete`,
      {},
    );
    return mapChoreOccurrence(res.occurrence);
  },

  async cancelChoreOccurrence(
    workspaceId: string,
    occurrenceId: string,
    reason?: string,
  ): Promise<ChoreOccurrence> {
    const res = await apiClient.patch<{ occurrence: ApiRecord }>(
      `/households/${workspaceId}/chore-occurrences/${occurrenceId}/cancel`,
      reason ? { reason } : {},
    );
    return mapChoreOccurrence(res.occurrence);
  },

  async getChoreTemplates(workspaceId: string): Promise<ChoreTemplate[]> {
    const res = await apiClient.get<{ templates: ApiRecord[] }>(
      `/households/${workspaceId}/chore-templates`,
    );
    return requireArray<ApiRecord>(res.templates, 'chore templates').map(mapChoreTemplate);
  },

  async createChoreTemplate(workspaceId: string, payload: RecurringChorePayload): Promise<ChoreTemplate> {
    const res = await apiClient.post<{ template: ApiRecord }>(
      `/households/${workspaceId}/chore-templates`,
      payload,
    );
    return mapChoreTemplate(res.template);
  },

  async updateChoreTemplate(
    workspaceId: string,
    templateId: string,
    payload: UpdateRecurringChorePayload,
  ): Promise<ChoreTemplate> {
    const res = await apiClient.patch<{ template: ApiRecord }>(
      `/households/${workspaceId}/chore-templates/${templateId}`,
      payload,
    );
    return mapChoreTemplate(res.template);
  },

  async pauseChoreTemplate(workspaceId: string, templateId: string): Promise<ChoreTemplate> {
    const res = await apiClient.patch<{ template: ApiRecord }>(
      `/households/${workspaceId}/chore-templates/${templateId}/pause`,
      {},
    );
    return mapChoreTemplate(res.template);
  },

  async resumeChoreTemplate(workspaceId: string, templateId: string): Promise<ChoreTemplate> {
    const res = await apiClient.patch<{ template: ApiRecord }>(
      `/households/${workspaceId}/chore-templates/${templateId}/resume`,
      {},
    );
    return mapChoreTemplate(res.template);
  },

  async archiveChoreTemplate(workspaceId: string, templateId: string): Promise<ChoreTemplate> {
    const res = await apiClient.patch<{ template: ApiRecord }>(
      `/households/${workspaceId}/chore-templates/${templateId}/archive`,
      {},
    );
    return mapChoreTemplate(res.template);
  },

  async getChoreRotationMembers(workspaceId: string, templateId: string): Promise<ChoreRotationMember[]> {
    const res = await apiClient.get<{ members: ApiRecord[] }>(
      `/households/${workspaceId}/chore-templates/${templateId}/rotation-members`,
    );
    return requireArray<ApiRecord>(res.members, 'chore rotation members').map(mapRotationMember);
  },

  async replaceChoreRotationMembers(
    workspaceId: string,
    templateId: string,
    memberIds: string[],
  ): Promise<ChoreRotationMember[]> {
    const res = await apiClient.put<{ members: ApiRecord[] }>(
      `/households/${workspaceId}/chore-templates/${templateId}/rotation-members`,
      { memberIds },
    );
    return requireArray<ApiRecord>(res.members, 'chore rotation members').map(mapRotationMember);
  },

  async getChoreProposals(
    workspaceId: string,
    filters: { status?: ChoreProposalStatus; page?: number; limit?: number } = {},
  ): Promise<ChoreProposalPage> {
    const res = await apiClient.get<{ proposals: ApiRecord[]; pagination: ChoreProposalPage['pagination'] }>(
      `/households/${workspaceId}/chore-proposals`,
      { params: filters },
    );
    return {
      proposals: requireArray<ApiRecord>(res.proposals, 'chore proposals').map(mapChoreProposal),
      pagination: res.pagination,
    };
  },

  async createChoreProposal(workspaceId: string, payload: ChoreProposalPayload): Promise<ChoreProposal> {
    const res = await apiClient.post<{ proposal: ApiRecord }>(
      `/households/${workspaceId}/chore-proposals`,
      payload,
    );
    return mapChoreProposal(res.proposal);
  },

  async approveChoreProposal(workspaceId: string, proposalId: string): Promise<{ proposal: ChoreProposal; template: ChoreTemplate }> {
    const res = await apiClient.patch<{ proposal: ApiRecord; template: ApiRecord }>(
      `/households/${workspaceId}/chore-proposals/${proposalId}/approve`,
      {},
    );
    return { proposal: mapChoreProposal(res.proposal), template: mapChoreTemplate(res.template) };
  },

  async rejectChoreProposal(workspaceId: string, proposalId: string, reason?: string): Promise<ChoreProposal> {
    const res = await apiClient.patch<{ proposal: ApiRecord }>(
      `/households/${workspaceId}/chore-proposals/${proposalId}/reject`,
      reason ? { reason } : {},
    );
    return mapChoreProposal(res.proposal);
  },

  // ----------------- Shopping Lists -----------------

  async getShoppingLists(workspaceId: string): Promise<LivingShoppingList[]> {
    const res = await apiClient.get<{ lists: ApiRecord[] }>(
      `/households/${workspaceId}/shopping-lists`
    );

    return requireArray<ApiRecord>(res.lists, 'shopping lists').map((list) => ({
      id: list.id,
      name: list.name,
      listType: list.listType ?? 'RESTOCK',
      monthKey: list.monthKey ?? null,
      history: list.history ?? [],
      items: list.items ?? [],
    }));
  },

  async createShoppingList(
    workspaceId: string,
    name: string,
    listType: 'MONTHLY' | 'RESTOCK' = 'RESTOCK',
    monthKey?: string
  ): Promise<LivingShoppingList> {
    const res = await apiClient.post<{ list: ApiRecord }>(
      `/households/${workspaceId}/shopping-lists`,
      { name, listType, ...(monthKey ? { monthKey } : {}) }
    );

    return { id: res.list.id, name: res.list.name, listType: res.list.listType ?? listType, monthKey: res.list.monthKey ?? monthKey ?? null, history: res.list.history ?? [], items: res.list.items ?? [] };
  },

  async updateShoppingList(
    workspaceId: string,
    listId: string,
    name: string
  ): Promise<LivingShoppingList> {
    const res = await apiClient.patch<{ list: ApiRecord }>(
      `/households/${workspaceId}/shopping-lists/${listId}`,
      { name }
    );

    return { id: res.list.id, name: res.list.name, items: res.list.items ?? [] };
  },

  async deleteShoppingList(
    workspaceId: string,
    listId: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/shopping-lists/${listId}`
    );
  },

  async getShoppingItems(
    workspaceId: string
  ): Promise<ShoppingItem[]> {
    const lists = await this.getShoppingLists(workspaceId);

    return lists.flatMap((list) =>
      (list.items ?? []).map((item: ApiRecord) => ({
        id: item.id,
        name: item.name,
        category: item.category ?? null,
        quantity:
          item.quantity !== undefined && item.quantity !== null
            ? String(item.quantity)
            : null,
        addedById: item.addedById ?? item.addedBy?.id ?? null,
        addedByName:
          item.addedBy?.fullName ??
          item.addedBy?.name ??
          null,
        urgent: item.urgent ?? null,
        estimatedCost: item.estimatedCost ?? null,
        assignedTo: item.assignedTo ?? null,
        purchased: item.isPurchased,
      }))
    );
  },

  async addShoppingItem(
    workspaceId: string,
    listId: string,
    name: string,
    quantity = 1
  ): Promise<ApiRecord> {
    return apiClient.post(
      `/households/${workspaceId}/shopping-lists/${listId}/items`,
      { name, quantity }
    );
  },

  async updateShoppingItem(
    workspaceId: string,
    listId: string,
    itemId: string,
    payload: {
      name?: string;
      quantity?: number;
      isPurchased?: boolean;
    }
  ): Promise<ApiRecord> {
    return apiClient.patch(
      `/households/${workspaceId}/shopping-lists/${listId}/items/${itemId}`,
      payload
    );
  },

  async toggleShoppingItem(
    workspaceId: string,
    listId: string,
    itemId: string,
    isPurchased: boolean
  ): Promise<ApiRecord> {
    return apiClient.patch(
      `/households/${workspaceId}/shopping-lists/${listId}/items/${itemId}`,
      { isPurchased }
    );
  },

  async reviewShoppingItem(workspaceId: string, listId: string, itemId: string, approve: boolean): Promise<ApiRecord> {
    return apiClient.patch(
      `/households/${workspaceId}/shopping-lists/${listId}/items/${itemId}/review`,
      { approve }
    );
  },

  async deleteShoppingItem(
    workspaceId: string,
    listId: string,
    itemId: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/shopping-lists/${listId}/items/${itemId}`
    );
  },

  // ----------------- Bills -----------------

  async getBills(workspaceId: string): Promise<BillReminder[]> {
    const res = await apiClient.get<{ bills: ApiRecord[] }>(
      `/households/${workspaceId}/bills`
    );

    return requireArray<ApiRecord>(res.bills, 'household bills').map(mapBill);
  },

  async createBill(
    workspaceId: string,
    payload: CreateBillPayload
  ): Promise<BillReminder> {
    const res = await apiClient.post<{ bill: ApiRecord }>(
      `/households/${workspaceId}/bills`,
      {
        name: payload.name,
        provider: payload.provider,
        category: payload.category,
        amount: payload.amount,
        billingPeriod: payload.billingPeriod,
        issueDate: payload.issueDate || undefined,
        dueDate: payload.dueDate,
        isRecurring: payload.isRecurring,
        frequency: payload.frequency,
        reminderDaysBefore: payload.reminderDaysBefore,
        assignedMemberId: payload.assignedMemberId,
      }
    );

    return mapBill(res.bill);
  },

  async updateBill(
    workspaceId: string,
    billId: string,
    payload: ApiRecord
  ): Promise<BillReminder> {
    const res = await apiClient.patch<{ bill: ApiRecord }>(
      `/households/${workspaceId}/bills/${billId}`,
      payload
    );

    return mapBill(res.bill);
  },

  async deleteBill(
    workspaceId: string,
    billId: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/bills/${billId}`
    );
  },

  async updateBillStatus(
    workspaceId: string,
    billId: string,
    status: string
  ): Promise<void> {
    await apiClient.patch(`/households/${workspaceId}/bills/${billId}/status`, { status });
  },

  async recordBillPayment(workspaceId: string, billId: string, amount: number): Promise<BillReminder> {
    const res = await apiClient.post<{ bill: ApiRecord }>(
      `/households/${workspaceId}/bills/${billId}/payments`, { amount },
    );
    return mapBill(res.bill);
  },

  async getBillPaymentHistory(workspaceId: string, billId: string): Promise<BillReminder['payments']> {
    const res = await apiClient.get<{ payments: ApiRecord[] }>(
      `/households/${workspaceId}/bills/${billId}/payments`,
    );
    return requireArray<ApiRecord>(res.payments, 'bill payments').map((payment) => ({
      id: payment.id, amount: Number(payment.amount), paidAt: toDateTimeString(payment.paidAt) ?? '',
      createdAt: toDateTimeString(payment.createdAt) ?? '', payerId: payment.payerId ?? null,
      payerNameSnapshot: payment.payerNameSnapshot, billNameSnapshot: payment.billNameSnapshot,
      payer: payment.payer ?? null,
    }));
  },

  // ----------------- Budgets -----------------

  async getBudgets(workspaceId: string): Promise<ApiRecord[]> {
    const res = await apiClient.get<{ budgets: ApiRecord[] }>(
      `/households/${workspaceId}/budgets`
    );

    return requireArray<ApiRecord>(res.budgets, 'household budgets');
  },

  async createBudget(
    workspaceId: string,
    payload: {
      name: string;
      amount: number;
      period: string;
      startDate: string;
      endDate: string;
    }
  ): Promise<ApiRecord> {
    const res = await apiClient.post<{ budget: ApiRecord }>(
      `/households/${workspaceId}/budgets`,
      payload
    );

    return res.budget;
  },

  async updateBudget(
    workspaceId: string,
    budgetId: string,
    payload: ApiRecord
  ): Promise<ApiRecord> {
    const res = await apiClient.patch<{ budget: ApiRecord }>(
      `/households/${workspaceId}/budgets/${budgetId}`,
      payload
    );

    return res.budget;
  },

  async deleteBudget(
    workspaceId: string,
    budgetId: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/budgets/${budgetId}`
    );
  },

  async getBudgetProgress(workspaceId: string): Promise<ApiRecord[]> {
    const res = await apiClient.get<{ progress: ApiRecord[] }>(
      `/households/${workspaceId}/budgets/progress`
    );

    return requireArray<ApiRecord>(res.progress, 'onboarding progress');
  },

  async getSpendingReport(workspaceId: string): Promise<ApiRecord | null> {
    const res = await apiClient.get<{ report: ApiRecord }>(
      `/households/${workspaceId}/reports/spending`
    );

    return res.report ?? null;
  },

  // ----------------- Calendar Events -----------------

  async getCalendarEvents(
    workspaceId: string,
    params?: {
      fromDate?: string;
      toDate?: string;
    }
  ): Promise<ApiRecord[]> {
    const res = await apiClient.get<{ events: ApiRecord[] }>(
      `/households/${workspaceId}/calendar-events`,
      { params }
    );

    return requireArray<ApiRecord>(res.events, 'calendar events');
  },

  async createCalendarEvent(
    workspaceId: string,
    payload: {
      title: string;
      startDate: string;
      endDate: string;
      description?: string;
      location?: string;
    }
  ): Promise<ApiRecord> {
    const res = await apiClient.post<{ event: ApiRecord }>(
      `/households/${workspaceId}/calendar-events`,
      payload
    );

    return res.event;
  },

  async updateCalendarEvent(
    workspaceId: string,
    eventId: string,
    payload: ApiRecord
  ): Promise<ApiRecord> {
    const res = await apiClient.patch<{ event: ApiRecord }>(
      `/households/${workspaceId}/calendar-events/${eventId}`,
      payload
    );

    return res.event;
  },

  async deleteCalendarEvent(
    workspaceId: string,
    eventId: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/calendar-events/${eventId}`
    );
  },

  // ----------------- Reminders -----------------

  async getReminders(workspaceId: string): Promise<LivingReminder[]> {
    const res = await apiClient.get<{ reminders: ApiRecord[] }>(
      `/households/${workspaceId}/reminders`
    );

    return requireArray<ApiRecord>(res.reminders, 'reminders').map(mapLivingReminder);
  },

  async createReminder(
    workspaceId: string,
    payload: {
      title: string;
        message?: string;
      reminderDate: string;
      category?: string;
      assignedMemberId?: string | null;
    }
  ): Promise<LivingReminder> {
    const res = await apiClient.post<{ reminder: ApiRecord }>(
      `/households/${workspaceId}/reminders`,
      payload
    );

    return mapLivingReminder(res.reminder);
  },

  async updateReminder(
    workspaceId: string,
    reminderId: string,
    payload: Partial<Pick<LivingReminder, 'title' | 'message' | 'reminderDate' | 'category' | 'isCompleted' | 'assignedMemberId'>>
  ): Promise<LivingReminder> {
    const res = await apiClient.patch<{ reminder: ApiRecord }>(
      `/households/${workspaceId}/reminders/${reminderId}`,
      payload
    );

    return mapLivingReminder(res.reminder);
  },

  async deleteReminder(
    workspaceId: string,
    reminderId: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/reminders/${reminderId}`
    );
  },

  // ----------------- Discussions & Forum -----------------

  async getDiscussions(
    workspaceId: string,
    category?: string
  ): Promise<DiscussionTopic[]> {
    const res = await apiClient.get<{
      discussions: DiscussionTopic[];
    }>(
      `/households/${workspaceId}/discussions`,
      {
        params: category ? { category } : undefined,
      }
    );

    return requireArray<DiscussionTopic>(res.discussions, 'discussions');
  },

  async getDiscussion(
    workspaceId: string,
    id: string
  ): Promise<DiscussionTopic> {
    const res = await apiClient.get<{
      discussion: DiscussionTopic;
    }>(`/households/${workspaceId}/discussions/${id}`);

    return res.discussion;
  },

  async createDiscussion(
    workspaceId: string,
    payload: {
      title: string;
      content: string;
      category?: string;
      isPinned?: boolean;
      clientRequestId?: string;
    }
  ): Promise<DiscussionTopic> {
    const res = await apiClient.post<{
      discussion: DiscussionTopic;
    }>(
      `/households/${workspaceId}/discussions`,
      payload
    );

    return res.discussion;
  },

  async updateDiscussion(
    workspaceId: string,
    id: string,
    payload: {
      title?: string;
      content?: string;
      category?: string;
      isPinned?: boolean;
    }
  ): Promise<DiscussionTopic> {
    const res = await apiClient.patch<{
      discussion: DiscussionTopic;
    }>(
      `/households/${workspaceId}/discussions/${id}`,
      payload
    );

    return res.discussion;
  },

  async deleteDiscussion(
    workspaceId: string,
    id: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/discussions/${id}`
    );
  },

  async addDiscussionComment(
    workspaceId: string,
    discussionId: string,
    payload: {
      content: string;
      parentId?: string;
      clientRequestId?: string;
    }
  ): Promise<DiscussionComment> {
    const res = await apiClient.post<{
      comment: DiscussionComment;
    }>(
      `/households/${workspaceId}/discussions/${discussionId}/comments`,
      payload
    );

    return res.comment;
  },

  async deleteDiscussionComment(
    workspaceId: string,
    discussionId: string,
    commentId: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/discussions/${discussionId}/comments/${commentId}`
    );
  },

  // ----------------- Chat & Messaging -----------------

  async getConversations(
    workspaceId: string
  ): Promise<ChatConversation[]> {
    const res = await apiClient.get<{
      conversations: ChatConversation[];
    }>(`/households/${workspaceId}/chat/conversations`);

    return requireArray<ChatConversation>(res.conversations, 'conversations');
  },

  async getConversation(
    workspaceId: string,
    conversationId: string
  ): Promise<ChatConversation> {
    const res = await apiClient.get<{
      conversation: ChatConversation;
    }>(
      `/households/${workspaceId}/chat/conversations/${conversationId}`
    );

    return res.conversation;
  },

  async createConversation(
    workspaceId: string,
    payload: {
      title?: string;
      type?: string;
      participantUserIds?: string[];
    }
  ): Promise<ChatConversation> {
    const res = await apiClient.post<{
      conversation: ChatConversation;
    }>(
      `/households/${workspaceId}/chat/conversations`,
      payload
    );

    return res.conversation;
  },

  async sendChatMessage(
    workspaceId: string,
    conversationId: string,
    content: string,
    clientMessageId?: string
  ): Promise<ChatMessage> {
    const res = await apiClient.post<{
      message: ChatMessage;
    }>(
      `/households/${workspaceId}/chat/conversations/${conversationId}/messages`,
      { content, ...(clientMessageId ? { clientMessageId } : {}) }
    );

    return res.message;
  },

  async markConversationRead(
    workspaceId: string,
    conversationId: string
  ): Promise<void> {
    await apiClient.patch(
      `/households/${workspaceId}/chat/conversations/${conversationId}/read`
    );
  },

  // ----------------- House Rules -----------------

  async getRules(workspaceId: string): Promise<LivingRule[]> {
    const res = await apiClient.get<{ rules: ApiRecord[] }>(
      `/households/${workspaceId}/rules`
    );

    return requireArray<ApiRecord>(res.rules, 'household rules').map(mapRule);
  },

  async createRule(
    workspaceId: string,
    payload: {
      title: string;
      description: string;
      category: string;
    }
  ): Promise<LivingRule> {
    const res = await apiClient.post<{ rule: ApiRecord }>(
      `/households/${workspaceId}/rules`,
      payload
    );

    return mapRule(res.rule);
  },

  async updateRule(
    workspaceId: string,
    ruleId: string,
    payload: {
      title?: string;
      description?: string;
      category?: string;
      isActive?: boolean;
    }
  ): Promise<LivingRule> {
    const res = await apiClient.patch<{ rule: ApiRecord }>(
      `/households/${workspaceId}/rules/${ruleId}`,
      payload
    );

    return mapRule(res.rule);
  },

  async deleteRule(
    workspaceId: string,
    ruleId: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/rules/${ruleId}`
    );
  },

  async acknowledgeRule(
    workspaceId: string,
    ruleId: string
  ): Promise<LivingRule> {
    const res = await apiClient.post<{ rule: ApiRecord }>(
      `/households/${workspaceId}/rules/${ruleId}/acknowledge`,
      {}
    );

    return mapRule(res.rule);
  },

  // ----------------- Onboarding Checklist -----------------

  async getOnboardingItems(workspaceId: string): Promise<RoommateOnboardingItem[]> {
    const res = await apiClient.get<{ items: ApiRecord[] }>(
      `/households/${workspaceId}/onboarding`
    );

    return requireArray<ApiRecord>(res.items, 'onboarding items').map(mapOnboardingItem);
  },

  async createOnboardingItem(
    workspaceId: string,
    payload: {
      roommateName: string;
      email: string;
      roomOrUnit: string;
      moveInDate?: string;
      assignedKeys?: string;
      notes?: string;
    }
  ): Promise<RoommateOnboardingItem> {
    const res = await apiClient.post<{ item: ApiRecord }>(
      `/households/${workspaceId}/onboarding`,
      payload
    );

    return mapOnboardingItem(res.item);
  },

  async updateOnboardingItem(
    workspaceId: string,
    itemId: string,
    payload: ApiRecord
  ): Promise<RoommateOnboardingItem> {
    const res = await apiClient.patch<{ item: ApiRecord }>(
      `/households/${workspaceId}/onboarding/${itemId}`,
      payload
    );

    return mapOnboardingItem(res.item);
  },

  async toggleOnboardingItem(
    workspaceId: string,
    itemId: string
  ): Promise<RoommateOnboardingItem> {
    const res = await apiClient.patch<{ item: ApiRecord }>(
      `/households/${workspaceId}/onboarding/${itemId}/toggle`,
      {}
    );

    return mapOnboardingItem(res.item);
  },

  async deleteOnboardingItem(
    workspaceId: string,
    itemId: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/onboarding/${itemId}`
    );
  },

  // ----------------- Guest Registry -----------------

  async getGuests(workspaceId: string): Promise<GuestEntry[]> {
    const res = await apiClient.get<{ guests: ApiRecord[] }>(
      `/households/${workspaceId}/guests`
    );

    return requireArray<ApiRecord>(res.guests, 'household guests').map(mapGuest);
  },

  async createGuest(
    workspaceId: string,
    payload: {
      guestName: string;
      arrivalDate: string;
      departureDate: string;
      notes?: string;
      status?: string;
    }
  ): Promise<GuestEntry> {
    const res = await apiClient.post<{ guest: ApiRecord }>(
      `/households/${workspaceId}/guests`,
      payload
    );

    return mapGuest(res.guest);
  },

  async updateGuest(
    workspaceId: string,
    guestId: string,
    payload: ApiRecord
  ): Promise<GuestEntry> {
    const res = await apiClient.patch<{ guest: ApiRecord }>(
      `/households/${workspaceId}/guests/${guestId}`,
      payload
    );

    return mapGuest(res.guest);
  },

  async deleteGuest(
    workspaceId: string,
    guestId: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/guests/${guestId}`
    );
  },

  // ----------------- Facilities & Reservations -----------------

  async getFacilities(workspaceId: string): Promise<SharedFacility[]> {
    const res = await apiClient.get<{ facilities: ApiRecord[] }>(
      `/households/${workspaceId}/facilities`
    );

    return requireArray<ApiRecord>(res.facilities, 'shared facilities').map(mapFacility);
  },

  async createFacility(
    workspaceId: string,
    payload: {
      name: string;
      location: string;
      hours?: string;
      equipment?: string;
      guidelines?: string;
      description?: string;
    }
  ): Promise<SharedFacility> {
    const res = await apiClient.post<{ facility: ApiRecord }>(
      `/households/${workspaceId}/facilities`,
      payload
    );

    return mapFacility(res.facility);
  },

  async updateFacility(
    workspaceId: string,
    facilityId: string,
    payload: ApiRecord
  ): Promise<SharedFacility> {
    const res = await apiClient.patch<{ facility: ApiRecord }>(
      `/households/${workspaceId}/facilities/${facilityId}`,
      payload
    );

    return mapFacility(res.facility);
  },

  async deleteFacility(
    workspaceId: string,
    facilityId: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/facilities/${facilityId}`
    );
  },

  async recordInspection(
    workspaceId: string,
    facilityId: string,
    payload: {
      status: string;
      notes?: string;
    }
  ): Promise<ApiRecord> {
    const res = await apiClient.post<{ inspection: ApiRecord }>(
      `/households/${workspaceId}/facilities/${facilityId}/inspections`,
      payload
    );

    return res.inspection;
  },

  async reportFacilityIssue(
    workspaceId: string,
    facilityId: string,
    payload: {
      title: string;
      description: string;
    }
  ): Promise<ApiRecord> {
    const res = await apiClient.post<{ issue: ApiRecord }>(
      `/households/${workspaceId}/facilities/${facilityId}/issues`,
      payload
    );

    return res.issue;
  },

  async getReservations(
    workspaceId: string,
    facilityId?: string
  ): Promise<FacilityReservation[]> {
    const res = await apiClient.get<{
      reservations: ApiRecord[];
    }>(
      `/households/${workspaceId}/facilities/reservations`,
      {
        params: facilityId ? { facilityId } : undefined,
      }
    );

    return requireArray<ApiRecord>(res.reservations, 'facility reservations').map(mapReservation);
  },

  async createReservation(
    workspaceId: string,
    facilityId: string,
    payload: {
      title: string;
      startTime: string;
      endTime: string;
      notes?: string;
    }
  ): Promise<FacilityReservation> {
    const res = await apiClient.post<{ reservation: ApiRecord }>(
      `/households/${workspaceId}/facilities/${facilityId}/reservations`,
      payload
    );

    return mapReservation(res.reservation);
  },

  async updateReservation(
    workspaceId: string,
    facilityId: string,
    reservationId: string,
    payload: ApiRecord
  ): Promise<FacilityReservation> {
    const res = await apiClient.patch<{ reservation: ApiRecord }>(
      `/households/${workspaceId}/facilities/${facilityId}/reservations/${reservationId}`,
      payload
    );

    return mapReservation(res.reservation);
  },

  async deleteReservation(
    workspaceId: string,
    facilityId: string,
    reservationId: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/facilities/${facilityId}/reservations/${reservationId}`
    );
  },

  // ----------------- Household Maintenance -----------------

  async getMaintenanceRequests(
    workspaceId: string
  ): Promise<LivingMaintenanceRequest[]> {
    const res = await apiClient.get<{ requests: ApiRecord[] }>(
      `/households/${workspaceId}/maintenance`
    );

    return requireArray<ApiRecord>(res.requests, 'household maintenance requests').map(mapMaintenanceRequest);
  },

  async createMaintenanceRequest(
    workspaceId: string,
    payload: {
      title: string;
      category: string;
      urgency: string;
      room: string;
      description: string;
    }
  ): Promise<LivingMaintenanceRequest> {
    const res = await apiClient.post<{ request: ApiRecord }>(
      `/households/${workspaceId}/maintenance`,
      payload
    );

    return mapMaintenanceRequest(res.request);
  },

  async updateMaintenanceRequest(
    workspaceId: string,
    id: string,
    payload: ApiRecord
  ): Promise<LivingMaintenanceRequest> {
    const res = await apiClient.patch<{ request: ApiRecord }>(
      `/households/${workspaceId}/maintenance/${id}`,
      payload
    );

    return mapMaintenanceRequest(res.request);
  },

  async assignMaintenanceProvider(workspaceId: string, id: string, assignmentId: string): Promise<LivingMaintenanceRequest> {
    const res = await apiClient.patch<{ request: ApiRecord }>(
      `/households/${workspaceId}/maintenance/${id}/assignment/${encodeURIComponent(assignmentId)}`,
      {},
    );
    return mapMaintenanceRequest(res.request);
  },

  async confirmMaintenanceRequest(workspaceId: string, id: string): Promise<LivingMaintenanceRequest> {
    const res = await apiClient.post<{ request: ApiRecord }>(
      `/households/${workspaceId}/maintenance/${id}/confirm-completion`,
      {},
    );
    return mapMaintenanceRequest(res.request);
  },

  async deleteMaintenanceRequest(
    workspaceId: string,
    id: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/maintenance/${id}`
    );
  },
};
