import { BuildingPaymentsService } from './building-payments.service.js';
import { BadRequestException, NotFoundException } from '@nestjs/common';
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
      buildingPayment: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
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

  it('reverses payment and recalculates contribution status and balances', async () => {
    mockPrisma.buildingPayment.findFirst.mockResolvedValue({
      id: 'p-1',
      amount: new Prisma.Decimal('40.00'),
      contributionId: 'c-1',
      contribution: {
        id: 'c-1',
        amount: new Prisma.Decimal('100.00'),
        paidAmount: new Prisma.Decimal('40.00'),
        remainingAmount: new Prisma.Decimal('60.00'),
        status: ContributionStatus.PARTIALLY_PAID,
      },
    });

    mockPrisma.contribution.findUnique = vi.fn().mockResolvedValue({
      id: 'c-1',
      amount: new Prisma.Decimal('100.00'),
      paidAmount: new Prisma.Decimal('40.00'),
      remainingAmount: new Prisma.Decimal('60.00'),
      status: ContributionStatus.PARTIALLY_PAID,
    });

    mockPrisma.buildingPayment.delete = vi.fn().mockResolvedValue({});

    const result = await service.reversePayment('b-1', 'p-1', 'user-admin');

    expect(result.message).toContain('Payment reversed successfully');
    expect(mockPrisma.contribution.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          paidAmount: new Prisma.Decimal('0.00'),
          remainingAmount: new Prisma.Decimal('100.00'),
          status: ContributionStatus.UNPAID,
        }),
      }),
    );
  });
});

