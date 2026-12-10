import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }));
vi.mock('../services/apiClient', () => ({ apiClient: { get: getMock } }));

import { buildingsService } from '../services/buildingsService';

describe('buildingsService.getPayments', () => {
  beforeEach(() => getMock.mockReset());

  it('maps payment records when the optional recordedBy relation is not in the response', async () => {
    getMock.mockResolvedValue({
      payments: [{
        id: 'payment-existing',
        amount: '35.50',
        paymentDate: '2026-12-01T00:00:00.000Z',
        method: 'CASH',
        proofUrl: null,
        contributionId: 'contribution-1',
        contribution: {
          apartment: { number: '101' },
          expense: { title: 'December rent', category: 'RENT' },
        },
      }],
    });

    await expect(buildingsService.getPayments('building-1')).resolves.toEqual([{
      id: 'payment-existing',
      amount: 35.5,
      paymentDate: '2026-12-01',
      method: 'CASH',
      proofUrl: null,
      contributionId: 'contribution-1',
      apartmentNumber: '101',
      expenseTitle: 'December rent',
      category: 'RENT',
      payerName: null,
    }]);
    expect(getMock).toHaveBeenCalledWith('/buildings/building-1/payments');
  });
});
