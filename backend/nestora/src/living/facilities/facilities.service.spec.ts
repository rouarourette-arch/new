import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { FacilitiesService } from './facilities.service.js';

describe('FacilitiesService', () => {
  let service: FacilitiesService;
  let prisma: any;
  const household = (role = 'ROOMMATE') => ({ status: 'ACTIVE', role: { name: role }, workspace: { household: { workspaceId: 'ws-1' } } });
  const facility = (overrides: Record<string, unknown> = {}) => ({ id: 'fac-1', householdId: 'ws-1', name: 'Kitchen', location: 'Ground Floor', status: 'AVAILABLE', isActive: true, ...overrides });

  beforeEach(() => {
    prisma = {
      membership: { findUnique: vi.fn().mockResolvedValue(household()) },
      facility: { create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn().mockResolvedValue(facility()), update: vi.fn(), delete: vi.fn() },
      facilityReservation: { create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn().mockResolvedValue(null), update: vi.fn(), delete: vi.fn() },
      equipmentInspection: { create: vi.fn() },
      facilityIssue: { create: vi.fn() },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
    };
    service = new FacilitiesService(prisma);
  });

  it('allows household members to read only their active workspace facilities', async () => {
    prisma.facility.findMany.mockResolvedValue([]);
    await service.findAll('ws-1', 'roommate-1');
    expect(prisma.facility.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { householdId: 'ws-1', isActive: true } }));
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'PROVIDER' }, workspace: { household: { workspaceId: 'ws-1' } } });
    await expect(service.findAll('ws-1', 'provider-1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('restricts facility creation, editing, and archival to the OWNER', async () => {
    const dto = { name: 'Kitchen', location: 'Ground Floor' };
    await expect(service.create('ws-1', 'roommate-1', dto)).rejects.toBeInstanceOf(ForbiddenException);
    prisma.membership.findUnique.mockResolvedValue(household('OWNER'));
    prisma.facility.create.mockResolvedValue(facility());
    await service.create('ws-1', 'owner-1', dto);
    expect(prisma.facility.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ householdId: 'ws-1', name: 'Kitchen' }) }));

    prisma.membership.findUnique.mockResolvedValue(household());
    await expect(service.update('ws-1', 'fac-1', 'roommate-1', { name: 'New name' })).rejects.toBeInstanceOf(ForbiddenException);
    prisma.membership.findUnique.mockResolvedValue(household('OWNER'));
    await service.delete('ws-1', 'fac-1', 'owner-1');
    expect(prisma.facility.update).toHaveBeenCalledWith({ where: { id: 'fac-1' }, data: { isActive: false, status: 'UNAVAILABLE' } });
    expect(prisma.facility.delete).not.toHaveBeenCalled();
  });

  it('prevents cross-workspace facility reads and writes', async () => {
    prisma.facility.findFirst.mockResolvedValue(null);
    await expect(service.findOne('ws-1', 'foreign-facility', 'roommate-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.facility.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'foreign-facility', householdId: 'ws-1' } }));
  });

  it('creates facility reservations when times do not conflict and facility is available', async () => {
    prisma.facilityReservation.create.mockResolvedValue({ id: 'res-1', facilityId: 'fac-1', title: 'Baking', status: 'CONFIRMED' });
    const result = await service.createReservation('ws-1', 'fac-1', 'roommate-1', { title: 'Baking', startTime: '2026-12-10T14:00:00Z', endTime: '2026-12-10T16:00:00Z' });
    expect(prisma.facilityReservation.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ reserverId: 'roommate-1', status: 'CONFIRMED' }) }));
    expect(result.status).toBe('CONFIRMED');
  });

  it('rejects conflicting, invalid-time, and unavailable facility bookings', async () => {
    prisma.facilityReservation.findFirst.mockResolvedValue({ id: 'conflict' });
    await expect(service.createReservation('ws-1', 'fac-1', 'roommate-1', { title: 'Conflict', startTime: '2026-12-10T14:00:00Z', endTime: '2026-12-10T16:00:00Z' })).rejects.toBeInstanceOf(BadRequestException);
    prisma.facilityReservation.findFirst.mockResolvedValue(null);
    await expect(service.createReservation('ws-1', 'fac-1', 'roommate-1', { title: 'Invalid', startTime: '2026-12-10T16:00:00Z', endTime: '2026-12-10T14:00:00Z' })).rejects.toBeInstanceOf(BadRequestException);
    prisma.facility.findFirst.mockResolvedValue(facility({ isActive: false }));
    await expect(service.createReservation('ws-1', 'fac-1', 'roommate-1', { title: 'Unavailable', startTime: '2026-12-10T14:00:00Z', endTime: '2026-12-10T16:00:00Z' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('allows ROOMMATEs to report issues and record valid inspections', async () => {
    prisma.equipmentInspection.create.mockResolvedValue({ id: 'inspection-1', status: 'PASSED', facilityId: 'fac-1' });
    await service.recordInspection('ws-1', 'fac-1', 'roommate-1', { status: 'PASSED', notes: 'Clean and functional' });
    expect(prisma.equipmentInspection.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ facilityId: 'fac-1', inspectorId: 'roommate-1', status: 'PASSED' }) }));
    prisma.facilityIssue.create.mockResolvedValue({ id: 'issue-1', title: 'Broken knob', status: 'REPORTED' });
    await service.reportIssue('ws-1', 'fac-1', 'roommate-1', { title: 'Broken knob', description: 'Stove knob is loose' });
    expect(prisma.facilityIssue.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ facilityId: 'fac-1', reporterId: 'roommate-1' }) }));
  });

  it('allows users to update or cancel only their reservations while OWNER can manage all', async () => {
    prisma.facilityReservation.findFirst.mockResolvedValue({ id: 'res-1', reserverId: 'roommate-2', status: 'CONFIRMED', startTime: new Date('2026-12-10T14:00:00Z'), endTime: new Date('2026-12-10T16:00:00Z') });
    await expect(service.deleteReservation('ws-1', 'fac-1', 'res-1', 'roommate-1')).rejects.toBeInstanceOf(ForbiddenException);
    prisma.membership.findUnique.mockResolvedValue(household('OWNER'));
    prisma.facilityReservation.update.mockResolvedValue({ id: 'res-1', status: 'CANCELLED' });
    await service.deleteReservation('ws-1', 'fac-1', 'res-1', 'owner-1');
    expect(prisma.facilityReservation.update).toHaveBeenCalledWith({ where: { id: 'res-1' }, data: { status: 'CANCELLED' } });
  });
});
