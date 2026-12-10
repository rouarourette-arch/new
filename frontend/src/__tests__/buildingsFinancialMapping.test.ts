import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getMock, postMock, patchMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
  patchMock: vi.fn(),
}));
vi.mock('../services/apiClient', () => ({
  apiClient: { get: getMock, post: postMock, patch: patchMock },
}));

import { buildingsService } from '../services/buildingsService';

describe('building financial API response mapping', () => {
  beforeEach(() => {
    getMock.mockReset();
    postMock.mockReset();
    patchMock.mockReset();
  });

  it('records shared operating costs without allocating contributions until month finalization', async () => {
    postMock.mockResolvedValue({
      expense: {
        id: 'expense-1', title: 'Lift repair', amount: '90.00', category: 'REPAIRS',
        expenseDate: '2026-12-01T00:00:00.000Z', status: 'ALLOCATED',
        contributions: [],
      },
    });

    const expense = await buildingsService.createExpense('building-1', {
      title: 'Lift repair', amount: 90, category: 'REPAIRS', expenseDate: '2026-12-01',
    });

    expect(expense.buildingId).toBe('building-1');
    expect(expense.totalCollected).toBe(0);
    expect(expense.contributions).toEqual([]);
    expect(postMock).toHaveBeenCalledWith('/buildings/building-1/expenses', expect.objectContaining({ category: 'REPAIRS' }));
    expect(getMock).not.toHaveBeenCalled();
  });

  it('maps the persisted monthly dues amount and billing month returned for apartment rows', async () => {
    getMock.mockResolvedValue({ apartments: [{
      id: 'apt-1', buildingId: 'building-1', number: '101', floor: 1, area: '85.00',
      currentResidents: [{ user: { id: 'resident-1', fullName: 'Resident One' } }],
      currentOwners: [], currentMonthlyDues: '250.00', currentMonthlyDuesMonth: '2026-03', monthlyRent: null,
    }] });
    const units = await buildingsService.getUnits('building-1');
    expect(units[0]).toMatchObject({ currentMonthlyDues: 250, currentMonthlyDuesMonth: '2026-03' });
    expect(getMock).toHaveBeenCalledWith('/buildings/building-1/apartments');
  });

  it('maps the updated expense allocation response and keeps API failures visible', async () => {
    patchMock.mockResolvedValue({ expense: {
      id: 'expense-1', title: 'Lift repair revised', amount: '100.00', category: 'REPAIRS',
      expenseDate: '2026-12-01T00:00:00.000Z', status: 'ALLOCATED',
      contributions: [{
        id: 'allocation-1', apartmentId: 'apartment-1', amount: '100.00',
        paidAmount: '0.00', remainingAmount: '100.00', status: 'UNPAID',
        apartment: { id: 'apartment-1', number: '101', floor: 1 },
      }],
    } });
    await expect(buildingsService.updateExpense('building-1', 'expense-1', { amount: 100 })).resolves.toMatchObject({
      amount: 100,
      contributions: [{ id: 'allocation-1', totalDue: 100, remainingBalance: 100 }],
    });

    patchMock.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(buildingsService.updateExpense('building-1', 'expense-1', { amount: 125 })).rejects.toThrow('database unavailable');
  });

  it('accepts the payment write response shape so the shared state can update without a follow-up read', async () => {
    postMock.mockResolvedValue({
      payment: { id: 'payment-1', amount: '20.00', paymentDate: '2026-12-02T00:00:00.000Z', method: 'CASH', contributionId: 'allocation-1' },
      contribution: { id: 'allocation-1', apartmentId: 'apartment-1', amount: '45.00', paidAmount: '20.00', remainingAmount: '25.00', status: 'PARTIALLY_PAID' },
    });

    const result = await buildingsService.recordPayment('building-1', 'allocation-1', { amount: 20, method: 'CASH' });
    expect(result).toMatchObject({
      payment: { id: 'payment-1', amount: '20.00' },
      contribution: { id: 'allocation-1', paidAmount: '20.00', remainingAmount: '25.00' },
    });
    expect(getMock).not.toHaveBeenCalled();
  });
});
