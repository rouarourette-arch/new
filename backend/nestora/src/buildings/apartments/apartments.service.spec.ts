import { ApartmentsService } from './apartments.service.js';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';

describe('ApartmentsService', () => {
  let service: ApartmentsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      apartment: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      apartmentOwnership: {
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      residency: {
        create: vi.fn(),
      },
      membership: {
        findFirst: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
      $queryRaw: vi.fn().mockResolvedValue([{ id: 'apt-1' }]),
      $transaction: vi.fn(async (cb) => cb(mockPrisma)),
    };

    service = new ApartmentsService(mockPrisma);
  });

  it('creates an apartment unit successfully', async () => {
    mockPrisma.apartment.findFirst.mockResolvedValue(null);
    mockPrisma.apartment.create.mockResolvedValue({
      id: 'apt-1',
      number: 'A101',
      floor: 1,
      area: new Prisma.Decimal('85.50'),
      buildingId: 'b-1',
    });

    const result = await service.create('b-1', 'user-1', {
      number: 'a101',
      floor: 1,
      area: 85.5,
      description: 'Corner unit',
    });

    expect(result.number).toBe('A101');
    expect(mockPrisma.apartment.create).toHaveBeenCalled();
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'APARTMENT_CREATED' }),
      }),
    );
  });

  it('throws ConflictException if apartment number already exists', async () => {
    mockPrisma.apartment.findFirst.mockResolvedValue({ id: 'existing-1', number: 'A101' });

    await expect(
      service.create('b-1', 'user-1', { number: 'A101', floor: 1, area: 90 }),
    ).rejects.toThrow(ConflictException);
  });

  it('assigns ownership only to active workspace members', async () => {
    mockPrisma.membership.findFirst.mockResolvedValue(null);

    await expect(
      service.assignOwnership('b-1', 'apt-1', 'admin-1', {
        userId: 'outsider-1',
        ownershipPercentage: 100,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('assigns a valid single owner (100%)', async () => {
    mockPrisma.membership.findFirst.mockResolvedValue({ id: 'm-1', status: 'ACTIVE' });
    mockPrisma.$queryRaw.mockResolvedValue([{ id: 'apt-1' }]);
    mockPrisma.apartmentOwnership.findMany.mockResolvedValue([]); // no active ownerships
    mockPrisma.apartmentOwnership.create.mockResolvedValue({
      id: 'own-1',
      apartmentId: 'apt-1',
      userId: 'user-1',
      ownershipPercentage: new Prisma.Decimal('100.00'),
    });

    const result = await service.assignOwnership('b-1', 'apt-1', 'admin-1', {
      userId: 'user-1',
      ownershipPercentage: 100,
    });

    expect(result.id).toBe('own-1');
    expect(mockPrisma.$queryRaw).toHaveBeenCalled();
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'APARTMENT_OWNERSHIP_ASSIGNED' }),
      }),
    );
  });

  it('supports multiple owners whose total is exactly 100%', async () => {
    mockPrisma.membership.findFirst.mockResolvedValue({ id: 'm-2', status: 'ACTIVE' });
    mockPrisma.$queryRaw.mockResolvedValue([{ id: 'apt-1' }]);
    // Existing active owner has 60%
    mockPrisma.apartmentOwnership.findMany.mockResolvedValue([
      { id: 'own-1', ownershipPercentage: new Prisma.Decimal('60.00'), endDate: null },
    ]);
    mockPrisma.apartmentOwnership.create.mockResolvedValue({
      id: 'own-2',
      apartmentId: 'apt-1',
      userId: 'user-2',
      ownershipPercentage: new Prisma.Decimal('40.00'),
    });

    const result = await service.assignOwnership('b-1', 'apt-1', 'admin-1', {
      userId: 'user-2',
      ownershipPercentage: 40,
    });

    expect(result.id).toBe('own-2');
  });

  it('rejects an assignment that would exceed 100% active ownership', async () => {
    mockPrisma.membership.findFirst.mockResolvedValue({ id: 'm-3', status: 'ACTIVE' });
    mockPrisma.$queryRaw.mockResolvedValue([{ id: 'apt-1' }]);
    // Existing active owner has 60%
    mockPrisma.apartmentOwnership.findMany.mockResolvedValue([
      { id: 'own-1', ownershipPercentage: new Prisma.Decimal('60.00'), endDate: null },
    ]);

    // Attempting to add 50% (total = 110%)
    await expect(
      service.assignOwnership('b-1', 'apt-1', 'admin-1', {
        userId: 'user-3',
        ownershipPercentage: 50,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('does not count historical ownership records toward the active total', async () => {
    mockPrisma.membership.findFirst.mockResolvedValue({ id: 'm-4', status: 'ACTIVE' });
    mockPrisma.$queryRaw.mockResolvedValue([{ id: 'apt-1' }]);
    // Prisma query filters { endDate: null }, so historical (endDate !== null) returns empty list
    mockPrisma.apartmentOwnership.findMany.mockResolvedValue([]);
    mockPrisma.apartmentOwnership.create.mockResolvedValue({
      id: 'own-new',
      apartmentId: 'apt-1',
      userId: 'user-4',
      ownershipPercentage: new Prisma.Decimal('100.00'),
    });

    const result = await service.assignOwnership('b-1', 'apt-1', 'admin-1', {
      userId: 'user-4',
      ownershipPercentage: 100,
    });

    expect(result.id).toBe('own-new');
  });

  it('updates or terminates an ownership record safely', async () => {
    mockPrisma.$queryRaw.mockResolvedValue([{ id: 'apt-1' }]);
    mockPrisma.apartmentOwnership.findFirst.mockResolvedValue({
      id: 'own-1',
      apartmentId: 'apt-1',
      ownershipPercentage: new Prisma.Decimal('100.00'),
      endDate: null,
    });
    mockPrisma.apartmentOwnership.update.mockResolvedValue({
      id: 'own-1',
      ownershipPercentage: new Prisma.Decimal('100.00'),
      endDate: new Date('2026-03-01'),
    });

    const result = await service.updateOwnership('b-1', 'apt-1', 'own-1', 'admin-1', {
      endDate: '2026-03-01',
    });

    expect(result.endDate).toBeDefined();
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'APARTMENT_OWNERSHIP_UPDATED' }),
      }),
    );
  });

  it('prevents deletion if apartment has associated financial contributions', async () => {
    mockPrisma.apartment.findFirst.mockResolvedValue({
      id: 'apt-1',
      _count: { contributions: 2, maintenanceRequests: 0 },
    });

    await expect(service.delete('b-1', 'apt-1', 'user-1')).rejects.toThrow(BadRequestException);
  });
});
