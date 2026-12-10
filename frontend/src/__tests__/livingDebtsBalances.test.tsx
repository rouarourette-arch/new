import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { canCreateManualDebt, canPayDebt, DebtAmountCells, DebtHistoryCells, DebtPaymentAction, DebtStatusBadge, DebtTableState, debtDisplayAmounts, debtStatusLabel, formatDebtCurrency, getDebtLifecycle, getManualDebtParties, getNetBalanceLabel, getNoPaymentMessage, getSettlementErrorMessage, isLatestDebtRequest, LivingMemberBalances, resolvePaymentPermissions, SettlementPaymentDetails, validatePaymentAmount } from '../pages/living/LivingDebtsPage';

describe('Living member balance views', () => {
  it('renders the household-wide active member balances for an OWNER', () => {
    const summary = {
      scope: 'HOUSEHOLD',
      balances: [
        {
          userId: 'owner-1', userName: 'Owner One', totalIOwe: 5,
          totalOwedToMe: 15, netBalance: 10,
          breakdown: [{ userId: 'roommate-1', userName: 'Roommate One', amountIOwe: 5, amountOwedToMe: 15, net: 10 }],
        },
        {
          userId: 'roommate-1', userName: 'Roommate One', totalIOwe: 15,
          totalOwedToMe: 5, netBalance: -10, breakdown: [],
        },
      ],
    };

    const html = renderToStaticMarkup(
      <LivingMemberBalances role="WORKSPACE_OWNER" summary={summary} isLoading={false} hasError={false} />,
    );
    expect(html).toContain('Owner One');
    expect(html).toContain('Roommate One');
    expect(html).toContain('Owes others:');
    expect(html).toContain('Owed to them:');
    expect(html).toContain('Others owe Owner One 10.000 TND');
    expect(html).toContain('Owes Roommate One 5.000 TND');
  });

  it('renders only the signed-in ROOMMATE personal totals and relevant breakdown', () => {
    const summary = {
      scope: 'PERSONAL',
      totalIOwe: 15,
      totalOwedToMe: 40,
      netBalance: 25,
      breakdown: [{
        user: { id: 'owner-1', fullName: 'Household Owner' },
        amountIOwe: 15,
        amountOwedToMe: 40,
        net: 25,
      }],
    };

    const html = renderToStaticMarkup(
      <LivingMemberBalances role="ROOMMATE" summary={summary} isLoading={false} hasError={false} />,
    );
    expect(html).toContain('15.000 TND');
    expect(html).toContain('40.000 TND');
    expect(html).toContain('Others owe you 25.000 TND');
    expect(html).toContain('Household Owner');
    expect(html).not.toContain('Active Member Balances');
  });

  it('does not render member financial data for PROVIDER', () => {
    const html = renderToStaticMarkup(
      <LivingMemberBalances
        role="PROVIDER"
        summary={{ scope: 'HOUSEHOLD', balances: [{ userId: 'owner-1', userName: 'Owner One', totalIOwe: 0, totalOwedToMe: 99, netBalance: 99, breakdown: [] }] }}
        isLoading={false}
        hasError={false}
      />,
    );
    expect(html).toContain('not available to providers');
    expect(html).not.toContain('Owner One');
    expect(html).not.toContain('99.000 TND');
  });

  it('handles unexpected response shapes without rendering fake zero balances', () => {
    const html = renderToStaticMarkup(
      <LivingMemberBalances role="ROOMMATE" summary={{ balances: [] }} isLoading={false} hasError={false} />,
    );
    expect(html).toContain('Your balance details are unavailable');
    expect(html).not.toContain('$0.00');
  });
});

