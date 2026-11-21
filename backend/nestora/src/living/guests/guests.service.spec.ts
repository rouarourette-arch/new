import { GuestsService } from './guests.service.js';
import { NotFoundException } from '@nestjs/common';

describe('GuestsService', () => {
  let service: GuestsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      guestEntry: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
    };
    service = new GuestsService(mockPrisma);
  });

  it('registers a new guest visit', async () => {
    const mockGuest = {
      id: 'g-1',
      householdId: 'ws-1',
      hostId: 'u-1',
      guestName: 'Charlie',
      status: 'EXPECTED',
    };
    mockPrisma.guestEntry.create.mockResolvedValue(mockGuest);

    const res = await service.create('ws-1', 'u-1', {
      guestName: 'Charlie',
      arrivalDate: '2026-12-01T10:00:00Z',
      departureDate: '2026-12-03T18:00:00Z',
      notes: 'Weekend visit',
    });

    expect(mockPrisma.guestEntry.create).toHaveBeenCalled();
    expect(res.guestName).toBe('Charlie');
  });

  it('updates guest status to CHECKED_IN', async () => {
    mockPrisma.guestEntry.findFirst.mockResolvedValue({ id: 'g-1', householdId: 'ws-1' });
    mockPrisma.guestEntry.update.mockResolvedValue({ id: 'g-1', status: 'CHECKED_IN' });

    const res = await service.update('ws-1', 'g-1', { status: 'CHECKED_IN' });
    expect(res.status).toBe('CHECKED_IN');
  });

  it('deletes guest entry', async () => {
    mockPrisma.guestEntry.findFirst.mockResolvedValue({ id: 'g-1', householdId: 'ws-1' });
    mockPrisma.guestEntry.delete.mockResolvedValue({});

    const res = await service.delete('ws-1', 'g-1');
    expect(res.success).toBe(true);
  });
});
