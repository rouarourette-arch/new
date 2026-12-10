import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Expense, Workspace, WorkspaceMember } from '../types';
import { apiClient } from '../services/apiClient';
import { livingService } from '../services/livingService';
import { LivingExpensesPage, isEligibleExpenseMember } from '../pages/living/LivingExpensesPage';

const contextMock = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));

vi.mock('../contexts/DataContext', () => ({ useData: () => contextMock.value }));
vi.mock('../services/apiClient', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const expense = (id: string, createdById: string | null): Expense => ({
  id,
  title: id,
  category: 'Other',
  amount: 25,
  paidById: 'payer-1',
  paidByName: 'Payer Name',
  createdById,
  createdByName: null,
  splitType: 'EQUAL',
  splitWith: [],
});

const baseContext = (
  permissions: string[],
  expenses: Expense[] = [],
  role: Workspace['role'] = 'ROOMMATE',
) => {
  const workspace: Workspace = {
    id: 'living-1',
    name: 'Maple House',
    type: 'LIVING',
    role,
    permissions,
  };
  const members: WorkspaceMember[] = [
    { id: 'member-1', userId: 'creator-1', name: 'Creator Name', email: 'creator@example.test', role: 'ROOMMATE', status: 'ACTIVE' },
    { id: 'member-2', userId: 'creator-2', name: 'Other Creator', email: 'other@example.test', role: 'ROOMMATE', status: 'ACTIVE' },
  ];

  return {
    currentUser: { id: 'creator-1', name: 'Creator Name' },
    activeWorkspace: workspace,
    expenses,
    members,
    addExpense: vi.fn(),
    updateExpense: vi.fn(),
    deleteExpense: vi.fn(),
    refreshLivingExpenses: vi.fn(),
  };
};

const renderPage = () => renderToStaticMarkup(<LivingExpensesPage />);
const editButtonCount = (html: string) => html.match(/title="Edit expense"/g)?.length ?? 0;
const deleteButtonCount = (html: string) => html.match(/title="Delete expense entry"/g)?.length ?? 0;

describe('Living shared expense creator and edit visibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    contextMock.value = baseContext([]);
  });

  it('shows Edit for every expense to a user with expenses:edit_all', () => {
    contextMock.value = baseContext(
      ['expenses:edit_all'],
      [expense('own', 'creator-1'), expense('other', 'creator-2'), expense('legacy', null)],
      'WORKSPACE_OWNER',
    );

    expect(editButtonCount(renderPage())).toBe(3);
  });

  it('shows Edit only for expenses created by a roommate with expenses:edit_own', () => {
    contextMock.value = baseContext(
      ['expenses:edit_own'],
      [expense('own', 'creator-1'), expense('other', 'creator-2'), expense('legacy', null)],
    );

    expect(editButtonCount(renderPage())).toBe(1);
    expect(renderPage()).toContain('own');
  });

  it('does not show Edit for legacy expenses with no creator ID', () => {
    contextMock.value = baseContext(['expenses:edit_own'], [expense('legacy', null)]);

    expect(editButtonCount(renderPage())).toBe(0);
  });

  it('does not show Edit to a provider without expense-edit permissions', () => {
    contextMock.value = baseContext(['interventions:update'], [expense('own', 'creator-1')], 'PROVIDER');

    expect(editButtonCount(renderPage())).toBe(0);
  });

  it('shows Delete only to OWNER in a Living workspace', () => {
    const rows = [expense('expense-1', 'creator-1')];
    contextMock.value = baseContext(['expenses:edit_all'], rows, 'WORKSPACE_OWNER');
    expect(deleteButtonCount(renderPage())).toBe(1);

    contextMock.value = baseContext(['expenses:edit_all'], rows, 'ROOMMATE');
    expect(deleteButtonCount(renderPage())).toBe(0);

    contextMock.value = baseContext(['expenses:edit_all'], rows, 'PROVIDER');
    expect(deleteButtonCount(renderPage())).toBe(0);
  });

  it('maps creator identity from the API and displays the full name and legacy fallback', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      expenses: [
        {
          id: 'created', title: 'Created expense', category: 'OTHER', amount: '20.00',
          createdById: 'creator-2', createdBy: { id: 'creator-2', fullName: 'Jordan Rivera' },
          expenseDate: '2026-11-30', shares: [],
        },
        {
          id: 'legacy', title: 'Legacy expense', category: 'OTHER', amount: '10.00',
          createdById: null, createdBy: null, payer: { id: 'payer-1', fullName: 'Payer Name' },
          expenseDate: '2026-11-29', shares: [],
        },
        {
          id: 'member-fallback', title: 'Fallback expense', category: 'OTHER', amount: '5.00',
          createdById: 'creator-1', createdBy: null, expenseDate: '2026-11-28', shares: [],
        },
      ],
    });

    const expenses = await livingService.getExpenses('living-1');
    expect(expenses.map(({ createdById, createdByName }) => ({ createdById, createdByName }))).toEqual([
      { createdById: 'creator-2', createdByName: 'Jordan Rivera' },
      { createdById: null, createdByName: null },
      { createdById: 'creator-1', createdByName: null },
    ]);

    contextMock.value = baseContext(['expenses:view'], expenses);
    const html = renderPage();
    expect(html).toContain('Jordan Rivera');
    expect(html).toContain('Unknown creator');
    expect(html).toContain('Creator Name');
  });

  it('correctly maps payer identity from paying share in expense response', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      expenses: [
        {
          id: 'exp-with-share',
          title: 'Grocery Split',
          category: 'GROCERIES',
          amount: '60.00',
          createdById: 'creator-1',
          expenseDate: '2026-11-30',
          shares: [
            {
              userId: 'roommate-1',
              shareAmount: '30.00',
              isPaid: true,
              user: { id: 'roommate-1', fullName: 'Alice Payer' },
            },
            {
              userId: 'roommate-2',
              shareAmount: '30.00',
              isPaid: false,
              user: { id: 'roommate-2', fullName: 'Bob Debtor' },
            },
          ],
          debts: [
            {
              id: 'debt-roommate-2', debtorId: 'roommate-2', amount: '30.00', remainingAmount: '12.00', status: 'PARTIALLY_PAID',
              creditorId: 'roommate-1',
              creditor: { id: 'roommate-1', fullName: 'Alice Payer' },
            },
          ],
        },
      ],
    });

    const expenses = await livingService.getExpenses('living-1');
    expect(expenses[0].paidById).toBe('roommate-1');
    expect(expenses[0].paidByName).toBe('Alice Payer');
    expect(expenses[0].splitWith).toEqual([
      expect.objectContaining({ memberId: 'roommate-1', paymentStatus: 'PAID', paidAmount: 30, remainingAmount: 0 }),
      expect.objectContaining({ memberId: 'roommate-2', debtId: 'debt-roommate-2', paymentStatus: 'PARTIALLY_PAID', paidAmount: 18, remainingAmount: 12 }),
    ]);
    expect(expenses[0].paymentStatus).toBe('PARTIALLY_PAID');
  });

  it('shows payment status to the household and Mark as Paid only for the signed-in member own unpaid share', () => {
    const exp: Expense = {
      ...expense('shared', 'creator-2'),
      paymentStatus: 'PARTIALLY_PAID',
      splitWith: [
        { memberId: 'creator-1', memberName: 'Creator Name', shareAmount: 20, debtId: 'own-debt', paymentStatus: 'UNPAID', paidAmount: 0, remainingAmount: 20, settled: false },
        { memberId: 'creator-2', memberName: 'Other Creator', shareAmount: 5, debtId: 'other-debt', paymentStatus: 'UNPAID', paidAmount: 0, remainingAmount: 5, settled: false },
      ],
    };
    contextMock.value = baseContext(['expenses:view', 'payments:record'], [exp]);
    const html = renderPage();
    expect(html).toContain('PARTIALLY_PAID');
    expect(html).toContain('Mark as Paid');
    expect((html.match(/Mark as Paid/g) ?? []).length).toBe(1);
    expect(html).toContain('Remaining 20.000 TND');
    expect(html).toContain('Remaining 5.000 TND');

    contextMock.value = baseContext(['expenses:view', 'payments:record'], [exp], 'WORKSPACE_OWNER');
    const ownerHtml = renderPage();
    expect(ownerHtml).toContain('Other Creator: 5.000 TND · UNPAID');
    expect((ownerHtml.match(/Mark as Paid/g) ?? []).length).toBe(1);

    const paidOwnShare: Expense = {
      ...exp,
      paymentStatus: 'UNPAID',
      splitWith: [
        { memberId: 'creator-1', memberName: 'Creator Name', shareAmount: 20, debtId: 'own-debt', paymentStatus: 'PAID', paidAmount: 20, remainingAmount: 0, settled: true },
        exp.splitWith[1],
      ],
    };
    contextMock.value = baseContext(['expenses:view', 'payments:record'], [paidOwnShare]);
    expect(renderPage()).not.toContain('Mark as Paid');

    contextMock.value = baseContext(['expenses:view', 'payments:record'], [exp], 'PROVIDER');
    expect(renderPage()).not.toContain('Mark as Paid');
  });

  it('preserves paid status after the expense API is reloaded', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ debt: { id: 'own-debt', status: 'PAID', remainingAmount: '0.00' } });
    vi.mocked(apiClient.get).mockResolvedValue({
      expenses: [{
        id: 'shared', title: 'Shared expense', category: 'OTHER', amount: '20.00',
        paymentStatus: 'PAID',
        shares: [{ userId: 'creator-1', shareAmount: '20.00', isPaid: true, debtId: 'own-debt', paymentStatus: 'PAID', paidAmount: '20.00', remainingAmount: '0.00', user: { fullName: 'Creator Name' } }],
        debts: [{ id: 'own-debt', debtorId: 'creator-1', amount: '20.00', remainingAmount: '0.00', status: 'PAID' }],
      }],
    });

    await livingService.recordSettlement('living-1', 'own-debt', { amount: 20, method: 'CASH' });
    expect(apiClient.post).toHaveBeenCalledWith(
      '/households/living-1/debts/own-debt/settlements',
      expect.objectContaining({ amount: 20, method: 'CASH' }),
    );
    const [reloaded] = await livingService.getExpenses('living-1');
    expect(reloaded.paymentStatus).toBe('PAID');
    expect(reloaded.splitWith[0].paymentStatus).toBe('PAID');
  });

  it('maps settlement method and note from the actual settlement response', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ settlements: [{
      id: 'settlement-1', amount: '12.50', method: 'BANK_TRANSFER', note: 'November repayment',
      settlementDate: '2026-11-30T10:00:00.000Z',
      debt: {
        debtorId: 'debtor-1', creditorId: 'creditor-1', source: 'MANUAL', description: 'Personal loan',
        debtor: { fullName: 'Debtor' }, creditor: { fullName: 'Creditor' }, expense: null,
      },
    }] });

    await expect(livingService.getSettlements('living-1')).resolves.toMatchObject([{
      id: 'settlement-1', method: 'BANK_TRANSFER', note: 'November repayment',
      fromMemberId: 'debtor-1', toMemberId: 'creditor-1', debtSource: 'MANUAL',
    }]);
    expect(apiClient.get).toHaveBeenCalledWith('/households/living-1/debts/settlements');
  });

  it('creates manual debts through the existing household debts endpoint without expense fields', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ debt: { id: 'manual-1', source: 'MANUAL' } });
    await expect(livingService.createManualDebt('living-1', {
      debtorId: 'roommate-1', creditorId: 'owner-1', amount: 50,
      description: 'Loan for groceries', dueDate: '2026-12-15',
    })).resolves.toMatchObject({ id: 'manual-1', source: 'MANUAL' });
    expect(apiClient.post).toHaveBeenCalledWith('/households/living-1/debts', {
      debtorId: 'roommate-1', creditorId: 'owner-1', amount: 50,
      description: 'Loan for groceries', dueDate: '2026-12-15',
    });
  });

  it('sends the stable expense creation request ID for idempotent retries', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ expense: {
      id: 'expense-once', title: 'One retry-safe expense', category: 'GROCERIES', amount: '30',
      expenseDate: '2026-12-01', shares: [], debts: [],
    } });
    await livingService.createExpense('living-1', {
      title: 'One retry-safe expense', amount: 30, category: 'GROCERIES',
      splitMethod: 'EQUAL', participants: [{ userId: 'owner-1' }], payerUserId: 'owner-1',
      creationRequestId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    });
    expect(apiClient.post).toHaveBeenCalledWith('/households/living-1/expenses', expect.objectContaining({
      creationRequestId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    }));
  });

  it('excludes PROVIDER and inactive members from eligible member lists while retaining OWNER and ROOMMATE', () => {
    expect(isEligibleExpenseMember({ status: 'ACTIVE', role: 'WORKSPACE_OWNER' })).toBe(true);
    expect(isEligibleExpenseMember({ status: 'ACTIVE', role: 'OWNER' })).toBe(true);
    expect(isEligibleExpenseMember({ status: 'ACTIVE', role: 'ROOMMATE' })).toBe(true);
    expect(isEligibleExpenseMember({ status: 'ACTIVE', role: 'PROVIDER' })).toBe(false);
    expect(isEligibleExpenseMember({ status: 'SUSPENDED', role: 'ROOMMATE' })).toBe(false);
    expect(isEligibleExpenseMember({ status: 'INVITED', role: 'ROOMMATE' })).toBe(false);
    expect(isEligibleExpenseMember({ status: 'LEFT', role: 'OWNER' })).toBe(false);

    const mixedMembers: WorkspaceMember[] = [
      { id: 'm-owner', userId: 'user-owner', name: 'Household Owner', email: 'owner@example.test', role: 'WORKSPACE_OWNER', status: 'ACTIVE' },
      { id: 'm-roommate', userId: 'user-roommate', name: 'Active Roommate', email: 'roommate@example.test', role: 'ROOMMATE', status: 'ACTIVE' },
      { id: 'm-provider', userId: 'user-provider', name: 'Service Provider', email: 'provider@example.test', role: 'PROVIDER', status: 'ACTIVE' },
      { id: 'm-suspended', userId: 'user-suspended', name: 'Suspended Member', email: 'suspended@example.test', role: 'ROOMMATE', status: 'SUSPENDED' },
    ];

    const eligible = mixedMembers.filter(isEligibleExpenseMember);
    expect(eligible.map((m) => m.userId)).toEqual(['user-owner', 'user-roommate']);
  });
});
