import { DebtsService } from './debts.service.js';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';

describe('DebtsService', () => {
  let service: DebtsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      $transaction: vi.fn(async (cb) => cb(mockPrisma)),
      debt: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      settlement: {
        create: vi.fn(),
      },
      expenseShare: {
        updateMany: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
    };

    service = new DebtsService(mockPrisma);
  });

  describe('recordSettlement', () => {
    it('records partial settlement and updates debt remaining balance', async () => {
      mockPrisma.debt.findFirst.mockResolvedValue({
        id: 'd-1',
        amount: new Prisma.Decimal('50.00'),
        remainingAmount: new Prisma.Decimal('50.00'),
        status: 'PENDING',
        expenseId: 'exp-1',
        debtorId: 'u2',
        creditorId: 'u1',
      });
      mockPrisma.settlement.create.mockResolvedValue({
        id: 'set-1',
        amount: new Prisma.Decimal('20.00'),
      });
      mockPrisma.debt.update.mockResolvedValue({
        id: 'd-1',
        remainingAmount: new Prisma.Decimal('30.00'),
        status: 'PARTIALLY_PAID',
      });
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.recordSettlement('hh-1', 'd-1', 'u2', {
        amount: 20,
        method: 'CASH',
      });

      expect(result.debt.status).toBe('PARTIALLY_PAID');
      expect(result.debt.remainingAmount.toString()).toBe('30');
      expect(mockPrisma.settlement.create).toHaveBeenCalled();
      expect(mockPrisma.auditLog.create).toHaveBeenCalled();
    });

    it('records full settlement, marks debt PAID and updates expense share isPaid', async () => {
      mockPrisma.debt.findFirst.mockResolvedValue({
        id: 'd-1',
        amount: new Prisma.Decimal('50.00'),
        remainingAmount: new Prisma.Decimal('50.00'),
        status: 'PENDING',
        expenseId: 'exp-1',
        debtorId: 'u2',
        creditorId: 'u1',
      });
      mockPrisma.settlement.create.mockResolvedValue({
        id: 'set-2',
        amount: new Prisma.Decimal('50.00'),
      });
      mockPrisma.debt.update.mockResolvedValue({
        id: 'd-1',
        remainingAmount: new Prisma.Decimal('0.00'),
        status: 'PAID',
      });
      mockPrisma.expenseShare.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.recordSettlement('hh-1', 'd-1', 'u2', {
        amount: 50,
        method: 'BANK_TRANSFER',
      });

      expect(result.debt.status).toBe('PAID');
      expect(mockPrisma.expenseShare.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { expenseId: 'exp-1', userId: 'u2' },
          data: { isPaid: true },
        }),
      );
    });

    it('rejects settlement amount exceeding remaining debt balance', async () => {
      mockPrisma.debt.findFirst.mockResolvedValue({
        id: 'd-1',
        amount: new Prisma.Decimal('30.00'),
        remainingAmount: new Prisma.Decimal('30.00'),
        status: 'PENDING',
      });

      await expect(
        service.recordSettlement('hh-1', 'd-1', 'u2', {
          amount: 40, // 40 > 30
          method: 'CASH',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects settlement on already fully settled debt', async () => {
      mockPrisma.debt.findFirst.mockResolvedValue({
        id: 'd-1',
        remainingAmount: new Prisma.Decimal('0.00'),
        status: 'PAID',
      });

      await expect(
        service.recordSettlement('hh-1', 'd-1', 'u2', {
          amount: 10,
          method: 'CASH',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('getHouseholdBalanceSummary', () => {
    it('computes net balances between roommates accurately', async () => {
      mockPrisma.debt.findMany.mockResolvedValue([
        // u2 owes current user (u1) 40
        {
          debtorId: 'u2',
          creditorId: 'u1',
          remainingAmount: new Prisma.Decimal('40.00'),
          debtor: { id: 'u2', fullName: 'Bob' },
          creditor: { id: 'u1', fullName: 'Alice' },
        },
        // current user (u1) owes u3 15
        {
          debtorId: 'u1',
          creditorId: 'u3',
          remainingAmount: new Prisma.Decimal('15.00'),
          debtor: { id: 'u1', fullName: 'Alice' },
          creditor: { id: 'u3', fullName: 'Charlie' },
        },
      ]);

      const summary = await service.getHouseholdBalanceSummary('hh-1', 'u1');
      expect(summary.totalOwedToMe).toBe(40);
      expect(summary.totalIOwe).toBe(15);
      expect(summary.netBalance).toBe(25);
      expect(summary.breakdown).toHaveLength(2);
    });
  });
});

