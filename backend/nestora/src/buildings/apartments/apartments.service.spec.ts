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
        findUnique: vi.fn().mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } }),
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

  it.each(['OWNER', 'MANAGER'])('%s can access apartment service data', async (role) => {
    mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: role } });
    mockPrisma.apartment.findMany.mockResolvedValue([]);
    await expect(service.findAll('b-1', 'manager-1', role)).resolves.toEqual([]);
  });

  it.each(['RESIDENT', 'PROVIDER'])('%s is denied by apartment service authorization', async (role) => {
    mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: role } });
    await expect(service.findAll('b-1', 'member-1', role)).rejects.toThrow('Only building owners and managers');
    expect(mockPrisma.apartment.findMany).not.toHaveBeenCalled();
  });

  it('persists monthly rent independently from monthly dues', async () => {
    mockPrisma.apartment.findFirst.mockResolvedValue(null);
    mockPrisma.apartment.create.mockImplementation(async ({ data }: any) => ({ id: 'apt-rent', ...data }));
    await service.create('b-1', 'owner-1', { number: 'R1', floor: 1, area: 80, monthlyRent: 725.5 });
    expect(mockPrisma.apartment.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ monthlyRent: new Prisma.Decimal('725.50') }),
    }));
    mockPrisma.apartment.findFirst.mockResolvedValue({ id: 'apt-rent', number: 'R1', monthlyRent: new Prisma.Decimal('725.50') });
    mockPrisma.apartment.update.mockResolvedValue({ id: 'apt-rent', monthlyRent: new Prisma.Decimal('800.25') });
    await service.update('b-1', 'apt-rent', 'owner-1', { monthlyRent: 800.25 });
    expect(mockPrisma.apartment.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ monthlyRent: new Prisma.Decimal('800.25') }),
    }));

    mockPrisma.apartment.findMany.mockResolvedValue([{
      id: 'apt-rent', number: 'R1', floor: 1, area: new Prisma.Decimal('80'), description: null,
      monthlyRent: new Prisma.Decimal('725.50'), ownerships: [], residencies: [],
      contributions: [{ amount: new Prisma.Decimal('120'), expense: { billingMonth: '2026-12', expenseDate: new Date('2026-12-01T00:00:00.000Z') } }], _count: { contributions: 0, maintenanceRequests: 0 },
    }]);
    const [unit] = await service.findAll('b-1', 'owner-1', 'OWNER');
    expect(unit.monthlyRent?.toString()).toBe('725.5');
    expect(unit.currentMonthlyDues?.toString()).toBe('120');
  });

  it('limits rent visibility to managers, owners, and residents of their own apartment', async () => {
    const base = {
      id: 'apt-1', number: '1', floor: 1, area: new Prisma.Decimal('80'), description: null,
      monthlyRent: new Prisma.Decimal('500'), ownerships: [], contributions: [],
      _count: { contributions: 0, maintenanceRequests: 0 },
    };
    mockPrisma.apartment.findMany.mockImplementation(async () => [
      { ...base, residencies: [{ user: { id: 'resident-1' }, id: 'res-1', isPrimary: true, startDate: new Date() }] },
      { ...base, id: 'apt-2', residencies: [] },
    ]);
    const residentUnits = await service.findAll('b-1', 'resident-1', 'RESIDENT');
    expect(residentUnits.map((unit) => unit.monthlyRent?.toString() ?? null)).toEqual(['500', null]);
    const providerUnits = await service.findAll('b-1', 'provider-1', 'PROVIDER');
    expect(providerUnits.every((unit) => unit.monthlyRent === null)).toBe(true);
    expect(providerUnits.every((unit) => unit.currentMonthlyDues === null)).toBe(true);
  });

  it('returns apartment rent and dues to its active resident, but strips private finances for providers', async () => {
    mockPrisma.apartment.findFirst.mockResolvedValue({
      id: 'apt-1', buildingId: 'b-1', monthlyRent: new Prisma.Decimal('700.00'), ownerships: [],
      residencies: [{ id: 'res-1', userId: 'resident-1', endDate: null }],
      contributions: [{ id: 'due-1', amount: new Prisma.Decimal('75.00') }],
    });
    const residentDetail = await service.findOne('b-1', 'apt-1', 'resident-1', 'RESIDENT');
    expect(residentDetail.monthlyRent.toString()).toBe('700');
    expect(residentDetail.contributions).toHaveLength(1);

    const providerDetail = await service.findOne('b-1', 'apt-1', 'provider-1', 'PROVIDER');
    expect(providerDetail).not.toHaveProperty('monthlyRent');
    expect(providerDetail).not.toHaveProperty('contributions');
  });

  it('throws ConflictException if apartment number already exists', async () => {
    mockPrisma.apartment.findFirst.mockResolvedValue({ id: 'existing-1', number: 'A101' });

    await expect(
      service.create('b-1', 'user-1', { number: 'A101', floor: 1, area: 90 }),
    ).rejects.toThrow(ConflictException);
  });

  it('projects monthly dues from persisted monthly contributions and leaves vacant apartments without dues', async () => {
    mockPrisma.apartment.findMany.mockResolvedValue([
      {
        id: 'apt-occupied',
        number: '101',
        floor: 1,
        area: new Prisma.Decimal('85.00'),
        description: null,
        ownerships: [{ id: 'own-1', user: { id: 'owner-1' }, startDate: new Date() }],
        residencies: [{ id: 'res-1', user: { id: 'resident-1' }, isPrimary: true, startDate: new Date() }],
        contributions: [{ amount: new Prisma.Decimal('135.00'), expense: { billingMonth: '2026-12', expenseDate: new Date('2026-12-01T00:00:00.000Z') } }],
        _count: { contributions: 1, maintenanceRequests: 0 },
      },
      {
        id: 'apt-vacant',
        number: '102',
        floor: 1,
        area: new Prisma.Decimal('85.00'),
        description: null,
        ownerships: [],
        residencies: [],
        contributions: [],
        _count: { contributions: 0, maintenanceRequests: 0 },
      },
    ]);

    const result = await service.findAll('b-1', 'manager-1', 'OWNER');

    expect(result[0].currentResidents[0].user.id).toBe('resident-1');
    expect(result[0].currentOwners[0].user.id).toBe('owner-1');
    expect(result[0].currentMonthlyDues?.toString()).toBe('135');
    expect(result[0].currentMonthlyDuesMonth).toBe('2026-12');
    expect(result[1].currentResidents).toEqual([]);
    expect(result[1].currentOwners).toEqual([]);
    expect(result[1].currentMonthlyDues).toBeNull();
    expect(result[1].currentMonthlyDuesMonth).toBeNull();
    expect(mockPrisma.apartment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ include: expect.objectContaining({ contributions: expect.any(Object) }) }),
    );
  });

  it('assigns ownership only to active workspace members', async () => {
    mockPrisma.membership.findFirst.mockResolvedValue(null);

    await expect(
      service.assignOwnership('b-1', 'apt-1', 'admin-1', {
        userId: 'outsider-1',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('assigns title deed owners without ownership shares and retains ownership history', async () => {
    mockPrisma.membership.findFirst.mockResolvedValue({ id: 'm-1', status: 'ACTIVE' });
    mockPrisma.$queryRaw.mockResolvedValue([{ id: 'apt-1' }]);
    mockPrisma.apartmentOwnership.create.mockResolvedValue({
      id: 'own-1',
      apartmentId: 'apt-1',
      userId: 'user-1',
    });

    const result = await service.assignOwnership('b-1', 'apt-1', 'admin-1', {
      userId: 'user-1',
    });

    expect(result.id).toBe('own-1');
    expect(mockPrisma.$queryRaw).toHaveBeenCalled();
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'APARTMENT_OWNERSHIP_ASSIGNED' }),
      }),
    );
  });

  it('allows title deed co-owners without ownership share calculations', async () => {
    mockPrisma.membership.findFirst.mockResolvedValue({ id: 'm-2', status: 'ACTIVE' });
    mockPrisma.$queryRaw.mockResolvedValue([{ id: 'apt-1' }]);
    mockPrisma.apartmentOwnership.create.mockResolvedValue({
      id: 'own-2',
      apartmentId: 'apt-1',
      userId: 'user-2',
    });

    const result = await service.assignOwnership('b-1', 'apt-1', 'admin-1', {
      userId: 'user-2',
    });

    expect(result.id).toBe('own-2');
  });

  it('allows ownership transfers to append a new historical owner record', async () => {
    mockPrisma.membership.findFirst.mockResolvedValue({ id: 'm-4', status: 'ACTIVE' });
    mockPrisma.$queryRaw.mockResolvedValue([{ id: 'apt-1' }]);
    mockPrisma.apartmentOwnership.create.mockResolvedValue({
      id: 'own-new',
      apartmentId: 'apt-1',
      userId: 'user-4',
    });

    const result = await service.assignOwnership('b-1', 'apt-1', 'admin-1', {
      userId: 'user-4',
    });

    expect(result.id).toBe('own-new');
  });

  it('updates or terminates an ownership record safely', async () => {
    mockPrisma.$queryRaw.mockResolvedValue([{ id: 'apt-1' }]);
    mockPrisma.apartmentOwnership.findFirst.mockResolvedValue({
      id: 'own-1',
      apartmentId: 'apt-1',
      endDate: null,
    });
    mockPrisma.apartmentOwnership.update.mockResolvedValue({
      id: 'own-1',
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

  it('ends a residency assignment and records an audit log', async () => {
    mockPrisma.apartment.findFirst.mockResolvedValue({ id: 'apt-1', buildingId: 'b-1' });
    mockPrisma.residency = {
      findFirst: vi.fn().mockResolvedValue({ id: 'res-1', apartmentId: 'apt-1', endDate: null }),
      update: vi.fn().mockResolvedValue({
        id: 'res-1',
        isPrimary: true,
        endDate: new Date('2026-12-02T00:00:00.000Z'),
      }),
    };

    const result = await service.updateResidency('b-1', 'apt-1', 'res-1', 'admin-1', {
      endDate: '2026-12-02T00:00:00.000Z',
    });

    expect(result.endDate).toBeDefined();
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'APARTMENT_RESIDENCY_UPDATED', entityId: 'res-1' }),
      }),
    );
  });

  it('rejects assigning a PROVIDER as a resident', async () => {
    mockPrisma.apartment.findFirst.mockResolvedValue({ id: 'apt-1', buildingId: 'b-1' });
    mockPrisma.membership.findFirst.mockResolvedValue(null);

    await expect(
      service.assignResidency('b-1', 'apt-1', 'admin-1', { userId: 'provider-1', isPrimary: true }),
    ).rejects.toThrow(BadRequestException);
    expect(mockPrisma.membership.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          role: { name: { not: 'PROVIDER' } },
        }),
      }),
    );
  });
});
