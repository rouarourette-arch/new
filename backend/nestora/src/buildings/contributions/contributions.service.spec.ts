import { ForbiddenException } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { ContributionsService } from './contributions.service.js';

describe('ContributionsService access and balances', () => {
  let service: ContributionsService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      membership: { findUnique: vi.fn() },
      contribution: { findMany: vi.fn(), findFirst: vi.fn() },
      apartmentOwnership: { findMany: vi.fn().mockResolvedValue([]) },
      residency: { findMany: vi.fn().mockResolvedValue([]) },
    };
    service = new ContributionsService(prisma);
  });

  it('limits residents to currently occupied apartments and marks late balances overdue', async () => {
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'RESIDENT' } });
    prisma.contribution.findMany.mockResolvedValue([{
      id: 'contribution-1',
      amount: new Prisma.Decimal('100.00'),
      paidAmount: new Prisma.Decimal('40.00'),
      remainingAmount: new Prisma.Decimal('60.00'),
      dueDate: new Date('2020-01-01T00:00:00.000Z'),
      status: 'PARTIALLY_PAID',
    }]);

    const result = await service.findAll('building-1', undefined, 'resident-1');

    expect(prisma.contribution.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        apartment: { buildingId: 'building-1', residencies: { some: { userId: 'resident-1', endDate: null } } },
        expense: { category: { in: ['MONTHLY DUES', 'Monthly Dues', 'RENT', 'Rent'] } },
      },
    }));
    expect(result[0].status).toBe('OVERDUE');
  });

  it('rejects provider financial access even when invoked directly', async () => {
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'PROVIDER' } });
    await expect(service.findAll('building-1', undefined, 'provider-1')).rejects.toThrow(ForbiddenException);
    expect(prisma.contribution.findMany).not.toHaveBeenCalled();
  });
});
