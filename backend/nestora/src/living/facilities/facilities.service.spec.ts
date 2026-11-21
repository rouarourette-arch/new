import { FacilitiesService } from './facilities.service.js';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('FacilitiesService', () => {
  let service: FacilitiesService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      facility: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      facilityReservation: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      equipmentInspection: {
        create: vi.fn(),
      },
      facilityIssue: {
        create: vi.fn(),
      },
    };
    service = new FacilitiesService(mockPrisma);
  });

  it('creates a facility', async () => {
    mockPrisma.facility.create.mockResolvedValue({
      id: 'fac-1',
      name: 'Kitchen',
      location: 'Ground Floor',
    });

    const res = await service.create('ws-1', {
      name: 'Kitchen',
      location: 'Ground Floor',
    });

    expect(mockPrisma.facility.create).toHaveBeenCalled();
    expect(res.name).toBe('Kitchen');
  });

  it('creates a facility reservation when no conflict exists', async () => {
    mockPrisma.facility.findFirst.mockResolvedValue({ id: 'fac-1', householdId: 'ws-1' });
    mockPrisma.facilityReservation.findFirst.mockResolvedValue(null); // No conflict
    mockPrisma.facilityReservation.create.mockResolvedValue({
      id: 'res-1',
      facilityId: 'fac-1',
      title: 'Baking',
      status: 'CONFIRMED',
    });

    const res = await service.createReservation('ws-1', 'fac-1', 'u-1', {
      title: 'Baking',
      startTime: '2026-12-01T14:00:00Z',
      endTime: '2026-12-01T16:00:00Z',
    });

    expect(mockPrisma.facilityReservation.create).toHaveBeenCalled();
    expect(res.status).toBe('CONFIRMED');
  });

  it('rejects reservation with BadRequestException when times conflict', async () => {
    mockPrisma.facility.findFirst.mockResolvedValue({ id: 'fac-1', householdId: 'ws-1' });
    mockPrisma.facilityReservation.findFirst.mockResolvedValue({
      id: 'res-existing',
      startTime: new Date('2026-12-01T13:00:00Z'),
      endTime: new Date('2026-12-01T15:00:00Z'),
    });

    await expect(
      service.createReservation('ws-1', 'fac-1', 'u-2', {
        title: 'Conflict Test',
        startTime: '2026-12-01T14:00:00Z',
        endTime: '2026-12-01T16:00:00Z',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects reservation where end time is before start time', async () => {
    mockPrisma.facility.findFirst.mockResolvedValue({ id: 'fac-1', householdId: 'ws-1' });

    await expect(
      service.createReservation('ws-1', 'fac-1', 'u-1', {
        title: 'Invalid times',
        startTime: '2026-12-01T16:00:00Z',
        endTime: '2026-12-01T14:00:00Z',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('records an equipment inspection', async () => {
    mockPrisma.facility.findFirst.mockResolvedValue({ id: 'fac-1', householdId: 'ws-1' });
    mockPrisma.equipmentInspection.create.mockResolvedValue({
      id: 'insp-1',
      status: 'PASSED',
      facilityId: 'fac-1',
    });

    const res = await service.recordInspection('ws-1', 'fac-1', 'u-1', {
      status: 'PASSED',
      notes: 'Clean and functional',
    });

    expect(mockPrisma.equipmentInspection.create).toHaveBeenCalled();
    expect(res.status).toBe('PASSED');
  });

  it('reports a facility issue', async () => {
    mockPrisma.facility.findFirst.mockResolvedValue({ id: 'fac-1', householdId: 'ws-1' });
    mockPrisma.facilityIssue.create.mockResolvedValue({
      id: 'iss-1',
      title: 'Broken Knob',
      status: 'REPORTED',
    });

    const res = await service.reportIssue('ws-1', 'fac-1', 'u-1', {
      title: 'Broken Knob',
      description: 'Stove knob is loose',
    });

    expect(mockPrisma.facilityIssue.create).toHaveBeenCalled();
    expect(res.title).toBe('Broken Knob');
  });
});
