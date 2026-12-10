import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { HouseholdMaintenanceService } from './household-maintenance.service.js';

describe('HouseholdMaintenanceService dispatch workflow', () => {
  let service: HouseholdMaintenanceService;
  let prisma: any;
  const request = (overrides: Record<string, unknown> = {}) => ({ id: 'request-1', householdId: 'living-1', status: 'SUBMITTED', resolvedAt: null, providerAssignmentId: null, ...overrides });

  beforeEach(() => {
    prisma = {
      $transaction: vi.fn(async (callback) => callback(prisma)),
      membership: { findUnique: vi.fn().mockResolvedValue({ status: 'ACTIVE', role: { name: 'ROOMMATE' } }) },
      householdMaintenance: { create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn(), delete: vi.fn() },
      providerAssignment: { findFirst: vi.fn() },
      auditLog: { create: vi.fn() },
    };
    service = new HouseholdMaintenanceService(prisma);
  });

  it('allows a ROOMMATE to submit a request and persists it in the selected household', async () => {
    prisma.householdMaintenance.create.mockResolvedValue(request());
    await service.create('living-1', 'roommate-1', { title: 'Leaking sink', category: 'Plumbing', urgency: 'Medium', room: 'Bath', description: 'Slow drip' });
    expect(prisma.householdMaintenance.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ householdId: 'living-1', requestedById: 'roommate-1', status: 'SUBMITTED' }) }));
  });

  it('allows OWNER and ROOMMATE to view household statuses but scopes PROVIDER to approved assignments', async () => {
    prisma.householdMaintenance.findMany.mockResolvedValue([]);
    await service.findAll('living-1', 'roommate-1');
    expect(prisma.householdMaintenance.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: { householdId: 'living-1' } }));
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'PROVIDER' } });
    await service.findAll('living-1', 'provider-1');
    expect(prisma.householdMaintenance.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: { householdId: 'living-1', providerAssignment: { status: 'APPROVED', providerProfile: { userId: 'provider-1', isActive: true, user: { isActive: true } } } } }));
  });

  it('does not expose another provider’s request details', async () => {
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'PROVIDER' } });
    prisma.householdMaintenance.findFirst.mockResolvedValue(null);
    await expect(service.findOne('living-1', 'request-1', 'provider-2')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.householdMaintenance.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ providerAssignment: expect.objectContaining({ providerProfile: expect.objectContaining({ userId: 'provider-2' }) }) }) }));
  });

  it('prevents roommates and providers from editing, deleting, or confirming requests', async () => {
    await expect(service.update('living-1', 'request-1', { title: 'Changed' }, 'roommate-1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.delete('living-1', 'request-1', 'roommate-1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.confirmCompletion('living-1', 'request-1', 'roommate-1')).rejects.toBeInstanceOf(ForbiddenException);
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'PROVIDER' } });
    await expect(service.create('living-1', 'provider-1', { title: 'x', category: 'x', urgency: 'x', room: 'x', description: 'x' })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('prevents OWNER generic updates from bypassing the provider and confirmation transitions', async () => {
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } });
    await expect(service.update('living-1', 'request-1', { status: 'COMPLETED' }, 'owner-1')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.householdMaintenance.update).not.toHaveBeenCalled();
  });

  it('allows only the OWNER to assign or reassign an active approved provider in the same workspace', async () => {
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } });
    prisma.providerAssignment.findFirst.mockResolvedValue({ id: 'assignment-1' });
    prisma.householdMaintenance.findFirst.mockResolvedValue(request());
    prisma.householdMaintenance.update.mockResolvedValue(request({ providerAssignmentId: 'assignment-1' }));
    await service.assign('living-1', 'request-1', 'assignment-1', 'owner-1');
    expect(prisma.providerAssignment.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'assignment-1', workspaceId: 'living-1', status: 'APPROVED', providerProfile: { isActive: true, user: { isActive: true } } } }));
    expect(prisma.householdMaintenance.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'request-1' }, data: { providerAssignmentId: 'assignment-1' } }));
  });

  it('requires provider work to be done before OWNER confirmation and records completion', async () => {
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } });
    prisma.householdMaintenance.findFirst.mockResolvedValue(request({ status: 'IN_PROGRESS' }));
    await expect(service.confirmCompletion('living-1', 'request-1', 'owner-1')).rejects.toBeInstanceOf(BadRequestException);
    prisma.householdMaintenance.findFirst.mockResolvedValue(request({ status: 'AWAITING_OWNER_CONFIRMATION' }));
    prisma.householdMaintenance.update.mockResolvedValue(request({ status: 'COMPLETED' }));
    const completed = await service.confirmCompletion('living-1', 'request-1', 'owner-1');
    expect(completed.status).toBe('COMPLETED');
    expect(prisma.householdMaintenance.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'request-1' }, data: { status: 'COMPLETED' } }));
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'LIVING_SERVICE_REQUEST_CONFIRMED', userId: 'owner-1' }) }));
  });

  it('blocks request assignment through another household', async () => {
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } });
    prisma.providerAssignment.findFirst.mockResolvedValue(null);
    prisma.householdMaintenance.findFirst.mockResolvedValue(request());
    await expect(service.assign('living-1', 'request-1', 'foreign-assignment', 'owner-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.householdMaintenance.update).not.toHaveBeenCalled();
  });
});