describe('Living debt list display and request states', () => {
  it('determines manual debt debtor and creditor for lending and borrowing directions', () => {
    expect(getManualDebtParties('LEND', 'lina', 'yassine')).toEqual({ debtorId: 'yassine', creditorId: 'lina' });
    expect(getManualDebtParties('BORROW', 'lina', 'yassine')).toEqual({ debtorId: 'lina', creditorId: 'yassine' });
  });

  it('exposes manual-debt creation only when eligible workspace roles have expenses:create', () => {
    expect(canCreateManualDebt('OWNER', ['expenses:create'])).toBe(true);
    expect(canCreateManualDebt('ROOMMATE', ['expenses:create'])).toBe(true);
    expect(canCreateManualDebt('PROVIDER', ['expenses:create'])).toBe(false);
    expect(canCreateManualDebt('ROOMMATE', ['expenses:view'])).toBe(false);
  });

  it('derives paid and remaining amounts from the actual debt amounts', () => {
    expect(debtDisplayAmounts({ amount: 120, remainingAmount: 120 })).toEqual({ originalAmount: 120, paidAmount: 0, remainingAmount: 120 });
    expect(debtDisplayAmounts({ amount: 120, remainingAmount: 45 })).toEqual({ originalAmount: 120, paidAmount: 75, remainingAmount: 45 });
    expect(debtDisplayAmounts({ amount: 120, remainingAmount: 0 })).toEqual({ originalAmount: 120, paidAmount: 120, remainingAmount: 0 });
    expect(formatDebtCurrency(120)).toBe('120.000 TND');
    const unpaid = renderToStaticMarkup(<table><tbody><tr><DebtAmountCells debt={{ amount: 120, remainingAmount: 120 }} /><td><DebtStatusBadge status="PENDING" /></td></tr></tbody></table>);
    const partial = renderToStaticMarkup(<table><tbody><tr><DebtAmountCells debt={{ amount: 120, remainingAmount: 45 }} /><td><DebtStatusBadge status="PARTIALLY_PAID" /></td></tr></tbody></table>);
    const paid = renderToStaticMarkup(<table><tbody><tr><DebtAmountCells debt={{ amount: 120, remainingAmount: 0 }} /><td><DebtStatusBadge status="PAID" /></td></tr></tbody></table>);
    expect(unpaid).toContain('120.000 TND');
    expect(unpaid).toContain('UNPAID');
    expect(partial).toContain('75.000 TND');
    expect(partial).toContain('45.000 TND');
    expect(partial).toContain('PARTIALLY_PAID');
    expect(paid.match(/120\.000 TND/g)).toHaveLength(2);
    expect(paid).toContain('PAID');
  });

  it('labels unpaid, partially paid, and paid debt statuses clearly', () => {
    expect(debtStatusLabel('PENDING')).toBe('UNPAID');
    expect(debtStatusLabel('PARTIALLY_PAID')).toBe('PARTIALLY_PAID');
    expect(debtStatusLabel('PAID')).toBe('PAID');
  });

  it('shows loading without showing an empty state', () => {
    const html = renderToStaticMarkup(<table><tbody><DebtTableState kind="loading" colSpan={8} emptyMessage="No debts" onRetry={() => {}} /></tbody></table>);
    expect(html).toContain('Loading records');
    expect(html).not.toContain('No debts');
  });

  it('shows an error and retry action instead of an empty state, and retries on click', async () => {
    let retried = false;
    const onRetry = () => { retried = true; };
    const rendered = await DebtTableState({ kind: 'error', colSpan: 8, emptyMessage: 'No debts', onRetry });
    expect(React.isValidElement(rendered)).toBe(true);
    const cell = (rendered as React.ReactElement<any>).props.children;
    const content = cell.props.children;
    const retryButton = content.props.children[1];
    retryButton.props.onClick();
    expect(retried).toBe(true);
    const html = renderToStaticMarkup(<table><tbody>{rendered as React.ReactNode}</tbody></table>);
    expect(html).toContain('Records could not be loaded');
    expect(html).toContain('Retry');
    expect(html).not.toContain('No debts');
  });

  it('shows the role-appropriate empty state only after a successful empty response', () => {
    const ownerHtml = renderToStaticMarkup(<table><tbody><DebtTableState kind="empty" colSpan={8} emptyMessage="No household debts" onRetry={() => {}} /></tbody></table>);
    const roommateHtml = renderToStaticMarkup(<table><tbody><DebtTableState kind="empty" colSpan={8} emptyMessage="No debts involving you" onRetry={() => {}} /></tbody></table>);
    expect(ownerHtml).toContain('No household debts');
    expect(roommateHtml).toContain('No debts involving you');
  });

  it('distinguishes no debts to pay from no related or household debts', () => {
    const owedToRoommate = [{ id: 'owed', amount: 30, remainingAmount: 30, status: 'PENDING' as const, debtorId: 'other', creditorId: 'roommate' }];
    expect(getNoPaymentMessage('ROOMMATE', owedToRoommate, 'roommate')).toBe('You have no debts to pay. 30.000 TND is owed to you.');
    expect(getNoPaymentMessage('ROOMMATE', [], 'roommate')).toBe('You have no related outstanding debts.');
    expect(getNoPaymentMessage('OWNER', [], 'owner')).toBe('There are no outstanding household debts.');
    const anotherMembersDebt = [{ id: 'other', amount: 20, remainingAmount: 20, status: 'PENDING' as const, debtorId: 'roommate', creditorId: 'other' }];
    expect(getNoPaymentMessage('OWNER', anotherMembersDebt, 'owner')).toContain('No household debts are currently due from you');
  });

  it('renders debt history status and settlement details from the returned debt fields', () => {
    const html = renderToStaticMarkup(<table><tbody><tr><DebtHistoryCells debt={{
      id: 'history-1', amount: 50, remainingAmount: 0, status: 'PAID', debtorId: 'debtor', creditorId: 'creditor',
      settlements: [{ id: 'settle-1', amount: '25.00', method: 'CASH', settlementDate: '2026-11-30T10:00:00.000Z', userId: 'debtor' }],
    }} /></tr></tbody></table>);
    expect(html).toContain('PAID');
    expect(html).toContain('25.000 TND');
    expect(html).toContain('CASH');
    expect(html).toContain('2026-11-30');
  });

  it('displays both settlement method and memo without inventing a status', () => {
    const html = renderToStaticMarkup(<SettlementPaymentDetails method="BANK_TRANSFER" note="November repayment" />);
    expect(html).toContain('BANK_TRANSFER');
    expect(html).toContain('November repayment');
    expect(html).not.toContain('RECORDED');
  });

  it('rejects responses from an older request, workspace, or signed-in user', () => {
    expect(isLatestDebtRequest(3, 3, 'ws-a', 'ws-a', 'user-a', 'user-a')).toBe(true);
    expect(isLatestDebtRequest(2, 3, 'ws-a', 'ws-a', 'user-a', 'user-a')).toBe(false);
    expect(isLatestDebtRequest(3, 3, 'ws-a', 'ws-b', 'user-a', 'user-a')).toBe(false);
    expect(isLatestDebtRequest(3, 3, 'ws-a', 'ws-a', 'user-a', 'user-b')).toBe(false);
  });

  it('allows OWNER and ROOMMATE to pay their own unpaid or partial debt only', () => {
    const debt = { status: 'PENDING' as const, debtorId: 'u1' };
    expect(canPayDebt({ role: 'WORKSPACE_OWNER', permissions: ['payments:record'], currentUserId: 'u1', debt })).toBe(true);
    expect(canPayDebt({ role: 'ROOMMATE', permissions: ['payments:record'], currentUserId: 'u1', debt: { ...debt, status: 'PARTIALLY_PAID' } })).toBe(true);
    expect(canPayDebt({ role: 'OWNER', permissions: ['payments:record'], currentUserId: 'u2', debt })).toBe(false);
    expect(canPayDebt({ role: 'ROOMMATE', permissions: [], currentUserId: 'u1', debt })).toBe(false);
    expect(canPayDebt({ role: 'PROVIDER', permissions: ['payments:record'], currentUserId: 'u1', debt })).toBe(false);
    expect(canPayDebt({ role: 'ROOMMATE', permissions: ['payments:record'], currentUserId: 'u1', debt: { ...debt, status: 'PAID' } })).toBe(false);
  });

  it('renders I Paid for eligible OWNER and ROOMMATE debtors', () => {
    const action = (role: string, source: 'EXPENSE' | 'MANUAL', status: 'PENDING' | 'PARTIALLY_PAID' | 'PAID', debtorId = 'u1') =>
      renderToStaticMarkup(<DebtPaymentAction
        role={role}
        permissions={['payments:record']}
        currentUserId="u1"
        debt={{ status, debtorId, source } as any}
        onPay={() => {}}
      />);

    expect(action('WORKSPACE_OWNER', 'EXPENSE', 'PENDING')).toContain('I Paid');
    expect(action('ROOMMATE', 'MANUAL', 'PARTIALLY_PAID')).toContain('I Paid');
    expect(action('OWNER', 'MANUAL', 'PENDING', 'u2')).not.toContain('I Paid');
    expect(action('ROOMMATE', 'EXPENSE', 'PENDING', 'u2')).not.toContain('I Paid');
    expect(action('PROVIDER', 'EXPENSE', 'PENDING')).not.toContain('I Paid');
    expect(action('ROOMMATE', 'MANUAL', 'PAID')).not.toContain('I Paid');
  });

  it('uses effective membership permissions when the workspace permission list is unavailable', () => {
    expect(resolvePaymentPermissions(undefined, ['payments:record'])).toContain('payments:record');
    expect(resolvePaymentPermissions(['expenses:view'], ['payments:record'])).toEqual(['expenses:view']);
  });

  it('validates positive payment values and blocks overpayment', () => {
    expect(validatePaymentAmount('0', 20)).toContain('greater than zero');
    expect(validatePaymentAmount('-1', 20)).toContain('greater than zero');
    expect(validatePaymentAmount('21', 20)).toContain('20.000 TND');
    expect(validatePaymentAmount('20', 20)).toBeNull();
    expect(validatePaymentAmount('7.50', 20)).toBeNull();
  });

  it('shows the amount already paid as original less remaining', () => {
    expect(debtDisplayAmounts({ amount: 120, remainingAmount: 45 })).toEqual({
      originalAmount: 120,
      remainingAmount: 45,
      paidAmount: 75,
    });
  });

  it('surfaces backend settlement errors clearly', () => {
    expect(getSettlementErrorMessage({ response: { data: { message: 'Debt is already paid.' } } })).toBe('Debt is already paid.');
    expect(getSettlementErrorMessage(new Error('Network unavailable'))).toBe('Network unavailable');
    expect(getSettlementErrorMessage({})).toBe('Failed to record settlement');
  });

  it('moves fully paid debts from Active Debts to Debt History while retaining the record', () => {
    const unpaid = { id: 'unpaid', amount: 20, remainingAmount: 20, status: 'PENDING' as const, debtorId: 'u1', creditorId: 'u2' };
    const partial = { id: 'partial', amount: 20, remainingAmount: 5, status: 'PARTIALLY_PAID' as const, debtorId: 'u1', creditorId: 'u2' };
    const paid = { id: 'paid', amount: 20, remainingAmount: 0, status: 'PAID' as const, debtorId: 'u1', creditorId: 'u2' };
    const lifecycle = getDebtLifecycle([unpaid, partial, paid]);
    expect(lifecycle.active.map((debt) => debt.id)).toEqual(['unpaid', 'partial']);
    expect(lifecycle.history.map((debt) => debt.id)).toEqual(['paid']);
  });

  it('describes positive, negative, and zero net balances without changing signs', () => {
    expect(getNetBalanceLabel(5)).toBe('Others owe you 5.000 TND.');
    expect(getNetBalanceLabel(-5)).toBe('You owe others 5.000 TND.');
    expect(getNetBalanceLabel(0)).toBe('You are balanced.');
  });
});
