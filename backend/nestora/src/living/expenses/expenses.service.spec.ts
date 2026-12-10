import { ExpensesService } from './expenses.service.js';
import { SplitMethod } from './split-engine.js';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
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
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } }),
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

  describe('expense payment status', () => {
    it('returns per-share and overall payment statuses from payable debts', async () => {
      mockPrisma.householdExpense.findMany.mockResolvedValue([
        {
          id: 'exp-1',
          shares: [
            { userId: 'payer', shareAmount: new Prisma.Decimal('40.00'), isPaid: true },
            { userId: 'partial', shareAmount: new Prisma.Decimal('30.00'), isPaid: false },
            { userId: 'unpaid', shareAmount: new Prisma.Decimal('30.00'), isPaid: false },
          ],
          debts: [
            { id: 'd-partial', debtorId: 'partial', amount: new Prisma.Decimal('30.00'), remainingAmount: new Prisma.Decimal('10.00'), status: 'PARTIALLY_PAID' },
            { id: 'd-unpaid', debtorId: 'unpaid', amount: new Prisma.Decimal('30.00'), remainingAmount: new Prisma.Decimal('30.00'), status: 'PENDING' },
          ],
        },
        {
          id: 'exp-paid',
          shares: [{ userId: 'paid', shareAmount: new Prisma.Decimal('20.00'), isPaid: true }],
          debts: [{ id: 'd-paid', debtorId: 'paid', amount: new Prisma.Decimal('20.00'), remainingAmount: new Prisma.Decimal('0.00'), status: 'PAID' }],
        },
      ]);

      const result = await service.findAll('hh-1');
      expect(result[0].paymentStatus).toBe('PARTIALLY_PAID');
      expect(result[0].shares).toEqual(expect.arrayContaining([
        expect.objectContaining({ userId: 'payer', paymentStatus: 'PAID', paidAmount: 40, remainingAmount: 0 }),
        expect.objectContaining({ userId: 'partial', debtId: 'd-partial', paymentStatus: 'PARTIALLY_PAID', paidAmount: 20, remainingAmount: 10 }),
        expect.objectContaining({ userId: 'unpaid', debtId: 'd-unpaid', paymentStatus: 'UNPAID', paidAmount: 0, remainingAmount: 30 }),
      ]));
      expect(result[1].paymentStatus).toBe('PAID');
    });
  });

  describe('createExpense', () => {
    it('returns an already-created expense for the same creator, household, and request ID', async () => {
      const requestId = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';
      mockPrisma.household.findUnique.mockResolvedValue({ workspaceId: 'hh-1' });
      mockPrisma.householdExpense.findUnique.mockResolvedValue({
        id: 'exp-existing', householdId: 'hh-1', createdById: 'u1',
        shares: [], debts: [],
      });

      const result = await service.createExpense('hh-1', 'u1', {
        creationRequestId: requestId,
        title: 'Retry expense', amount: 30, category: 'GROCERIES',
        splitMethod: SplitMethod.EQUAL,
        participants: [{ userId: 'u1' }, { userId: 'u2' }],
      });

      expect(result?.id).toBe('exp-existing');
      expect(mockPrisma.householdExpense.create).not.toHaveBeenCalled();
      expect(mockPrisma.debt.create).not.toHaveBeenCalled();
    });

    it('does not disclose or reuse another creator or household request ID', async () => {
      mockPrisma.household.findUnique.mockResolvedValue({ workspaceId: 'hh-1' });
      mockPrisma.householdExpense.findUnique.mockResolvedValue({
        id: 'exp-existing', householdId: 'other-household', createdById: 'someone-else',
        shares: [], debts: [],
      });
      await expect(service.createExpense('hh-1', 'u1', {
        creationRequestId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        title: 'Retry expense', amount: 30, category: 'GROCERIES',
        splitMethod: SplitMethod.EQUAL, participants: [{ userId: 'u1' }],
      })).rejects.toThrow(ConflictException);
      expect(mockPrisma.householdExpense.create).not.toHaveBeenCalled();
    });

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
      expect(mockPrisma.householdExpense.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ createdById: 'u1' }) }),
      );
      expect(mockPrisma.householdExpense.create).toHaveBeenCalled();
      expect(mockPrisma.expenseShare.create).toHaveBeenCalledTimes(3);
      // 2 debts generated (for u2 and u3 owing u1)
      expect(mockPrisma.debt.create).toHaveBeenCalledTimes(2);
      expect(mockPrisma.debt.create.mock.calls.map((args: any[]) => args[0].data)).toEqual(expect.arrayContaining([
        expect.objectContaining({ householdId: 'hh-1', source: 'EXPENSE', expenseId: 'exp-1', debtorId: 'u2', creditorId: 'u1' }),
        expect.objectContaining({ householdId: 'hh-1', source: 'EXPENSE', expenseId: 'exp-1', debtorId: 'u3', creditorId: 'u1' }),
      ]));
      expect(mockPrisma.auditLog.create).toHaveBeenCalled();
    });

    it('rejects if participants are not active household members', async () => {
      mockPrisma.household.findUnique.mockResolvedValue({ workspaceId: 'hh-1' });
      mockPrisma.membership.findMany.mockResolvedValue([{ userId: 'u1', status: 'ACTIVE', role: { name: 'OWNER' } }]); // u2 missing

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

    it('rejects if payer is a PROVIDER', async () => {
      mockPrisma.household.findUnique.mockResolvedValue({ workspaceId: 'hh-1' });
      mockPrisma.membership.findMany.mockResolvedValue([
        { userId: 'provider-1', status: 'ACTIVE', role: { name: 'PROVIDER' } },
        { userId: 'u2', status: 'ACTIVE', role: { name: 'ROOMMATE' } },
      ]);

      await expect(
        service.createExpense('hh-1', 'u1', {
          title: 'Repairs',
          amount: 100,
          category: 'MAINTENANCE',
          payerUserId: 'provider-1',
          splitMethod: SplitMethod.EQUAL,
          participants: [{ userId: 'u2' }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects if any participant is a PROVIDER', async () => {
      mockPrisma.household.findUnique.mockResolvedValue({ workspaceId: 'hh-1' });
      mockPrisma.membership.findMany.mockResolvedValue([
        { userId: 'u1', status: 'ACTIVE', role: { name: 'OWNER' } },
        { userId: 'provider-1', status: 'ACTIVE', role: { name: 'PROVIDER' } },
      ]);

      await expect(
        service.createExpense('hh-1', 'u1', {
          title: 'Groceries',
          amount: 50,
          category: 'GROCERIES',
          splitMethod: SplitMethod.EQUAL,
          participants: [{ userId: 'u1' }, { userId: 'provider-1' }],
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('update', () => {
    const activeMemberships = (...userIds: string[]) =>
      userIds.map((userId) => ({ userId, status: 'ACTIVE', role: { name: 'ROOMMATE' } }));

    const expenseWithoutSettlements = (createdById: string | null = 'u1') => ({
      id: 'exp-1',
      amount: new Prisma.Decimal('100.00'),
      createdById,
      debts: [{ settlements: [] }],
    });

    it('allows the creator to make a metadata-only update', async () => {
      mockPrisma.householdExpense.findFirst.mockResolvedValue(expenseWithoutSettlements());
      mockPrisma.householdExpense.update.mockResolvedValue({ id: 'exp-1', title: 'Updated' });
      mockPrisma.auditLog.create.mockResolvedValue({});

      await expect(service.update('hh-1', 'exp-1', 'u1', { title: 'Updated' })).resolves.toMatchObject({
        title: 'Updated',
      });
      expect(mockPrisma.membership.findMany).not.toHaveBeenCalled();
      expect(mockPrisma.debt.deleteMany).not.toHaveBeenCalled();
    });

    it('rejects an edit_own caller who did not create the expense, including legacy expenses without an owner', async () => {
      mockPrisma.householdExpense.findFirst
        .mockResolvedValueOnce(expenseWithoutSettlements('u2'))
        .mockResolvedValueOnce(expenseWithoutSettlements(null));

      await expect(service.update('hh-1', 'exp-1', 'u1', { title: 'Changed' })).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.update('hh-1', 'exp-1', 'u1', { title: 'Changed' })).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('allows edit_all callers to update another creator’s expense', async () => {
      mockPrisma.householdExpense.findFirst.mockResolvedValue(expenseWithoutSettlements('u2'));
      mockPrisma.householdExpense.update.mockResolvedValue({ id: 'exp-1', title: 'Owner edit' });
      mockPrisma.auditLog.create.mockResolvedValue({});

      await expect(
        service.update('hh-1', 'exp-1', 'owner', { title: 'Owner edit' }, true),
      ).resolves.toMatchObject({ title: 'Owner edit' });
    });

    it.each([
      ['amount-only', { amount: 125 }, 'payerUserId, participants, splitMethod'],
      ['payer-only', { payerUserId: 'u2' }, 'amount, participants, splitMethod'],
      ['participant-only', { participants: [{ userId: 'u2' }] }, 'amount, payerUserId, splitMethod'],
      ['split-method-only', { splitMethod: SplitMethod.EQUAL }, 'amount, payerUserId, participants'],
    ])('rejects %s financial updates before changing any records', async (_label, payload, missing) => {
      mockPrisma.householdExpense.findFirst.mockResolvedValue(expenseWithoutSettlements());

      await expect(service.update('hh-1', 'exp-1', 'u1', payload as any)).rejects.toThrow(
        `Financial expense updates require a complete split: ${missing} must be provided`,
      );
      expect(mockPrisma.debt.deleteMany).not.toHaveBeenCalled();
      expect(mockPrisma.expenseShare.deleteMany).not.toHaveBeenCalled();
      expect(mockPrisma.householdExpense.update).not.toHaveBeenCalled();
    });

    it.each(['external user', 'inactive member', 'member of another workspace'])(
      'rejects a replacement participant who is an %s before replacing financial records',
      async (_case) => {
      mockPrisma.householdExpense.findFirst.mockResolvedValue(expenseWithoutSettlements());
      // Membership queries are restricted to the target workspace and ACTIVE status.
      mockPrisma.membership.findMany.mockResolvedValue(activeMemberships('u1'));

      await expect(
        service.update('hh-1', 'exp-1', 'u1', {
          amount: 120,
          payerUserId: 'u1',
          splitMethod: SplitMethod.EQUAL,
          participants: [{ userId: 'external-user' }],
        }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.membership.findMany).toHaveBeenCalledWith({
        where: {
          workspaceId: 'hh-1',
          userId: { in: ['external-user', 'u1'] },
          status: 'ACTIVE',
        },
        include: {
          role: true,
        },
      });
      expect(mockPrisma.debt.deleteMany).not.toHaveBeenCalled();
      expect(mockPrisma.expenseShare.deleteMany).not.toHaveBeenCalled();
      },
    );

    it('replaces amount, shares, and debts together for a complete valid financial update', async () => {
      mockPrisma.householdExpense.findFirst.mockResolvedValue(expenseWithoutSettlements());
      mockPrisma.membership.findMany.mockResolvedValue(activeMemberships('u1', 'u2'));
      mockPrisma.expenseShare.create.mockResolvedValue({});
      mockPrisma.debt.create.mockResolvedValue({});
      mockPrisma.householdExpense.update.mockResolvedValue({ id: 'exp-1', amount: new Prisma.Decimal('120.00') });
      mockPrisma.auditLog.create.mockResolvedValue({});

      await service.update('hh-1', 'exp-1', 'u1', {
        amount: 120,
        payerUserId: 'u1',
        splitMethod: SplitMethod.EQUAL,
        participants: [{ userId: 'u1' }, { userId: 'u2' }],
      });

      expect(mockPrisma.debt.deleteMany).toHaveBeenCalledWith({ where: { expenseId: 'exp-1' } });
      expect(mockPrisma.expenseShare.deleteMany).toHaveBeenCalledWith({ where: { expenseId: 'exp-1' } });
      expect(mockPrisma.expenseShare.create).toHaveBeenCalledTimes(2);
      expect(mockPrisma.debt.create).toHaveBeenCalledTimes(1);
      expect(mockPrisma.householdExpense.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ amount: new Prisma.Decimal('120.00') }) }),
      );
    });

    it('rejects update if payer is a PROVIDER', async () => {
      mockPrisma.householdExpense.findFirst.mockResolvedValue(expenseWithoutSettlements());
      mockPrisma.membership.findMany.mockResolvedValue([
        { userId: 'prov-1', status: 'ACTIVE', role: { name: 'PROVIDER' } },
        { userId: 'u2', status: 'ACTIVE', role: { name: 'ROOMMATE' } },
      ]);

      await expect(
        service.update('hh-1', 'exp-1', 'u1', {
          amount: 100,
          payerUserId: 'prov-1',
          splitMethod: SplitMethod.EQUAL,
          participants: [{ userId: 'u2' }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects update if a participant is a PROVIDER', async () => {
      mockPrisma.householdExpense.findFirst.mockResolvedValue(expenseWithoutSettlements());
      mockPrisma.membership.findMany.mockResolvedValue([
        { userId: 'u1', status: 'ACTIVE', role: { name: 'OWNER' } },
        { userId: 'prov-1', status: 'ACTIVE', role: { name: 'PROVIDER' } },
      ]);

      await expect(
        service.update('hh-1', 'exp-1', 'u1', {
          amount: 100,
          payerUserId: 'u1',
          splitMethod: SplitMethod.EQUAL,
          participants: [{ userId: 'prov-1' }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects financial modifications if settlements have already been recorded', async () => {
      mockPrisma.householdExpense.findFirst.mockResolvedValue({
        id: 'exp-1',
        amount: new Prisma.Decimal('100.00'),
        createdById: 'u1',
        debts: [
          {
            id: 'd1',
            settlements: [{ id: 's1', amount: new Prisma.Decimal('20.00') }],
          },
        ],
      });

      await expect(
        service.update('hh-1', 'exp-1', 'u1', {
          amount: 120,
          payerUserId: 'u1',
          splitMethod: SplitMethod.EQUAL,
          participants: [{ userId: 'u1' }],
        }),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.debt.deleteMany).not.toHaveBeenCalled();
      expect(mockPrisma.expenseShare.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it.each([
      ['ROOMMATE', 'roommate-1'],
      ['PROVIDER', 'provider-1'],
    ])('rejects deletion for %s even when the caller is the expense creator', async (role, userId) => {
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: role } });

      await expect(service.delete('hh-1', 'exp-1', userId)).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.householdExpense.findFirst).not.toHaveBeenCalled();
      expect(mockPrisma.householdExpense.delete).not.toHaveBeenCalled();
    });

    it('rejects deletion for an inactive owner', async () => {
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'SUSPENDED', role: { name: 'OWNER' } });
      await expect(service.delete('hh-1', 'exp-1', 'u1')).rejects.toThrow(ForbiddenException);
    });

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

