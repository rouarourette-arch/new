import { beforeEach, describe, expect, it, vi } from 'vitest';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../services/apiClient', () => ({ apiClient: { get } }));

import { livingService } from '../services/livingService';

describe('household calendar events request', () => {
  beforeEach(() => vi.clearAllMocks());

  it('requests the existing workspace endpoint and treats an empty event list as valid', async () => {
    get.mockResolvedValue({ events: [] });

    await expect(livingService.getCalendarEvents('household-1')).resolves.toEqual([]);
    expect(get).toHaveBeenCalledWith(
      '/households/household-1/calendar-events',
      { params: undefined },
    );
  });

  it('preserves existing household event records returned by the endpoint', async () => {
    const event = {
      id: 'event-1',
      title: 'Shared dinner',
      startDate: '2026-12-12T18:00:00.000Z',
      endDate: '2026-12-12T20:00:00.000Z',
    };
    get.mockResolvedValue({ events: [event] });

    await expect(livingService.getCalendarEvents('household-1')).resolves.toEqual([event]);
  });
});
