import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const useDataMock = vi.fn();
vi.mock('../contexts/DataContext', () => ({ useData: () => useDataMock() }));

import { BuildingsContributionsPage } from '../pages/buildings/BuildingsContributionsPage';

function renderPage(role: string, contributions: Array<Record<string, unknown>>, options?: { loading?: boolean; errors?: string[] }) {
  useDataMock.mockReturnValue({
    buildingExpenses: [], contributions, payments: [], units: [],
    addBuildingExpense: vi.fn(), updateBuildingExpense: vi.fn(), deleteBuildingExpense: vi.fn(),
    recordContributionPaid: vi.fn(), recordPayment: vi.fn(),
    activeWorkspace: {
      id: 'building-1', name: 'Cedar Residence', role,
      permissions: role === 'RESIDENT' ? ['workspace:view', 'payments:record'] : ['workspace:view', 'payments:record'],
    },
    isWorkspaceDataLoading: options?.loading ?? false, workspaceDataErrors: options?.errors ?? [],
  });
  return renderToStaticMarkup(<MemoryRouter><BuildingsContributionsPage /></MemoryRouter>);
}

describe('BuildingsContributionsPage', () => {
  beforeEach(() => useDataMock.mockReset());

  it('shows resident contribution balances in TND without management tabs', () => {
    const markup = renderPage('RESIDENT', [{
      id: 'c-1', unitNumber: '101', ownerName: 'Legal Owner', totalDue: 100,
      amountPaid: 40, remainingBalance: 60, status: 'PARTIALLY_PAID', dueDate: '2027-01-01',
    }]);

    expect(markup).toContain('TND 100.00');
    expect(markup).toContain('TND 40.00');
    expect(markup).toContain('TND 60.00');
    expect(markup).toContain('Partially Paid');
    expect(markup).not.toContain('Building Expenses &amp; Allocations');
    expect(markup).not.toContain('Add Building Expense');
    expect(markup).not.toContain('Record Payment');
    expect(markup).toContain('Rent');
    expect(markup).toContain('Water &amp; Electricity');
  });

  it('renders the unpaid and overdue status labels', () => {
    const markup = renderPage('RESIDENT', [
      { id: 'c-unpaid', unitNumber: '101', totalDue: 25, amountPaid: 0, remainingBalance: 25, status: 'UNPAID' },
      { id: 'c-overdue', unitNumber: '102', totalDue: 30, amountPaid: 0, remainingBalance: 30, status: 'OVERDUE' },
    ]);
    expect(markup).toContain('Unpaid');
    expect(markup).toContain('Overdue');
  });

  it('shows the loading state while financial records are requested', () => {
    const markup = renderPage('OWNER', [], { loading: true });
    expect(markup).toContain('Loading building financial records');
  });

  it('shows the backend financial loading error instead of an empty ledger', () => {
    const markup = renderPage('OWNER', [], { errors: ['payments could not be loaded'] });
    expect(markup).toContain('payments could not be loaded');
    expect(markup).toContain('Retry');
    expect(markup).not.toContain('No payment records are available');
  });
});
