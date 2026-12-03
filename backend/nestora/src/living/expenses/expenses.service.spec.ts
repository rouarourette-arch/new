import { ExpensesService } from './expenses.service.js';
import { SplitMethod } from './split-engine.js';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';

describe('ExpensesService', () => {
  let service: ExpensesService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      $transaction: vi.fn(async (cb) => cb(mockPrisma)),
      household: {
        findUnique: vi.fn(),
      },
      membership: {
        findMany: vi.fn(),
      },
      householdExpense: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      expenseShare: {
        create: vi.fn(),
        deleteMany: vi.fn(),
      },
      debt: {
        create: vi.fn(),
        deleteMany: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
    };

    service = new ExpensesService(mockPrisma);
  });

  describe('createExpense', () => {
    it('creates expense with equal split and generates debts for non-payers', async () => {
      mockPrisma.household.findUnique.mockResolvedValue({ workspaceId: 'hh-1' });
      // 3 active members: payer (u1) and participants (u1, u2, u3)
      mockPrisma.membership.findMany.mockResolvedValue([
        { userId: 'u1' },
        { userId: 'u2' },
        { userId: 'u3' },
      ]);
      mockPrisma.householdExpense.create.mockResolvedValue({
        id: 'exp-1',
        title: 'Electricity Bill',
        amount: new Prisma.Decimal('90.00'),
        householdId: 'hh-1',
      });
      mockPrisma.expenseShare.create.mockResolvedValue({});
      mockPrisma.debt.create.mockResolvedValue({});
      mockPrisma.auditLog.create.mockResolvedValue({});
      mockPrisma.householdExpense.findUnique.mockResolvedValue({
        id: 'exp-1',
        title: 'Electricity Bill',
        amount: new Prisma.Decimal('90.00'),
        shares: [],
        debts: [],
      });

      const result = await service.createExpense('hh-1', 'u1', {
        title: 'Electricity Bill',
        amount: 90,
        category: 'UTILITIES',
        splitMethod: SplitMethod.EQUAL,
        participants: [{ userId: 'u1' }, { userId: 'u2' }, { userId: 'u3' }],
      });

      expect(result?.id).toBe('exp-1');
      expect(mockPrisma.householdExpense.create).toHaveBeenCalled();
      expect(mockPrisma.expenseShare.create).toHaveBeenCalledTimes(3);
      // 2 debts generated (for u2 and u3 owing u1)
      expect(mockPrisma.debt.create).toHaveBeenCalledTimes(2);
      expect(mockPrisma.auditLog.create).toHaveBeenCalled();
    });

    it('rejects if participants are not active household members', async () => {
      mockPrisma.household.findUnique.mockResolvedValue({ workspaceId: 'hh-1' });
      mockPrisma.membership.findMany.mockResolvedValue([{ userId: 'u1' }]); // u2 missing

      await expect(
        service.createExpense('hh-1', 'u1', {
          title: 'Groceries',
          amount: 50,
          category: 'GROCERIES',
          splitMethod: SplitMethod.EQUAL,
          participants: [{ userId: 'u1' }, { userId: 'u2' }],
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('update', () => {
    it('rejects financial modifications if settlements have already been recorded', async () => {
      mockPrisma.householdExpense.findFirst.mockResolvedValue({
        id: 'exp-1',
        amount: new Prisma.Decimal('100.00'),
        debts: [
          {
            id: 'd1',
            settlements: [{ id: 's1', amount: new Prisma.Decimal('20.00') }],
          },
        ],
      });

      await expect(
        service.update('hh-1', 'exp-1', 'u1', { amount: 120 }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('delete', () => {
    it('rejects deletion if settlements exist', async () => {
      mockPrisma.householdExpense.findFirst.mockResolvedValue({
        id: 'exp-1',
        debts: [{ settlements: [{ id: 's1' }] }],
      });

      await expect(service.delete('hh-1', 'exp-1', 'u1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('deletes expense and reverses debts and shares when no settlements exist', async () => {
      mockPrisma.householdExpense.findFirst.mockResolvedValue({
        id: 'exp-1',
        debts: [{ settlements: [] }],
      });
      mockPrisma.debt.deleteMany.mockResolvedValue({ count: 2 });
      mockPrisma.expenseShare.deleteMany.mockResolvedValue({ count: 3 });
      mockPrisma.householdExpense.delete.mockResolvedValue({ id: 'exp-1' });

      const result = await service.delete('hh-1', 'exp-1', 'u1');

      expect(result.message).toBe('Expense deleted successfully');
      expect(mockPrisma.debt.deleteMany).toHaveBeenCalledWith({ where: { expenseId: 'exp-1' } });
      expect(mockPrisma.expenseShare.deleteMany).toHaveBeenCalledWith({ where: { expenseId: 'exp-1' } });
      expect(mockPrisma.householdExpense.delete).toHaveBeenCalledWith({ where: { id: 'exp-1' } });
    });
  });
});

