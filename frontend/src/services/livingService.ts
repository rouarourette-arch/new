/**
 * Living Domain Service
 * Connects frontend household management to NestJS backend endpoints:
 * - Expenses & Split Engine: /api/households/:workspaceId/expenses
 * - Debts & Settlements:    /api/households/:workspaceId/debts
 * - Tasks & Chores:         /api/households/:workspaceId/tasks
 * - Shopping Lists & Items: /api/households/:workspaceId/shopping-lists
 * - Bills & Reminders:      /api/households/:workspaceId/bills
 * - Budgets & Spending:     /api/households/:workspaceId/budgets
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
} from '../types';

export interface CreateExpensePayload {
  title: string;
  amount: number;
  date?: string;
  category: string;
  payerUserId?: string;
  splitMethod: 'EQUAL' | 'PERCENTAGE' | 'EXACT';
  participants: { userId: string; percentage?: number; amount?: number }[];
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

export const livingService = {
  // ----------------- Expenses -----------------
  async getExpenses(workspaceId: string): Promise<Expense[]> {
    const res = await apiClient.get<{ expenses: any[] }>(`/households/${workspaceId}/expenses`);
    return (res.expenses || []).map((exp: any) => ({
      id: exp.id,
      title: exp.title,
      category: exp.category as any,
      amount: Number(exp.amount),
      paidById: exp.shares?.[0]?.userId || 'usr_sarah',
      paidByName: exp.shares?.[0]?.user?.fullName || 'Sarah Lin',
      date: exp.expenseDate ? new Date(exp.expenseDate).toISOString().split('T')[0] : '2026-11-01',
      splitType: 'EQUAL',
      splitWith: (exp.shares || []).map((s: any) => ({
        memberId: s.userId,
        memberName: s.user?.fullName || 'Roommate',
        shareAmount: Number(s.shareAmount),
        settled: s.isPaid,
      })),
      notes: exp.description,
    }));
  },

  async createExpense(workspaceId: string, payload: CreateExpensePayload): Promise<Expense> {
    const res = await apiClient.post<{ expense: any }>(`/households/${workspaceId}/expenses`, {
      title: payload.title,
      amount: payload.amount,
      category: payload.category,
      splitMethod: payload.splitMethod,
      participants: payload.participants,
      payerUserId: payload.payerUserId,
      expenseDate: payload.date || new Date().toISOString().split('T')[0],
      description: payload.description,
    });

    const exp = res.expense;
    return {
      id: exp.id,
      title: exp.title,
      category: exp.category as any,
      amount: Number(exp.amount),
      paidById: exp.shares?.[0]?.userId || 'usr_sarah',
      paidByName: exp.shares?.[0]?.user?.fullName || 'Sarah Lin',
      date: exp.expenseDate ? new Date(exp.expenseDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      splitType: payload.splitMethod,
      splitWith: (exp.shares || []).map((s: any) => ({
        memberId: s.userId,
        memberName: s.user?.fullName || 'Roommate',
        shareAmount: Number(s.shareAmount),
        settled: s.isPaid,
      })),
    };
  },

  async deleteExpense(workspaceId: string, expenseId: string): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/expenses/${expenseId}`);
  },

  async getExpenseById(workspaceId: string, expenseId: string): Promise<any> {
    const res = await apiClient.get<{ expense: any }>(`/households/${workspaceId}/expenses/${expenseId}`);
    return res.expense;
  },

  async updateExpense(workspaceId: string, expenseId: string, payload: any): Promise<any> {
    const res = await apiClient.patch<{ expense: any }>(`/households/${workspaceId}/expenses/${expenseId}`, payload);
    return res.expense;
  },

  // ----------------- Debts & Settlements -----------------
  async getDebts(workspaceId: string): Promise<any[]> {
    const res = await apiClient.get<{ debts: any[] }>(`/households/${workspaceId}/debts`);
    return res.debts || [];
  },

  async getDebtsSummary(workspaceId: string): Promise<any> {
    const res = await apiClient.get<{ summary: any }>(`/households/${workspaceId}/debts/summary`);
    return res.summary;
  },

  async getSettlements(workspaceId: string): Promise<InternalSettlement[]> {
    const res = await apiClient.get<{ settlements: any[] }>(`/households/${workspaceId}/debts/settlements`);
    return (res.settlements || []).map((s: any) => ({
      id: s.id,
      fromMemberId: s.debt?.debtorId || '',
      fromMemberName: s.debt?.debtor?.fullName || 'Debtor',
      toMemberId: s.debt?.creditorId || '',
      toMemberName: s.debt?.creditor?.fullName || 'Creditor',
      amount: Number(s.amount),
      note: s.note || 'Settlement payment',
      date: s.settlementDate ? new Date(s.settlementDate).toISOString().split('T')[0] : '2026-11-01',
      status: 'CONFIRMED',
    }));
  },

  async recordSettlement(
    workspaceId: string,
    debtId: string,
    payload: { amount: number; method: string; note?: string; settlementDate?: string }
  ): Promise<any> {
    const res = await apiClient.post(`/households/${workspaceId}/debts/${debtId}/settlements`, {
      amount: payload.amount,
      method: payload.method || 'CASH',
      note: payload.note,
      settlementDate: payload.settlementDate || new Date().toISOString().split('T')[0],
    });
    return res;
  },

  // ----------------- Tasks -----------------
  async getTasks(workspaceId: string): Promise<ChoreTask[]> {
    const res = await apiClient.get<{ tasks: any[] }>(`/households/${workspaceId}/tasks`);
    return (res.tasks || []).map((t: any) => {
      const assignee = t.assignees?.[0];
      return {
        id: t.id,
        title: t.title,
        description: t.description || '',
        area: 'Living Room',
        frequency: 'Weekly',
        assignedToId: assignee?.id || '',
        assignedToName: assignee?.fullName || 'Unassigned',
        assignedAvatar: '',
        dueDate: t.dueDate ? new Date(t.dueDate).toISOString().split('T')[0] : '2026-11-15',
        status: (t.status === 'COMPLETED' ? 'COMPLETED' : t.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'TODO') as 'TODO' | 'IN_PROGRESS' | 'COMPLETED',
        points: 15,
      };
    });
  },

  async createTask(workspaceId: string, payload: CreateTaskPayload): Promise<ChoreTask> {
    const taskBody: any = {
      title: payload.title,
      priority: payload.priority || 'MEDIUM',
    };
    if (payload.description) taskBody.description = payload.description;
    if (payload.dueDate) taskBody.dueDate = payload.dueDate;
    if (payload.assigneeIds && payload.assigneeIds.length > 0) {
      taskBody.assignedUserIds = payload.assigneeIds;
    }

    const res = await apiClient.post<{ task: any }>(`/households/${workspaceId}/tasks`, taskBody);

    const t = res.task;
    const assignee = t.assignees?.[0];
    return {
      id: t.id,
      title: t.title,
      description: t.description || '',
      area: 'Living Room',
      frequency: 'Weekly',
      assignedToId: assignee?.id || '',
      assignedToName: assignee?.fullName || 'Unassigned',
      assignedAvatar: '',
      dueDate: t.dueDate ? new Date(t.dueDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      status: 'TODO',
      points: 15,
    };
  },

  async updateTaskStatus(workspaceId: string, taskId: string, status: string): Promise<void> {
    await apiClient.patch(`/households/${workspaceId}/tasks/${taskId}/status`, {
      status,
    });
  },

  async updateTask(workspaceId: string, taskId: string, payload: any): Promise<any> {
    const res = await apiClient.patch<{ task: any }>(`/households/${workspaceId}/tasks/${taskId}`, payload);
    return res.task;
  },

  async deleteTask(workspaceId: string, taskId: string): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/tasks/${taskId}`);
  },

  // ----------------- Shopping Lists -----------------
  async getShoppingLists(workspaceId: string): Promise<any[]> {
    const res = await apiClient.get<{ lists: any[] }>(`/households/${workspaceId}/shopping-lists`);
    return res.lists || [];
  },

  async createShoppingList(workspaceId: string, name: string): Promise<any> {
    const res = await apiClient.post<{ list: any }>(`/households/${workspaceId}/shopping-lists`, { name });
    return res.list;
  },

  async updateShoppingList(workspaceId: string, listId: string, name: string): Promise<any> {
    const res = await apiClient.patch<{ list: any }>(`/households/${workspaceId}/shopping-lists/${listId}`, { name });
    return res.list;
  },

  async deleteShoppingList(workspaceId: string, listId: string): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/shopping-lists/${listId}`);
  },

  async getShoppingItems(workspaceId: string): Promise<ShoppingItem[]> {
    const lists = await this.getShoppingLists(workspaceId);
    const items: ShoppingItem[] = [];
    for (const list of lists) {
      for (const item of list.items || []) {
        items.push({
          id: item.id,
          name: item.name,
          category: 'Household',
          quantity: String(item.quantity || 1),
          addedById: item.addedById || '',
          addedByName: item.addedBy?.fullName || 'Roommate',
          urgent: false,
          purchased: !!item.isPurchased,
        });
      }
    }
    return items;
  },

  async addShoppingItem(workspaceId: string, listId: string, name: string, quantity: number = 1): Promise<any> {
    const res = await apiClient.post(`/households/${workspaceId}/shopping-lists/${listId}/items`, {
      name,
      quantity,
    });
    return res;
  },

  async updateShoppingItem(
    workspaceId: string,
    listId: string,
    itemId: string,
    payload: { name?: string; quantity?: number; isPurchased?: boolean }
  ): Promise<any> {
    const res = await apiClient.patch(`/households/${workspaceId}/shopping-lists/${listId}/items/${itemId}`, payload);
    return res;
  },

  async toggleShoppingItem(workspaceId: string, listId: string, itemId: string, isPurchased: boolean): Promise<any> {
    const res = await apiClient.patch(`/households/${workspaceId}/shopping-lists/${listId}/items/${itemId}`, {
      isPurchased,
    });
    return res;
  },

  async deleteShoppingItem(workspaceId: string, listId: string, itemId: string): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/shopping-lists/${listId}/items/${itemId}`);
  },

  // ----------------- Bills -----------------
  async getBills(workspaceId: string): Promise<BillReminder[]> {
    const res = await apiClient.get<{ bills: any[] }>(`/households/${workspaceId}/bills`);
    return (res.bills || []).map((b: any) => ({
      id: b.id,
      title: b.name,
      provider: 'Utility Service',
      amount: Number(b.amount),
      dueDate: b.dueDate ? new Date(b.dueDate).toISOString().split('T')[0] : '2026-11-20',
      frequency: b.isRecurring ? 'Monthly' : 'One-Time',
      category: 'Electricity',
      status: (b.status === 'PAID' ? 'PAID' : 'PENDING') as 'PAID' | 'PENDING',
      autoRemindDays: 3,
    }));
  },

  async createBill(workspaceId: string, payload: CreateBillPayload): Promise<BillReminder> {
    const res = await apiClient.post<{ bill: any }>(`/households/${workspaceId}/bills`, {
      name: payload.name,
      amount: payload.amount,
      dueDate: payload.dueDate,
      isRecurring: payload.isRecurring ?? false,
    });

    const b = res.bill;
    return {
      id: b.id,
      title: b.name,
      provider: 'Utility Service',
      amount: Number(b.amount),
      dueDate: b.dueDate ? new Date(b.dueDate).toISOString().split('T')[0] : payload.dueDate,
      frequency: b.isRecurring ? 'Monthly' : 'One-Time',
      category: 'Electricity',
      status: 'PENDING',
      autoRemindDays: 3,
    };
  },

  async updateBill(workspaceId: string, billId: string, payload: any): Promise<any> {
    const res = await apiClient.patch<{ bill: any }>(`/households/${workspaceId}/bills/${billId}`, payload);
    return res.bill;
  },

  async deleteBill(workspaceId: string, billId: string): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/bills/${billId}`);
  },

  async updateBillStatus(workspaceId: string, billId: string, status: string): Promise<void> {
    await apiClient.patch(`/households/${workspaceId}/bills/${billId}/status`, {
      status,
    });
  },

  // ----------------- Budgets -----------------
  async getBudgets(workspaceId: string): Promise<any[]> {
    const res = await apiClient.get<{ budgets: any[] }>(`/households/${workspaceId}/budgets`);
    return res.budgets || [];
  },

  async createBudget(
    workspaceId: string,
    payload: { name: string; amount: number; period: string; startDate: string; endDate: string }
  ): Promise<any> {
    const res = await apiClient.post<{ budget: any }>(`/households/${workspaceId}/budgets`, payload);
    return res.budget;
  },

  async updateBudget(workspaceId: string, budgetId: string, payload: any): Promise<any> {
    const res = await apiClient.patch<{ budget: any }>(`/households/${workspaceId}/budgets/${budgetId}`, payload);
    return res.budget;
  },

  async deleteBudget(workspaceId: string, budgetId: string): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/budgets/${budgetId}`);
  },

  async getBudgetProgress(workspaceId: string): Promise<any[]> {
    const res = await apiClient.get<{ progress: any[] }>(`/households/${workspaceId}/budgets/progress`);
    return res.progress || [];
  },

  async getSpendingReport(workspaceId: string): Promise<any> {
    const res = await apiClient.get<{ report: any }>(`/households/${workspaceId}/reports/spending`);
    return res.report;
  },

  // ----------------- Calendar Events -----------------
  async getCalendarEvents(workspaceId: string, params?: { fromDate?: string; toDate?: string }): Promise<any[]> {
    const res = await apiClient.get<{ events: any[] }>(`/households/${workspaceId}/calendar-events`, { params });
    return res.events || [];
  },

  async createCalendarEvent(
    workspaceId: string,
    payload: { title: string; description?: string; startDate: string; endDate: string }
  ): Promise<any> {
    const res = await apiClient.post<{ event: any }>(`/households/${workspaceId}/calendar-events`, payload);
    return res.event;
  },

  async updateCalendarEvent(workspaceId: string, eventId: string, payload: any): Promise<any> {
    const res = await apiClient.patch<{ event: any }>(`/households/${workspaceId}/calendar-events/${eventId}`, payload);
    return res.event;
  },

  async deleteCalendarEvent(workspaceId: string, eventId: string): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/calendar-events/${eventId}`);
  },

  // ----------------- Reminders -----------------
  async getReminders(workspaceId: string): Promise<any[]> {
    const res = await apiClient.get<{ reminders: any[] }>(`/households/${workspaceId}/reminders`);
    return res.reminders || [];
  },

  async createReminder(
    workspaceId: string,
    payload: { title: string; message: string; reminderDate: string }
  ): Promise<any> {
    const res = await apiClient.post<{ reminder: any }>(`/households/${workspaceId}/reminders`, payload);
    return res.reminder;
  },

  async updateReminder(workspaceId: string, reminderId: string, payload: any): Promise<any> {
    const res = await apiClient.patch<{ reminder: any }>(`/households/${workspaceId}/reminders/${reminderId}`, payload);
    return res.reminder;
  },

  async deleteReminder(workspaceId: string, reminderId: string): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/reminders/${reminderId}`);
  },

  // ----------------- Discussions & Forum -----------------
  async getDiscussions(workspaceId: string, category?: string): Promise<DiscussionTopic[]> {
    const res = await apiClient.get<{ discussions: DiscussionTopic[] }>(`/households/${workspaceId}/discussions`, {
      params: category ? { category } : undefined,
    });
    return res.discussions || [];
  },

  async getDiscussion(workspaceId: string, id: string): Promise<DiscussionTopic> {
    const res = await apiClient.get<{ discussion: DiscussionTopic }>(`/households/${workspaceId}/discussions/${id}`);
    return res.discussion;
  },

  async createDiscussion(
    workspaceId: string,
    payload: { title: string; content: string; category?: string; isPinned?: boolean }
  ): Promise<DiscussionTopic> {
    const res = await apiClient.post<{ discussion: DiscussionTopic }>(`/households/${workspaceId}/discussions`, payload);
    return res.discussion;
  },

  async updateDiscussion(
    workspaceId: string,
    id: string,
    payload: { title?: string; content?: string; category?: string; isPinned?: boolean }
  ): Promise<DiscussionTopic> {
    const res = await apiClient.patch<{ discussion: DiscussionTopic }>(`/households/${workspaceId}/discussions/${id}`, payload);
    return res.discussion;
  },

  async deleteDiscussion(workspaceId: string, id: string): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/discussions/${id}`);
  },

  async addDiscussionComment(
    workspaceId: string,
    discussionId: string,
    payload: { content: string; parentId?: string }
  ): Promise<DiscussionComment> {
    const res = await apiClient.post<{ comment: DiscussionComment }>(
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
    await apiClient.delete(`/households/${workspaceId}/discussions/${discussionId}/comments/${commentId}`);
  },

  // ----------------- Chat & Messaging -----------------
  async getConversations(workspaceId: string): Promise<ChatConversation[]> {
    const res = await apiClient.get<{ conversations: ChatConversation[] }>(`/households/${workspaceId}/chat/conversations`);
    return res.conversations || [];
  },

  async getConversation(workspaceId: string, conversationId: string): Promise<ChatConversation> {
    const res = await apiClient.get<{ conversation: ChatConversation }>(
      `/households/${workspaceId}/chat/conversations/${conversationId}`
    );
    return res.conversation;
  },

  async createConversation(
    workspaceId: string,
    payload: { title?: string; type?: string; participantUserIds?: string[] }
  ): Promise<ChatConversation> {
    const res = await apiClient.post<{ conversation: ChatConversation }>(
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
    const res = await apiClient.post<{ message: ChatMessage }>(
      `/households/${workspaceId}/chat/conversations/${conversationId}/messages`,
      { content }
    );
    return res.message;
  },

  async markConversationRead(workspaceId: string, conversationId: string): Promise<void> {
    await apiClient.patch(`/households/${workspaceId}/chat/conversations/${conversationId}/read`);
  },

  // ----------------- House Rules -----------------
  async getRules(workspaceId: string): Promise<any[]> {
    const res = await apiClient.get<{ rules: any[] }>(`/households/${workspaceId}/rules`);
    return (res.rules || []).map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      category: r.category,
      updatedDate: r.updatedAt ? new Date(r.updatedAt).toISOString().split('T')[0] : '2026-11-01',
      agreedByCount: r.agreedByCount || 0,
      totalMembers: r.totalMembers || 4,
      isActive: r.isActive,
      hasUserAgreed: r.hasUserAgreed || false,
      author: r.author,
    }));
  },

  async createRule(
    workspaceId: string,
    payload: { title: string; description: string; category: string }
  ): Promise<any> {
    const res = await apiClient.post<{ rule: any }>(`/households/${workspaceId}/rules`, payload);
    const r = res.rule;
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      category: r.category,
      updatedDate: r.updatedAt ? new Date(r.updatedAt).toISOString().split('T')[0] : '2026-11-01',
      agreedByCount: r.agreedByCount || 0,
      totalMembers: r.totalMembers || 4,
      isActive: r.isActive,
      hasUserAgreed: r.hasUserAgreed || false,
      author: r.author,
    };
  },

  async updateRule(
    workspaceId: string,
    ruleId: string,
    payload: { title?: string; description?: string; category?: string; isActive?: boolean }
  ): Promise<any> {
    const res = await apiClient.patch<{ rule: any }>(`/households/${workspaceId}/rules/${ruleId}`, payload);
    const r = res.rule;
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      category: r.category,
      updatedDate: r.updatedAt ? new Date(r.updatedAt).toISOString().split('T')[0] : '2026-11-01',
      agreedByCount: r.agreedByCount || 0,
      totalMembers: r.totalMembers || 4,
      isActive: r.isActive,
      hasUserAgreed: r.hasUserAgreed || false,
      author: r.author,
    };
  },

  async deleteRule(workspaceId: string, ruleId: string): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/rules/${ruleId}`);
  },

  async acknowledgeRule(workspaceId: string, ruleId: string): Promise<any> {
    const res = await apiClient.post<{ rule: any }>(`/households/${workspaceId}/rules/${ruleId}/acknowledge`, {});
    const r = res.rule;
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      category: r.category,
      updatedDate: r.updatedAt ? new Date(r.updatedAt).toISOString().split('T')[0] : '2026-11-01',
      agreedByCount: r.agreedByCount || 0,
      totalMembers: r.totalMembers || 4,
      isActive: r.isActive,
      hasUserAgreed: r.hasUserAgreed || false,
      author: r.author,
    };
  },

  // ----------------- Onboarding Checklist -----------------
  async getOnboardingItems(workspaceId: string): Promise<any[]> {
    const res = await apiClient.get<{ items: any[] }>(`/households/${workspaceId}/onboarding`);
    return (res.items || []).map((item) => ({
      id: item.id,
      roommateName: item.roommateName,
      email: item.email,
      roomOrUnit: item.roomOrUnit,
      moveInDate: item.moveInDate ? new Date(item.moveInDate).toISOString().split('T')[0] : '',
      assignedKeys: item.assignedKeys || '',
      welcomeGuideAcknowledged: item.welcomeGuideAcknowledged ?? true,
      checklistStatus: item.checklistStatus,
      notes: item.notes || '',
      completedAt: item.completedAt,
      completedBy: item.completedBy,
      assignedTo: item.assignedTo,
    }));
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
  ): Promise<any> {
    const res = await apiClient.post<{ item: any }>(`/households/${workspaceId}/onboarding`, payload);
    const item = res.item;
    return {
      id: item.id,
      roommateName: item.roommateName,
      email: item.email,
      roomOrUnit: item.roomOrUnit,
      moveInDate: item.moveInDate ? new Date(item.moveInDate).toISOString().split('T')[0] : '',
      assignedKeys: item.assignedKeys || '',
      welcomeGuideAcknowledged: item.welcomeGuideAcknowledged ?? true,
      checklistStatus: item.checklistStatus,
      notes: item.notes || '',
      completedAt: item.completedAt,
      completedBy: item.completedBy,
      assignedTo: item.assignedTo,
    };
  },

  async updateOnboardingItem(
    workspaceId: string,
    itemId: string,
    payload: any
  ): Promise<any> {
    const res = await apiClient.patch<{ item: any }>(`/households/${workspaceId}/onboarding/${itemId}`, payload);
    const item = res.item;
    return {
      id: item.id,
      roommateName: item.roommateName,
      email: item.email,
      roomOrUnit: item.roomOrUnit,
      moveInDate: item.moveInDate ? new Date(item.moveInDate).toISOString().split('T')[0] : '',
      assignedKeys: item.assignedKeys || '',
      welcomeGuideAcknowledged: item.welcomeGuideAcknowledged ?? true,
      checklistStatus: item.checklistStatus,
      notes: item.notes || '',
      completedAt: item.completedAt,
      completedBy: item.completedBy,
      assignedTo: item.assignedTo,
    };
  },

  async toggleOnboardingItem(workspaceId: string, itemId: string): Promise<any> {
    const res = await apiClient.patch<{ item: any }>(`/households/${workspaceId}/onboarding/${itemId}/toggle`, {});
    const item = res.item;
    return {
      id: item.id,
      roommateName: item.roommateName,
      email: item.email,
      roomOrUnit: item.roomOrUnit,
      moveInDate: item.moveInDate ? new Date(item.moveInDate).toISOString().split('T')[0] : '',
      assignedKeys: item.assignedKeys || '',
      welcomeGuideAcknowledged: item.welcomeGuideAcknowledged ?? true,
      checklistStatus: item.checklistStatus,
      notes: item.notes || '',
      completedAt: item.completedAt,
      completedBy: item.completedBy,
      assignedTo: item.assignedTo,
    };
  },

  async deleteOnboardingItem(workspaceId: string, itemId: string): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/onboarding/${itemId}`);
  },

  // ----------------- Guest Registry -----------------
  async getGuests(workspaceId: string): Promise<any[]> {
    const res = await apiClient.get<{ guests: any[] }>(`/households/${workspaceId}/guests`);
    return (res.guests || []).map((g) => ({
      id: g.id,
      guestName: g.guestName,
      arrivalDate: g.arrivalDate,
      departureDate: g.departureDate,
      notes: g.notes || '',
      status: g.status,
      host: g.host,
    }));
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
  ): Promise<any> {
    const res = await apiClient.post<{ guest: any }>(`/households/${workspaceId}/guests`, payload);
    return res.guest;
  },

  async updateGuest(
    workspaceId: string,
    guestId: string,
    payload: any
  ): Promise<any> {
    const res = await apiClient.patch<{ guest: any }>(`/households/${workspaceId}/guests/${guestId}`, payload);
    return res.guest;
  },

  async deleteGuest(workspaceId: string, guestId: string): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/guests/${guestId}`);
  },

  // ----------------- Facilities & Reservations -----------------
  async getFacilities(workspaceId: string): Promise<any[]> {
    const res = await apiClient.get<{ facilities: any[] }>(`/households/${workspaceId}/facilities`);
    return (res.facilities || []).map((f) => ({
      id: f.id,
      name: f.name,
      location: f.location,
      hours: f.hours || '08:00 – 22:00',
      equipment: f.equipment || 'Standard appliances',
      guidelines: f.guidelines || 'Clean up after use',
      status: f.status || 'AVAILABLE',
      description: f.description,
      inspections: f.inspections || [],
      issues: f.issues || [],
      reservations: f.reservations || [],
    }));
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
  ): Promise<any> {
    const res = await apiClient.post<{ facility: any }>(`/households/${workspaceId}/facilities`, payload);
    return res.facility;
  },

  async updateFacility(workspaceId: string, facilityId: string, payload: any): Promise<any> {
    const res = await apiClient.patch<{ facility: any }>(`/households/${workspaceId}/facilities/${facilityId}`, payload);
    return res.facility;
  },

  async deleteFacility(workspaceId: string, facilityId: string): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/facilities/${facilityId}`);
  },

  async recordInspection(
    workspaceId: string,
    facilityId: string,
    payload: { status: string; notes?: string }
  ): Promise<any> {
    const res = await apiClient.post<{ inspection: any }>(
      `/households/${workspaceId}/facilities/${facilityId}/inspections`,
      payload
    );
    return res.inspection;
  },

  async reportFacilityIssue(
    workspaceId: string,
    facilityId: string,
    payload: { title: string; description: string }
  ): Promise<any> {
    const res = await apiClient.post<{ issue: any }>(
      `/households/${workspaceId}/facilities/${facilityId}/issues`,
      payload
    );
    return res.issue;
  },

  async getReservations(workspaceId: string, facilityId?: string): Promise<any[]> {
    const query = facilityId ? `?facilityId=${facilityId}` : '';
    const res = await apiClient.get<{ reservations: any[] }>(`/households/${workspaceId}/facilities/reservations${query}`);
    return res.reservations || [];
  },

  async createReservation(
    workspaceId: string,
    facilityId: string,
    payload: { title: string; startTime: string; endTime: string; notes?: string }
  ): Promise<any> {
    const res = await apiClient.post<{ reservation: any }>(
      `/households/${workspaceId}/facilities/${facilityId}/reservations`,
      payload
    );
    return res.reservation;
  },

  async updateReservation(
    workspaceId: string,
    facilityId: string,
    reservationId: string,
    payload: any
  ): Promise<any> {
    const res = await apiClient.patch<{ reservation: any }>(
      `/households/${workspaceId}/facilities/${facilityId}/reservations/${reservationId}`,
      payload
    );
    return res.reservation;
  },

  async deleteReservation(
    workspaceId: string,
    facilityId: string,
    reservationId: string
  ): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/facilities/${facilityId}/reservations/${reservationId}`);
  },

  // ----------------- Household Maintenance -----------------
  async getMaintenanceRequests(workspaceId: string): Promise<any[]> {
    const res = await apiClient.get<{ requests: any[] }>(`/households/${workspaceId}/maintenance`);
    return (res.requests || []).map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      urgency: r.urgency,
      requestedByName: r.requestedBy?.fullName || 'Roommate',
      room: r.room,
      status: r.status,
      dateSubmitted: r.createdAt ? new Date(r.createdAt).toISOString().split('T')[0] : '2026-11-01',
      description: r.description,
      resolvedAt: r.resolvedAt,
    }));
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
  ): Promise<any> {
    const res = await apiClient.post<{ request: any }>(`/households/${workspaceId}/maintenance`, payload);
    const r = res.request;
    return {
      id: r.id,
      title: r.title,
      category: r.category,
      urgency: r.urgency,
      requestedByName: r.requestedBy?.fullName || 'Roommate',
      room: r.room,
      status: r.status,
      dateSubmitted: r.createdAt ? new Date(r.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      description: r.description,
      resolvedAt: r.resolvedAt,
    };
  },

  async updateMaintenanceRequest(
    workspaceId: string,
    id: string,
    payload: any
  ): Promise<any> {
    const res = await apiClient.patch<{ request: any }>(`/households/${workspaceId}/maintenance/${id}`, payload);
    const r = res.request;
    return {
      id: r.id,
      title: r.title,
      category: r.category,
      urgency: r.urgency,
      requestedByName: r.requestedBy?.fullName || 'Roommate',
      room: r.room,
      status: r.status,
      dateSubmitted: r.createdAt ? new Date(r.createdAt).toISOString().split('T')[0] : '',
      description: r.description,
      resolvedAt: r.resolvedAt,
    };
  },

  async deleteMaintenanceRequest(workspaceId: string, id: string): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/maintenance/${id}`);
  },

  // ----------------- Shared Calendar & Events -----------------
  async getCalendarEvents(
    workspaceId: string,
    params?: { fromDate?: string; toDate?: string }
  ): Promise<any[]> {
    const q = new URLSearchParams(params as any).toString();
    const url = `/households/${workspaceId}/calendar-events${q ? `?${q}` : ''}`;
    const res = await apiClient.get<{ events: any[] }>(url);
    return res.events || [];
  },

  async createCalendarEvent(
    workspaceId: string,
    payload: { title: string; startDate: string; endDate: string; description?: string; location?: string }
  ): Promise<any> {
    const res = await apiClient.post<{ event: any }>(`/households/${workspaceId}/calendar-events`, payload);
    return res.event;
  },

  async updateCalendarEvent(
    workspaceId: string,
    eventId: string,
    payload: any
  ): Promise<any> {
    const res = await apiClient.patch<{ event: any }>(`/households/${workspaceId}/calendar-events/${eventId}`, payload);
    return res.event;
  },

  async deleteCalendarEvent(workspaceId: string, eventId: string): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/calendar-events/${eventId}`);
  },

  // ----------------- Reminders -----------------
  async getReminders(workspaceId: string): Promise<any[]> {
    const res = await apiClient.get<{ reminders: any[] }>(`/households/${workspaceId}/reminders`);
    return res.reminders || [];
  },

  async createReminder(
    workspaceId: string,
    payload: { title: string; message: string; reminderDate: string; category?: string }
  ): Promise<any> {
    const res = await apiClient.post<{ reminder: any }>(`/households/${workspaceId}/reminders`, payload);
    return res.reminder;
  },

  async updateReminder(
    workspaceId: string,
    reminderId: string,
    payload: any
  ): Promise<any> {
    const res = await apiClient.patch<{ reminder: any }>(`/households/${workspaceId}/reminders/${reminderId}`, payload);
    return res.reminder;
  },

  async deleteReminder(workspaceId: string, reminderId: string): Promise<void> {
    await apiClient.delete(`/households/${workspaceId}/reminders/${reminderId}`);
  },
};
