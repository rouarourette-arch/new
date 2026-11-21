import { HouseholdMaintenanceService } from './household-maintenance.service.js';
import { NotFoundException } from '@nestjs/common';

describe('HouseholdMaintenanceService', () => {
  let service: HouseholdMaintenanceService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      householdMaintenance: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
    };
    service = new HouseholdMaintenanceService(mockPrisma);
  });

  it('submits a new household maintenance ticket', async () => {
    const mockTicket = {
      id: 'hm-1',
      householdId: 'ws-1',
      requestedById: 'u-1',
      title: 'Leaking Sink',
      category: 'Plumbing',
      urgency: 'Medium',
      room: 'Bath',
      status: 'SUBMITTED',
    };
    mockPrisma.householdMaintenance.create.mockResolvedValue(mockTicket);

    const res = await service.create('ws-1', 'u-1', {
      title: 'Leaking Sink',
      category: 'Plumbing',
      urgency: 'Medium',
      room: 'Bath',
      description: 'Slow drip',
    });

    expect(mockPrisma.householdMaintenance.create).toHaveBeenCalled();
    expect(res.title).toBe('Leaking Sink');
  });

  it('updates ticket status to RESOLVED and records resolvedAt', async () => {
    mockPrisma.householdMaintenance.findFirst.mockResolvedValue({
      id: 'hm-1',
      householdId: 'ws-1',
      status: 'SUBMITTED',
      resolvedAt: null,
    });
    mockPrisma.householdMaintenance.update.mockResolvedValue({
      id: 'hm-1',
      status: 'RESOLVED',
      resolvedAt: new Date(),
    });

    const res = await service.update('ws-1', 'hm-1', { status: 'RESOLVED' });
    expect(mockPrisma.householdMaintenance.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'RESOLVED',
          resolvedAt: expect.any(Date),
        }),
      }),
    );
    expect(res.status).toBe('RESOLVED');
  });

  it('deletes a household maintenance ticket', async () => {
    mockPrisma.householdMaintenance.findFirst.mockResolvedValue({ id: 'hm-1', householdId: 'ws-1' });
    mockPrisma.householdMaintenance.delete.mockResolvedValue({});

    const res = await service.delete('ws-1', 'hm-1');
    expect(res.success).toBe(true);
  });
});
