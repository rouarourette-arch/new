import { BuildingPaymentsService } from './building-payments.service.js';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ContributionStatus, Prisma } from '../../../../generated/prisma/client.js';

describe('BuildingPaymentsService', () => {
  let service: BuildingPaymentsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      contribution: {
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      membership: {
        findUnique: vi.fn().mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } }),
      },
      buildingPayment: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
      $queryRaw: vi.fn().mockResolvedValue([{ exists: false }]),
      $transaction: vi.fn(async (cb) => cb(mockPrisma)),
    };

    service = new BuildingPaymentsService(mockPrisma);
  });

  it('throws NotFoundException if contribution is not found', async () => {
    mockPrisma.contribution.findFirst.mockResolvedValue(null);

    await expect(
      service.recordPayment('b-1', 'c-999', 'user-1', {
        amount: 50,
        paymentDate: '2026-03-10',
        method: 'CASH',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('rejects overpayment when payment amount exceeds remaining amount', async () => {
    mockPrisma.contribution.findFirst.mockResolvedValue({
      id: 'c-1',
      amount: new Prisma.Decimal('100.00'),
      paidAmount: new Prisma.Decimal('60.00'),
      remainingAmount: new Prisma.Decimal('40.00'),
      status: ContributionStatus.PARTIALLY_PAID,
    });

    await expect(
      service.recordPayment('b-1', 'c-1', 'user-1', {
        amount: 50.0, // exceeds remaining 40.00
        paymentDate: '2026-03-10',
        method: 'TRANSFER',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('records partial payment and updates status to PARTIALLY_PAID', async () => {
    mockPrisma.contribution.findFirst.mockResolvedValue({
      id: 'c-1',
      amount: new Prisma.Decimal('100.00'),
      paidAmount: new Prisma.Decimal('0.00'),
      remainingAmount: new Prisma.Decimal('100.00'),
      status: ContributionStatus.UNPAID,
    });

    mockPrisma.buildingPayment.create.mockResolvedValue({
      id: 'p-1',
      amount: new Prisma.Decimal('40.00'),
      method: 'TRANSFER',
    });

    mockPrisma.contribution.update.mockResolvedValue({
      id: 'c-1',
      paidAmount: new Prisma.Decimal('40.00'),
      remainingAmount: new Prisma.Decimal('60.00'),
      status: ContributionStatus.PARTIALLY_PAID,
    });

    const result = await service.recordPayment('b-1', 'c-1', 'user-1', {
      amount: 40.0,
      paymentDate: '2026-03-10',
      method: 'TRANSFER',
    });

    expect(result.payment.id).toBe('p-1');
    expect(mockPrisma.contribution.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: ContributionStatus.PARTIALLY_PAID,
        }),
      }),
    );
  });

  it('records full payment and updates status to PAID with 0 remaining', async () => {
    mockPrisma.contribution.findFirst.mockResolvedValue({
      id: 'c-1',
      amount: new Prisma.Decimal('100.00'),
      paidAmount: new Prisma.Decimal('40.00'),
      remainingAmount: new Prisma.Decimal('60.00'),
      status: ContributionStatus.PARTIALLY_PAID,
    });

    mockPrisma.buildingPayment.create.mockResolvedValue({
      id: 'p-2',
      amount: new Prisma.Decimal('60.00'),
      method: 'CASH',
    });

    mockPrisma.contribution.update.mockResolvedValue({
      id: 'c-1',
      paidAmount: new Prisma.Decimal('100.00'),
      remainingAmount: new Prisma.Decimal('0.00'),
      status: ContributionStatus.PAID,
    });

    const result = await service.recordPayment('b-1', 'c-1', 'user-1', {
      amount: 60.0,
      paymentDate: '2026-03-15',
      method: 'CASH',
    });

    expect(mockPrisma.contribution.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: ContributionStatus.PAID,
        }),
      }),
    );
  });

  it('records the authenticated payer on each payment record', async () => {
    mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'MANAGER' } });
    mockPrisma.contribution.findFirst.mockResolvedValue({
      id: 'c-1',
      amount: new Prisma.Decimal('100.00'),
      paidAmount: new Prisma.Decimal('0.00'),
      remainingAmount: new Prisma.Decimal('100.00'),
      status: ContributionStatus.UNPAID,
    });
    mockPrisma.buildingPayment.create.mockResolvedValue({ id: 'p-recorded' });
    mockPrisma.contribution.update.mockResolvedValue({ id: 'c-1' });

    await service.recordPayment('b-1', 'c-1', 'payer-1', {
      amount: 25, paymentDate: '2026-03-10', method: 'CASH',
    });

    expect(mockPrisma.buildingPayment.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ recordedById: 'payer-1' }),
    }));
  });

  it('scopes payment history to a resident active apartment', async () => {
    mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'RESIDENT' } });
    mockPrisma.buildingPayment.findMany.mockResolvedValue([]);

    await service.findAll('building-1', undefined, 'resident-1');

    expect(mockPrisma.buildingPayment.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { contribution: { apartment: { buildingId: 'building-1', residencies: { some: { userId: 'resident-1', endDate: null } } } } },
    }));
  });

  it('loads persisted payments without requiring the optional payer-column migration', async () => {
    const paymentRecord = {
      id: 'payment-existing',
      amount: new Prisma.Decimal('25.00'),
      paymentDate: new Date('2026-12-01T00:00:00.000Z'),
      method: 'CASH',
      proofUrl: null,
      contributionId: 'contribution-1',
      contribution: { apartment: { id: 'apartment-1', number: '101', floor: 1 } },
    };
    mockPrisma.buildingPayment.findMany.mockResolvedValue([paymentRecord]);

    const result = await service.findAll('building-1', undefined, 'owner-1');

    expect(result).toEqual([paymentRecord]);
    const query = mockPrisma.buildingPayment.findMany.mock.calls[0][0];
    expect(query.select).not.toHaveProperty('recordedById');
    expect(query.select.contribution.select.apartment.select.number).toBe(true);
  });

  it('loads a persisted payment detail without selecting the optional payer relation', async () => {
    mockPrisma.buildingPayment.findFirst.mockResolvedValue({ id: 'payment-existing' });

    await service.findOne('building-1', 'payment-existing', 'owner-1');

    const query = mockPrisma.buildingPayment.findFirst.mock.calls[0][0];
    expect(query.select).not.toHaveProperty('recordedById');
  });

  it('returns payer details when the recorder migration has been applied', async () => {
    mockPrisma.$queryRaw.mockResolvedValue([{ exists: true }]);
    mockPrisma.buildingPayment.findMany.mockResolvedValue([]);

    await service.findAll('building-1', undefined, 'owner-1');

    const query = mockPrisma.buildingPayment.findMany.mock.calls[0][0];
    expect(query.select.recordedBy).toEqual({ select: { id: true, fullName: true, email: true } });
  });

  it('denies provider access to financial payment history', async () => {
    mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'PROVIDER' } });
    await expect(service.findAll('building-1', undefined, 'provider-1')).rejects.toThrow(ForbiddenException);
    expect(mockPrisma.buildingPayment.findMany).not.toHaveBeenCalled();
  });

  it('denies providers from recording payments even when their route permission is misconfigured', async () => {
    mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'PROVIDER' } });
    await expect(service.recordPayment('building-1', 'contribution-1', 'provider-1', {
      amount: 10, paymentDate: '2026-03-10', method: 'CASH',
    })).rejects.toThrow(ForbiddenException);
    expect(mockPrisma.contribution.findFirst).not.toHaveBeenCalled();
  });

  it('keeps residents read-only for payment recording', async () => {
    mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'RESIDENT' } });
    await expect(service.recordPayment('building-1', 'contribution-1', 'resident-1', {
      amount: 10, paymentDate: '2026-03-10', method: 'CASH',
    })).rejects.toThrow(ForbiddenException);
    expect(mockPrisma.contribution.findFirst).not.toHaveBeenCalled();
  });
});

