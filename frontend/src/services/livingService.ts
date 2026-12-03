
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
  createdBy?: { fullName: string };
}

export interface LivingShoppingList {
  id: string;
  name: string;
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
}

export interface CreateTaskPayload {
  title: string;
  priority: string;
  description?: string;
  dueDate?: string;
  assigneeIds?: string[];
}

export interface CreateBillPayload {
  name: string;
  amount: number;
  dueDate: string;
  isRecurring?: boolean;
}

const toDateString = (value?: string | Date | null): string => {
  if (!value) return '';

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toISOString().split('T')[0];
};

const mapExpense = (exp: ApiRecord): Expense => ({
  id: exp.id,
  title: exp.title,
  category: exp.category,
  amount: Number(exp.amount),
  paidById: exp.payerUserId ?? exp.payer?.id ?? '',
  paidByName: exp.payer?.fullName ?? exp.payer?.name ?? null,
  date: toDateString(exp.expenseDate ?? exp.date),
  splitType: exp.splitMethod ?? exp.splitType,
  splitWith: (exp.shares ?? []).map((share: ApiRecord) => ({
    memberId: share.userId,
    memberName: share.user?.fullName ?? share.user?.name ?? null,
    shareAmount: Number(share.shareAmount),
    settled: share.isPaid,
  })),
  notes: exp.description ?? null,
});

const mapTask = (task: ApiRecord): ChoreTask => {
  const assignees = task.assignees ?? [];
  const firstAssignee = assignees[0];

  return {
    id: task.id,
    title: task.title,
    description: task.description ?? null,
    area: task.area ?? null,
    frequency: task.frequency ?? null,
    assignedToId: firstAssignee?.id ?? firstAssignee?.userId ?? null,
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

const mapBill = (bill: ApiRecord): BillReminder => ({
  id: bill.id,
  title: bill.name,
  provider: bill.provider ?? null,
  amount: Number(bill.amount),
  dueDate: toDateString(bill.dueDate),
  frequency: bill.frequency ?? (bill.isRecurring ? 'Monthly' : 'One-Time'),
  category: bill.category ?? null,
  status: bill.status,
  autoRemindDays: bill.autoRemindDays ?? null,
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

  async getExpenses(workspaceId: string): Promise<Expense[]> {
    const res = await apiClient.get<{ expenses: ApiRecord[] }>(
      `/households/${workspaceId}/expenses`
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
  ): Promise<ApiRecord> {
    const res = await apiClient.patch<{ expense: ApiRecord }>(
      `/households/${workspaceId}/expenses/${expenseId}`,
      payload
    );

    return res.expense;
  },

  // ----------------- Debts & Settlements -----------------

  async getDebts(workspaceId: string): Promise<ApiRecord[]> {
    const res = await apiClient.get<{ debts: ApiRecord[] }>(
      `/households/${workspaceId}/debts`
    );

    return requireArray<ApiRecord>(res.debts, 'household debts');
  },

  async getDebtsSummary(workspaceId: string): Promise<ApiRecord | null> {
    const res = await apiClient.get<{ summary: ApiRecord }>(
      `/households/${workspaceId}/debts/summary`
    );

    return res.summary ?? null;
  },

  async getSettlements(
    workspaceId: string
  ): Promise<InternalSettlement[]> {
    const res = await apiClient.get<{ settlements: ApiRecord[] }>(
      `/households/${workspaceId}/debts/settlements`
    );

    return requireArray<ApiRecord>(res.settlements, 'household settlements').map((settlement) => ({
      id: settlement.id,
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
      note: settlement.note ?? null,
      date: toDateString(
        settlement.settlementDate ?? settlement.createdAt
      ),
      status: settlement.status,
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

  // ----------------- Tasks -----------------

  async getTasks(workspaceId: string): Promise<ChoreTask[]> {
    const res = await apiClient.get<{ tasks: ApiRecord[] }>(
      `/households/${workspaceId}/tasks`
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

    if (payload.assigneeIds !== undefined) {
      body.assignedUserIds = payload.assigneeIds;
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
  ): Promise<void> {
    await apiClient.patch(
      `/households/${workspaceId}/tasks/${taskId}/status`,
      { status }
    );
  },

  async updateTask(
    workspaceId: string,
    taskId: string,
    payload: ApiRecord
  ): Promise<ApiRecord> {
    const res = await apiClient.patch<{ task: ApiRecord }>(
      `/households/${workspaceId}/tasks/${taskId}`,
      payload
    );

    return res.task;
  },

  async deleteTask(
    workspaceId: string,
    taskId: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/tasks/${taskId}`
    );
  },

  // ----------------- Shopping Lists -----------------

  async getShoppingLists(workspaceId: string): Promise<LivingShoppingList[]> {
    const res = await apiClient.get<{ lists: ApiRecord[] }>(
      `/households/${workspaceId}/shopping-lists`
    );

    return requireArray<ApiRecord>(res.lists, 'shopping lists').map((list) => ({
      id: list.id,
      name: list.name,
      items: list.items ?? [],
    }));
  },

  async createShoppingList(
    workspaceId: string,
    name: string
  ): Promise<LivingShoppingList> {
    const res = await apiClient.post<{ list: ApiRecord }>(
      `/households/${workspaceId}/shopping-lists`,
      { name }
    );

    return { id: res.list.id, name: res.list.name, items: res.list.items ?? [] };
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
        amount: payload.amount,
        dueDate: payload.dueDate,
        isRecurring: payload.isRecurring,
      }
    );

    return mapBill(res.bill);
  },

  async updateBill(
    workspaceId: string,
    billId: string,
    payload: ApiRecord
  ): Promise<ApiRecord> {
    const res = await apiClient.patch<{ bill: ApiRecord }>(
      `/households/${workspaceId}/bills/${billId}`,
      payload
    );

    return res.bill;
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
    await apiClient.patch(
      `/households/${workspaceId}/bills/${billId}/status`,
      { status }
    );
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

    return requireArray<ApiRecord>(res.reminders, 'reminders').map((reminder) => ({
      id: reminder.id,
      title: reminder.title,
      message: reminder.message,
      reminderDate: reminder.reminderDate,
      isCompleted: reminder.isCompleted,
      category: reminder.category,
      createdAt: reminder.createdAt,
      createdBy: reminder.createdBy,
    }));
  },

  async createReminder(
    workspaceId: string,
    payload: {
      title: string;
      message: string;
      reminderDate: string;
      category?: string;
    }
  ): Promise<LivingReminder> {
    const res = await apiClient.post<{ reminder: ApiRecord }>(
      `/households/${workspaceId}/reminders`,
      payload
    );

    return res.reminder as LivingReminder;
  },

  async updateReminder(
    workspaceId: string,
    reminderId: string,
    payload: ApiRecord
  ): Promise<LivingReminder> {
    const res = await apiClient.patch<{ reminder: ApiRecord }>(
      `/households/${workspaceId}/reminders/${reminderId}`,
      payload
    );

    return res.reminder as LivingReminder;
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
    content: string
  ): Promise<ChatMessage> {
    const res = await apiClient.post<{
      message: ChatMessage;
    }>(
      `/households/${workspaceId}/chat/conversations/${conversationId}/messages`,
      { content }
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

  async deleteMaintenanceRequest(
    workspaceId: string,
    id: string
  ): Promise<void> {
    await apiClient.delete(
      `/households/${workspaceId}/maintenance/${id}`
    );
  },
};
