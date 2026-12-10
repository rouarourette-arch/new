import { ContributionsService } from './contributions.service.js';
import { Prisma } from '../../../../generated/prisma/client.js';

describe('monthly shared building dues', () => {
  let service: ContributionsService;
  let tx: any;
  let prisma: any;

  beforeEach(() => {
    tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ workspaceId: 'b-1' }]),
      buildingExpense: {
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn(),
        create: vi.fn().mockImplementation(async ({ data }: any) => ({ id: 'dues-1', ...data, contributions: data.contributions.create })),
      },
      contribution: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'contribution-1', amount: new Prisma.Decimal('75'), paidAmount: new Prisma.Decimal('25'), remainingAmount: new Prisma.Decimal('50'),
        }),
        update: vi.fn().mockImplementation(async ({ data }: any) => data),
        createMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      contributionAdjustment: { create: vi.fn().mockImplementation(async ({ data }: any) => ({ id: 'adjustment-1', ...data })) },
      residency: { findMany: vi.fn().mockResolvedValue([]) },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
    };
    prisma = {
      membership: { findUnique: vi.fn().mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } }) },
      buildingExpense: { findFirst: vi.fn() },
      $transaction: vi.fn(async (callback: any) => callback(tx)),
    };
    service = new ContributionsService(prisma);
  });

  it('equally allocates eligible shared expenses among apartments occupied during the month', async () => {
    tx.buildingExpense.findMany.mockResolvedValue([
      { amount: new Prisma.Decimal('600.01'), category: 'MAINTENANCE' },
      { amount: new Prisma.Decimal('80.00'), category: 'REPAIRS' },
      { amount: new Prisma.Decimal('40.00'), category: 'CLEANING' },
      { amount: new Prisma.Decimal('900.00'), category: 'RENT' },
      { amount: new Prisma.Decimal('50.00'), category: 'ELECTRICITY' },
    ]);
    tx.residency.findMany.mockResolvedValue([
      { apartmentId: 'apt-a', apartment: { number: '101' } },
      { apartmentId: 'apt-b', apartment: { number: '102' } },
      { apartmentId: 'apt-c', apartment: { number: '103' } },
      { apartmentId: 'apt-c', apartment: { number: '103' } },
    ]);

    const result = await service.generateMonthlyDues('b-1', 'owner-1', '2026-12');
    expect(result.generated).toBe(true);
    expect(tx.residency.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        startDate: { lt: new Date('2027-01-01T00:00:00.000Z') },
        OR: [{ endDate: null }, { endDate: { gte: new Date('2026-12-01T00:00:00.000Z') } }],
      }),
    }));
    const data = tx.buildingExpense.create.mock.calls[0][0].data;
    expect(data.amount.toString()).toBe('720.01');
    expect(data.contributions.create.map((row: any) => Number(row.amount))).toEqual([240.01, 240, 240]);
    expect(data.contributions.create.every((row: any) => row.dueDate.toISOString() === '2026-12-31T00:00:00.000Z')).toBe(true);
    expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'MONTHLY_DUES_GENERATED' }) }));
  });

  it('splits odd cents deterministically and de-duplicates owner occupied apartments', async () => {
    tx.buildingExpense.findMany.mockResolvedValue([{ amount: new Prisma.Decimal('100.00'), category: 'CLEANING' }]);
    tx.residency.findMany.mockResolvedValue([
      { apartmentId: 'apt-c', apartment: { number: 'C' } },
      { apartmentId: 'apt-b', apartment: { number: 'B' } },
      { apartmentId: 'apt-a', apartment: { number: 'A' } },
    ]);
    await service.generateMonthlyDues('b-1', 'manager-1', '2026-12');
    const rows = tx.buildingExpense.create.mock.calls[0][0].data.contributions.create;
    expect(rows.map((row: any) => Number(row.amount))).toEqual([33.34, 33.33, 33.33]);
  });

  it('does not divide or create records with no occupied apartments or no eligible expenses', async () => {
    tx.buildingExpense.findMany.mockResolvedValue([{ amount: new Prisma.Decimal('600'), category: 'MAINTENANCE' }]);
    const vacant = await service.generateMonthlyDues('b-1', 'owner-1', '2026-12');
    expect(vacant).toMatchObject({ generated: false, reason: 'no-occupied-apartments' });
    expect(tx.buildingExpense.create).not.toHaveBeenCalled();

    tx.residency.findMany.mockResolvedValue([{ apartmentId: 'apt-1', apartment: { number: '1' } }]);
    tx.buildingExpense.findMany.mockResolvedValue([{ amount: new Prisma.Decimal('500'), category: 'RENT' }]);
    const noSharedCosts = await service.generateMonthlyDues('b-1', 'owner-1', '2026-12');
    expect(noSharedCosts).toMatchObject({ generated: false, reason: 'no-eligible-expenses' });
    expect(tx.buildingExpense.create).not.toHaveBeenCalled();
  });

  it('calculates each billing month independently using that month’s eligible expenses', async () => {
    tx.buildingExpense.findMany
      .mockResolvedValueOnce([{ amount: new Prisma.Decimal('600'), category: 'MAINTENANCE' }])
      .mockResolvedValueOnce([{ amount: new Prisma.Decimal('800'), category: 'CLEANING' }]);
    tx.residency.findMany.mockResolvedValue([
      { apartmentId: 'apt-1', apartment: { number: '1' } },
      { apartmentId: 'apt-2', apartment: { number: '2' } },
    ]);
    const december = await service.generateMonthlyDues('b-1', 'owner-1', '2026-12');
    const january = await service.generateMonthlyDues('b-1', 'owner-1', '2027-01');
    expect(december.generated).toBe(true);
    expect(january.generated).toBe(true);
    expect(tx.buildingExpense.create.mock.calls.map((call: any[]) => call[0].data.billingMonth)).toEqual(['2026-12', '2027-01']);
    expect(tx.buildingExpense.create.mock.calls.map((call: any[]) => call[0].data.contributions.create.map((row: any) => Number(row.amount)))).toEqual([[300, 300], [400, 400]]);
  });

  it('does not create dues over legacy per-expense allocations', async () => {
    tx.buildingExpense.findMany.mockResolvedValue([{ amount: new Prisma.Decimal('600'), category: 'MAINTENANCE', contributions: [{ id: 'old-contribution' }] }]);
    tx.residency.findMany.mockResolvedValue([{ apartmentId: 'apt-1', apartment: { number: '1' } }]);
    const result = await service.generateMonthlyDues('b-1', 'owner-1', '2026-12');
    expect(result).toMatchObject({ generated: false, reason: 'legacy-expense-allocations' });
    expect(tx.buildingExpense.create).not.toHaveBeenCalled();
  });

  it('adds every newly eligible apartment to a partial legacy dues batch and preserves existing rows', async () => {
    const historical = {
      id: 'dues-old', category: 'Monthly Dues', billingMonth: null,
      expenseDate: new Date('2026-12-01T00:00:00.000Z'), amount: new Prisma.Decimal('285.00'),
      contributions: [
        { id: 'due-101', apartmentId: 'apt-101', paidAmount: new Prisma.Decimal('135'), remainingAmount: new Prisma.Decimal('0') },
        { id: 'due-201', apartmentId: 'apt-201', paidAmount: new Prisma.Decimal('150'), remainingAmount: new Prisma.Decimal('0') },
      ],
    };
    const alreadyAllocated = [
      { id: 'maintenance', category: 'Maintenance', amount: new Prisma.Decimal('400'), contributions: [{ id: 'old-101', apartmentId: 'apt-101' }, { id: 'old-201', apartmentId: 'apt-201' }] },
      { id: 'cleaning', category: 'Cleaning', amount: new Prisma.Decimal('160'), contributions: [{ id: 'old-clean-101', apartmentId: 'apt-101' }, { id: 'old-clean-201', apartmentId: 'apt-201' }] },
      historical,
    ];
    tx.buildingExpense.findMany.mockResolvedValue(alreadyAllocated);
    tx.buildingExpense.create.mockImplementation(async ({ data }: any) => {
      const additional = { id: 'dues-additional', ...data, contributions: data.contributions.create };
      alreadyAllocated.push(additional);
      return additional;
    });
    tx.residency.findMany.mockResolvedValue([
      { apartmentId: 'apt-101', apartment: { number: '101' } },
      { apartmentId: 'apt-102', apartment: { number: '102' } },
      { apartmentId: 'apt-103', apartment: { number: '103' } },
      { apartmentId: 'apt-104', apartment: { number: '104' } },
      { apartmentId: 'apt-201', apartment: { number: '201' } },
      { apartmentId: 'apt-202', apartment: { number: '202' } },
      // Owner-occupied and occupied for only one day still count.
      { apartmentId: 'apt-203', apartment: { number: '203' } },
    ]);

    const result = await service.generateMonthlyDues('b-1', 'owner-1', '2026-12');
    expect(result).toMatchObject({
      generated: true, extended: true, month: '2026-12', apartmentCount: 5,
      totalEligibleApartmentCount: 7, previouslyProcessedApartmentCount: 2, newlyProcessedApartmentCount: 5,
    });
    const supplemental = tx.buildingExpense.create.mock.calls[0][0].data;
    expect(supplemental).toMatchObject({ category: 'MONTHLY DUES', billingMonth: '2026-12' });
    expect(supplemental.amount.toString()).toBe('400');
    expect(supplemental.contributions.create.map((row: any) => row.apartmentId)).toEqual(['apt-102', 'apt-103', 'apt-104', 'apt-202', 'apt-203']);
    expect(supplemental.contributions.create.map((row: any) => Number(row.amount))).toEqual([80, 80, 80, 80, 80]);
    expect(historical.contributions[0]).toMatchObject({ id: 'due-101', paidAmount: new Prisma.Decimal('135'), remainingAmount: new Prisma.Decimal('0') });
    expect(historical.contributions[1]).toMatchObject({ id: 'due-201', paidAmount: new Prisma.Decimal('150'), remainingAmount: new Prisma.Decimal('0') });
    expect(tx.contribution.update).not.toHaveBeenCalled();
    expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'MONTHLY_DUES_APARTMENTS_ADDED' }) }));

    const retry = await service.generateMonthlyDues('b-1', 'owner-1', '2026-12');
    expect(retry).toMatchObject({ generated: false, reason: 'already-generated', totalEligibleApartmentCount: 7 });
    expect(tx.buildingExpense.create).toHaveBeenCalledTimes(1);
    expect(tx.contribution.createMany).not.toHaveBeenCalled();
  });

  it('does not duplicate or overwrite a fully processed finalized month', async () => {
    const historical = {
      id: 'dues-old', category: 'MONTHLY DUES', billingMonth: '2026-12',
      expenseDate: new Date('2026-12-01T00:00:00.000Z'), amount: new Prisma.Decimal('75'),
      contributions: [{ id: 'due-1', apartmentId: 'apt-1', paidAmount: new Prisma.Decimal('75'), remainingAmount: new Prisma.Decimal('0') }],
    };
    tx.buildingExpense.findMany.mockResolvedValue([historical]);
    tx.residency.findMany.mockResolvedValue([{ apartmentId: 'apt-1', apartment: { number: '101' } }]);
    const result = await service.generateMonthlyDues('b-1', 'owner-1', '2026-12');
    expect(result).toMatchObject({ generated: false, reason: 'already-generated', expense: historical, newlyProcessedApartmentCount: 0 });
    expect(tx.buildingExpense.create).not.toHaveBeenCalled();
    expect(tx.contribution.createMany).not.toHaveBeenCalled();
  });

  it('rejects provider generation and invalid month values', async () => {
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'PROVIDER' } });
    await expect(service.generateMonthlyDues('b-1', 'provider-1', '2026-12')).rejects.toThrow('Financial data is unavailable');
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } });
    await expect(service.generateMonthlyDues('b-1', 'owner-1', '2026-13')).rejects.toThrow('YYYY-MM');
  });

  it('generates separate monthly rent bills only for explicitly rented occupied apartments and is idempotent', async () => {
    tx.buildingExpense.findFirst.mockResolvedValue(null);
    tx.apartment = { findMany: vi.fn().mockResolvedValue([
      { id: 'apt-rent', number: '101', monthlyRent: new Prisma.Decimal('850.00') },
      { id: 'apt-no-rent', number: '102', monthlyRent: null },
    ]) };
    tx.buildingExpense.create.mockImplementation(async ({ data }: any) => ({ id: 'rent-1', ...data }));
    const result = await service.generateMonthlyRent('b-1', 'owner-1', '2026-12');
    expect(result).toMatchObject({ generated: true, apartmentCount: 1 });
    const data = tx.buildingExpense.create.mock.calls[0][0].data;
    expect(data.category).toBe('RENT');
    expect(data.billingMonth).toBe('2026-12');
    expect(data.amount.toString()).toBe('850');
    expect(data.contributions.create).toHaveLength(1);
    expect(data.contributions.create[0].apartmentId).toBe('apt-rent');
    expect(data.contributions.create[0].amount.toString()).toBe('850');
    expect(tx.$queryRaw).toHaveBeenCalled();
  });

  it('records explicit audited dues adjustments without changing paid amounts or payments', async () => {
    const result = await service.adjustMonthlyDues('b-1', 'contribution-1', 'owner-1', { amount: 10, reason: 'Corrected invoice' });
    expect(tx.contributionAdjustment.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ amount: new Prisma.Decimal('10.00'), reason: 'Corrected invoice', createdById: 'owner-1' }) }));
    expect(tx.contribution.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ amount: new Prisma.Decimal('85.00'), remainingAmount: new Prisma.Decimal('60.00') }) }));
    expect(result).toHaveProperty('adjustment.id', 'adjustment-1');
    expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'MONTHLY_DUES_ADJUSTED' }) }));
  });
});
