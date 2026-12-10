import { DebtsService } from './debts.service.js';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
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
        create: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      membership: {
        findUnique: vi.fn().mockResolvedValue({ status: 'ACTIVE', role: { name: 'ROOMMATE' } }),
        findMany: vi.fn(),
      },
      settlement: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        aggregate: vi.fn().mockResolvedValue({ _sum: { amount: null } }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      notification: { create: vi.fn().mockResolvedValue({}) },
      expenseShare: {
        updateMany: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
      household: {
        findUnique: vi.fn().mockResolvedValue({ workspaceId: 'hh-1' }),
      },
    };
    mockPrisma.membership.findMany.mockResolvedValue([
      { userId: 'u1', status: 'ACTIVE', role: { name: 'ROOMMATE' }, user: { id: 'u1', fullName: 'Alice' } },
      { userId: 'u2', status: 'ACTIVE', role: { name: 'ROOMMATE' }, user: { id: 'u2', fullName: 'Bob' } },
      { userId: 'u3', status: 'ACTIVE', role: { name: 'ROOMMATE' }, user: { id: 'u3', fullName: 'Charlie' } },
    ]);

    service = new DebtsService(mockPrisma, { awardProportionalPayment: vi.fn() } as any);
  });

  describe('financial read access', () => {
    it('returns household debts for OWNER without narrowing to a participant', async () => {
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } });
      mockPrisma.debt.findMany.mockResolvedValue([]);
      await service.findAll('hh-1', 'owner');
      expect(mockPrisma.debt.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.not.objectContaining({ OR: expect.anything() }),
      }));
    });

    it('limits ROOMMATE debt lists and details to their debts between active OWNER/ROOMMATE members', async () => {
      mockPrisma.debt.findMany.mockResolvedValue([]);
      await service.findAll('hh-1', 'u1');
      expect(mockPrisma.debt.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({
          AND: [
            { debtorId: { in: ['u1', 'u2', 'u3'] }, creditorId: { in: ['u1', 'u2', 'u3'] } },
            { OR: [{ debtorId: 'u1' }, { creditorId: 'u1' }] },
          ],
        }),
      }));
      expect(mockPrisma.membership.findMany).toHaveBeenCalledWith({
        where: {
          workspaceId: 'hh-1',
          status: 'ACTIVE',
          role: { name: { in: ['OWNER', 'ROOMMATE'] } },
        },
        select: { userId: true },
      });
      mockPrisma.debt.findFirst.mockResolvedValue(null);
      await expect(service.findOne('hh-1', 'other-debt', 'u1')).rejects.toThrow(NotFoundException);
      expect(mockPrisma.debt.findFirst).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({
          id: 'other-debt',
          debtorId: { in: ['u1', 'u2', 'u3'] },
          creditorId: { in: ['u1', 'u2', 'u3'] },
          OR: [{ debtorId: 'u1' }, { creditorId: 'u1' }],
        }),
      }));
    });

    it('does not allow ROOMMATE filters to override provider-exclusion scope', async () => {
      mockPrisma.debt.findMany.mockResolvedValue([]);
      await service.findAll('hh-1', 'u1', { debtorId: 'provider' });
      expect(mockPrisma.debt.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({
          debtorId: 'provider',
          AND: [
            { debtorId: { in: ['u1', 'u2', 'u3'] }, creditorId: { in: ['u1', 'u2', 'u3'] } },
            { OR: [{ debtorId: 'u1' }, { creditorId: 'u1' }] },
          ],
        }),
      }));
    });

    it('keeps OWNER visibility of legacy debts involving a PROVIDER', async () => {
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } });
      const providerDebt = { id: 'legacy-provider-debt', debtorId: 'provider', creditorId: 'u1' };
      mockPrisma.debt.findMany.mockResolvedValue([providerDebt]);
      await expect(service.findAll('hh-1', 'owner')).resolves.toEqual([providerDebt]);
      const query = mockPrisma.debt.findMany.mock.calls[0][0];
      expect(query.where).toEqual(expect.objectContaining({ householdId: 'hh-1' }));
      expect(query.where).not.toHaveProperty('debtorId');
      expect(query.where).not.toHaveProperty('creditorId');
      expect(query.where).not.toHaveProperty('OR');
      expect(mockPrisma.membership.findMany).not.toHaveBeenCalled();
    });

    it('limits roommate settlement history to their debtor or creditor debts', async () => {
      mockPrisma.settlement.findMany.mockResolvedValue([]);
      await service.findAllSettlements('hh-1', 'u1');
      expect(mockPrisma.settlement.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { debt: {
          householdId: 'hh-1',
          debtorId: { in: ['u1', 'u2', 'u3'] },
          creditorId: { in: ['u1', 'u2', 'u3'] },
          OR: [{ debtorId: 'u1' }, { creditorId: 'u1' }],
        } },
      }));
    });

    it('allows OWNER complete household settlement history', async () => {
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } });
      mockPrisma.settlement.findMany.mockResolvedValue([]);
      await service.findAllSettlements('hh-1', 'owner');
      expect(mockPrisma.settlement.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { debt: { householdId: 'hh-1' } },
      }));
    });

    it('denies provider and cross-workspace financial reads', async () => {
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'PROVIDER' } });
      await expect(service.findAll('hh-1', 'provider')).rejects.toThrow(ForbiddenException);
      mockPrisma.household.findUnique.mockResolvedValueOnce(null);
      await expect(service.findAllSettlements('other-workspace', 'u1')).rejects.toThrow(NotFoundException);
      expect(mockPrisma.debt.findMany).not.toHaveBeenCalled();
    });
  });

  describe('getHouseholdBalanceSummary', () => {
    it('returns a personal-only summary and filters the debt query for a roommate', async () => {
      mockPrisma.debt.findMany.mockResolvedValue([
        {
          debtorId: 'u2', creditorId: 'u1',
          remainingAmount: new Prisma.Decimal('40.00'), status: 'PENDING',
          debtor: { id: 'u2', fullName: 'Bob' }, creditor: { id: 'u1', fullName: 'Alice' },
        },
        {
          debtorId: 'u1', creditorId: 'u3',
          remainingAmount: new Prisma.Decimal('15.00'), status: 'PARTIALLY_PAID',
          debtor: { id: 'u1', fullName: 'Alice' }, creditor: { id: 'u3', fullName: 'Charlie' },
        },
      ]);

      const summary = await service.getHouseholdBalanceSummary('hh-1', 'u1');
      expect(summary).toMatchObject({
        scope: 'PERSONAL', totalIOwe: 15, totalOwedToMe: 40, netBalance: 25,
      });
      expect(summary).not.toHaveProperty('balances');
      expect(summary.breakdown).toHaveLength(2);
      expect(mockPrisma.debt.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({
          householdId: 'hh-1',
          OR: [
            { debtorId: 'u1', creditorId: { in: ['u1', 'u2', 'u3'] } },
            { creditorId: 'u1', debtorId: { in: ['u1', 'u2', 'u3'] } },
          ],
        }),
      }));
    });

    it('returns balances for every active financial member to an owner, using remaining amounts only', async () => {
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } });
      mockPrisma.membership.findMany.mockResolvedValue([
        { userId: 'owner', status: 'ACTIVE', role: { name: 'OWNER' }, user: { id: 'owner', fullName: 'Owner One' } },
        { userId: 'roommate', status: 'ACTIVE', role: { name: 'ROOMMATE' }, user: { id: 'roommate', fullName: 'Roommate One' } },
        { userId: 'inactive', status: 'SUSPENDED', role: { name: 'ROOMMATE' }, user: { id: 'inactive', fullName: 'Inactive Member' } },
        { userId: 'provider', status: 'ACTIVE', role: { name: 'PROVIDER' }, user: { id: 'provider', fullName: 'Provider' } },
      ]);
      mockPrisma.debt.findMany.mockResolvedValue([
        {
          debtorId: 'roommate', creditorId: 'owner', remainingAmount: new Prisma.Decimal('15.00'), status: 'PARTIALLY_PAID',
          debtor: { id: 'roommate', fullName: 'Roommate One' }, creditor: { id: 'owner', fullName: 'Owner One' },
        },
        {
          debtorId: 'owner', creditorId: 'roommate', remainingAmount: new Prisma.Decimal('5.00'), status: 'PARTIALLY_PAID',
          debtor: { id: 'owner', fullName: 'Owner One' }, creditor: { id: 'roommate', fullName: 'Roommate One' },
        },
        {
          debtorId: 'inactive', creditorId: 'owner', remainingAmount: new Prisma.Decimal('90.00'), status: 'PENDING',
          debtor: { id: 'inactive', fullName: 'Inactive Member' }, creditor: { id: 'owner', fullName: 'Owner One' },
        },
        {
          debtorId: 'provider', creditorId: 'owner', remainingAmount: new Prisma.Decimal('80.00'), status: 'PENDING',
          debtor: { id: 'provider', fullName: 'Provider' }, creditor: { id: 'owner', fullName: 'Owner One' },
        },
        {
          debtorId: 'roommate', creditorId: 'owner', remainingAmount: new Prisma.Decimal('0.00'), status: 'PAID',
          debtor: { id: 'roommate', fullName: 'Roommate One' }, creditor: { id: 'owner', fullName: 'Owner One' },
        },
      ]);

      const summary = await service.getHouseholdBalanceSummary('hh-1', 'owner');
      expect(summary.scope).toBe('HOUSEHOLD');
      expect(summary.totalOutstanding).toBe(20);
      expect(summary.balances).toHaveLength(2);
      expect(summary.balances).toEqual(expect.arrayContaining([
        expect.objectContaining({ userId: 'owner', totalIOwe: 5, totalOwedToMe: 15, netBalance: 10 }),
        expect.objectContaining({ userId: 'roommate', totalIOwe: 15, totalOwedToMe: 5, netBalance: -10 }),
      ]));
      expect(summary.balances.map((balance) => balance.userId)).not.toContain('provider');
      expect(summary.balances.map((balance) => balance.userId)).not.toContain('inactive');
    });

    it('returns a zero household total when there are no outstanding debts', async () => {
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } });
      mockPrisma.membership.findMany.mockResolvedValue([
        { userId: 'owner', status: 'ACTIVE', role: { name: 'OWNER' }, user: { id: 'owner', fullName: 'Owner One' } },
      ]);
      mockPrisma.debt.findMany.mockResolvedValue([]);

      const summary = await service.getHouseholdBalanceSummary('hh-1', 'owner');

      expect(summary.scope).toBe('HOUSEHOLD');
      expect(summary.totalOutstanding).toBe(0);
      expect(summary.balances.every((balance) => balance.totalIOwe === 0 && balance.totalOwedToMe === 0)).toBe(true);
    });

    it('rejects providers and roles outside the Living financial-member policy', async () => {
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'PROVIDER' } });
      await expect(service.getHouseholdBalanceSummary('hh-1', 'provider'))
        .rejects.toThrow(ForbiddenException);
      expect(mockPrisma.debt.findMany).not.toHaveBeenCalled();
    });

    it('rejects access when the target workspace is not a Living household', async () => {
      mockPrisma.household.findUnique.mockResolvedValue(null);
      await expect(service.getHouseholdBalanceSummary('building-id', 'u1'))
        .rejects.toThrow(NotFoundException);
      expect(mockPrisma.membership.findUnique).not.toHaveBeenCalled();
    });

    it('rejects users without active membership in the requested workspace', async () => {
      mockPrisma.membership.findUnique.mockResolvedValue(null);
      await expect(service.getHouseholdBalanceSummary('other-household', 'u1'))
        .rejects.toThrow(ForbiddenException);
      expect(mockPrisma.debt.findMany).not.toHaveBeenCalled();
    });
  });

  describe('recordSettlement', () => {
    it('submits partial payment for confirmation without lowering the debt balance', async () => {
      mockPrisma.debt.findFirst.mockResolvedValue({
        id: 'd-1',
        amount: new Prisma.Decimal('50.00'),
        remainingAmount: new Prisma.Decimal('50.00'),
        status: 'PENDING',
        expenseId: 'exp-1',
        debtorId: 'u2',
        creditorId: 'u1',
        debtor: { fullName: 'Bob' }, expense: { title: 'Groceries' },
      });
      mockPrisma.settlement.create.mockResolvedValue({
        id: 'set-1',
        amount: new Prisma.Decimal('20.00'),
      });
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.recordSettlement('hh-1', 'd-1', 'u2', {
        amount: 20,
        method: 'CASH',
      });

      expect(result.debt.status).toBe('PENDING');
      expect(result.debt.remainingAmount.toString()).toBe('50');
      expect(mockPrisma.settlement.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ amount: new Prisma.Decimal('20.00'), status: 'PENDING', method: 'CASH', userId: 'u2' }),
      }));
      expect(mockPrisma.debt.updateMany).not.toHaveBeenCalled();
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ userId: 'u1', type: 'DEBT_PAYMENT_CONFIRMATION', message: expect.stringContaining('20.00') }),
      }));
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'SETTLEMENT_SUBMITTED' }) }));
    });

    it('keeps full payment claims pending and does not update an expense share', async () => {
      mockPrisma.debt.findFirst.mockResolvedValue({
        id: 'd-1',
        amount: new Prisma.Decimal('50.00'),
        remainingAmount: new Prisma.Decimal('50.00'),
        status: 'PENDING',
        source: 'EXPENSE',
        expenseId: 'exp-1',
        debtorId: 'u2',
        creditorId: 'u1',
        debtor: { fullName: 'Bob' }, expense: { title: 'Groceries' },
      });
      mockPrisma.settlement.create.mockResolvedValue({
        id: 'set-2',
        amount: new Prisma.Decimal('50.00'),
      });
      mockPrisma.expenseShare.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.recordSettlement('hh-1', 'd-1', 'u2', {
        amount: 50,
        method: 'BANK_TRANSFER',
      });

      expect(result.debt.status).toBe('PENDING');
      expect(result.debt.remainingAmount.toString()).toBe('50');
      expect(mockPrisma.expenseShare.updateMany).not.toHaveBeenCalled();
    });

    it('creates a manual lend debt without an expense and stores the creator', async () => {
      mockPrisma.membership.findMany.mockResolvedValue([
        { userId: 'u1' }, { userId: 'u2' },
      ]);
      mockPrisma.debt.create.mockResolvedValue({ id: 'manual-1' });
      mockPrisma.auditLog.create.mockResolvedValue({});
      await service.createManualDebt('hh-1', 'u1', {
        debtorId: 'u2', creditorId: 'u1', amount: 50, description: 'Loan for groceries',
      });
      expect(mockPrisma.debt.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          householdId: 'hh-1', source: 'MANUAL',
          debtorId: 'u2', creditorId: 'u1', createdById: 'u1', status: 'PENDING',
          amount: expect.anything(), remainingAmount: expect.anything(),
        }),
      }));
      const createData = mockPrisma.debt.create.mock.calls[0][0].data;
      expect(Number(createData.amount)).toBe(50);
      expect(Number(createData.remainingAmount)).toBe(50);
      expect(createData).not.toHaveProperty('expenseId');
    });

    it('rejects self-debts, invalid amounts, roommate unrelated creation, and external participants', async () => {
      await expect(service.createManualDebt('hh-1', 'u1', {
        debtorId: 'u1', creditorId: 'u1', amount: 10, description: 'Same person',
      })).rejects.toThrow(BadRequestException);
      await expect(service.createManualDebt('hh-1', 'u1', {
        debtorId: 'u2', creditorId: 'u3', amount: 0, description: 'Zero',
      })).rejects.toThrow(BadRequestException);
      await expect(service.createManualDebt('hh-1', 'u1', {
        debtorId: 'u2', creditorId: 'u3', amount: 10, description: 'Not involved',
      })).rejects.toThrow(ForbiddenException);
      mockPrisma.membership.findMany.mockResolvedValue([{ userId: 'u1' }]);
      await expect(service.createManualDebt('hh-1', 'u1', {
        debtorId: 'u1', creditorId: 'external', amount: 10, description: 'External user',
      })).rejects.toThrow(BadRequestException);
      expect(mockPrisma.debt.create).not.toHaveBeenCalled();
    });

    it('allows OWNER to create a manual debt between two active eligible members', async () => {
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } });
      mockPrisma.membership.findMany.mockResolvedValue([{ userId: 'u2' }, { userId: 'u3' }]);
      mockPrisma.debt.create.mockResolvedValue({ id: 'manual-owner' });
      mockPrisma.auditLog.create.mockResolvedValue({});
      await service.createManualDebt('hh-1', 'owner', {
        debtorId: 'u2', creditorId: 'u3', amount: 10.25, description: 'Owner recorded loan',
      });
      expect(mockPrisma.debt.create).toHaveBeenCalled();
    });

    it('rejects manual-debt creation for PROVIDER and non-household context', async () => {
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'PROVIDER' } });
      await expect(service.createManualDebt('hh-1', 'provider', {
        debtorId: 'provider', creditorId: 'u1', amount: 10, description: 'Loan',
      })).rejects.toThrow(ForbiddenException);
      mockPrisma.household.findUnique.mockResolvedValueOnce(null);
      await expect(service.createManualDebt('other', 'u1', {
        debtorId: 'u1', creditorId: 'u2', amount: 10, description: 'Loan',
      })).rejects.toThrow(NotFoundException);
      expect(mockPrisma.debt.create).not.toHaveBeenCalled();
    });

    it('does not update ExpenseShare for a pending manual debt claim', async () => {
      mockPrisma.debt.findFirst.mockResolvedValue({
        id: 'manual-2', amount: new Prisma.Decimal('12'), remainingAmount: new Prisma.Decimal('12'),
        status: 'PENDING', source: 'MANUAL', expenseId: null, debtorId: 'u2', creditorId: 'u1', debtor: { fullName: 'Bob' }, expense: null,
      });
      mockPrisma.settlement.create.mockResolvedValue({ id: 'manual-settlement' });
      mockPrisma.auditLog.create.mockResolvedValue({});
      await service.recordSettlement('hh-1', 'manual-2', 'u2', { amount: 12, method: 'CASH' });
      expect(mockPrisma.expenseShare.updateMany).not.toHaveBeenCalled();
    });

    it('rejects settlement amount exceeding remaining debt balance', async () => {
      mockPrisma.debt.findFirst.mockResolvedValue({ id: 'd-1', amount: new Prisma.Decimal('30.00'), remainingAmount: new Prisma.Decimal('30.00'), status: 'PENDING', debtorId: 'u2', expenseId: 'exp-1' });

      await expect(
        service.recordSettlement('hh-1', 'd-1', 'u2', {
          amount: 40, // 40 > 30
          method: 'CASH',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects settlement on already fully settled debt', async () => {
      mockPrisma.debt.findFirst.mockResolvedValue({ id: 'd-1', remainingAmount: new Prisma.Decimal('0.00'), status: 'PAID', debtorId: 'u2', expenseId: 'exp-1' });

      await expect(
        service.recordSettlement('hh-1', 'd-1', 'u2', {
          amount: 10,
          method: 'CASH',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects another roommate and an owner attempting to pay the debtor debt', async () => {
      mockPrisma.debt.findFirst.mockResolvedValue({ id: 'd-1', debtorId: 'u2', expenseId: 'exp-1', remainingAmount: new Prisma.Decimal('50.00'), status: 'PENDING' });
      await expect(service.recordSettlement('hh-1', 'd-1', 'u1', { amount: 50, method: 'CASH' }))
        .rejects.toThrow(ForbiddenException);
      await expect(service.recordSettlement('hh-1', 'd-1', 'owner-1', { amount: 50, method: 'CASH' }))
        .rejects.toThrow(ForbiddenException);
      expect(mockPrisma.settlement.create).not.toHaveBeenCalled();
    });

    it('allows an active owner debtor to submit a pending claim without settling immediately', async () => {
      mockPrisma.debt.findFirst.mockResolvedValue({ id: 'd-1', debtorId: 'owner-1', creditorId: 'u1', expenseId: 'exp-1', remainingAmount: new Prisma.Decimal('50.00'), status: 'PENDING', debtor: { fullName: 'Owner' }, expense: { title: 'Groceries' } });
      mockPrisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: 'OWNER' } });
      mockPrisma.settlement.create.mockResolvedValue({ id: 'set-owner', amount: new Prisma.Decimal('50.00') });
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.recordSettlement('hh-1', 'd-1', 'owner-1', { amount: 50, method: 'CASH' });
      expect(result.debt.status).toBe('PENDING');
      expect(result.debt.remainingAmount.toString()).toBe('50');
      expect(mockPrisma.debt.updateMany).not.toHaveBeenCalled();
      expect(mockPrisma.settlement.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ userId: 'owner-1' }),
      }));
    });

    it('rejects a debt when the requested workspace does not own its expense', async () => {
      mockPrisma.debt.findFirst.mockResolvedValue(null);
      await expect(service.recordSettlement('other-household', 'd-1', 'u2', { amount: 50, method: 'CASH' }))
        .rejects.toThrow(NotFoundException);
      expect(mockPrisma.membership.findUnique).not.toHaveBeenCalled();
    });

    it('rejects providers and inactive household members', async () => {
      mockPrisma.debt.findFirst.mockResolvedValue({ id: 'd-1', debtorId: 'u2', expenseId: 'exp-1', remainingAmount: new Prisma.Decimal('50.00'), status: 'PENDING' });
      mockPrisma.membership.findUnique.mockResolvedValueOnce({ status: 'ACTIVE', role: { name: 'PROVIDER' } });
      await expect(service.recordSettlement('hh-1', 'd-1', 'u2', { amount: 50, method: 'CASH' }))
        .rejects.toThrow(ForbiddenException);
      mockPrisma.membership.findUnique.mockResolvedValueOnce({ status: 'SUSPENDED', role: { name: 'ROOMMATE' } });
      await expect(service.recordSettlement('hh-1', 'd-1', 'u2', { amount: 50, method: 'CASH' }))
        .rejects.toThrow(ForbiddenException);
    });

    it('prevents concurrent pending claims from exceeding the unclaimed balance', async () => {
      mockPrisma.debt.findFirst.mockResolvedValue({ id: 'd-1', debtorId: 'u2', expenseId: 'exp-1', remainingAmount: new Prisma.Decimal('50.00'), status: 'PENDING' });
      mockPrisma.settlement.aggregate.mockResolvedValueOnce({ _sum: { amount: new Prisma.Decimal('35.00') } });
      await expect(service.recordSettlement('hh-1', 'd-1', 'u2', { amount: 16, method: 'CASH' }))
        .rejects.toThrow(BadRequestException);
      expect(mockPrisma.settlement.create).not.toHaveBeenCalled();
    });

    it('confirms a partial payment once, updates the balance and notifies the debtor', async () => {
      mockPrisma.settlement.findFirst.mockResolvedValue({
        id: 'set-1', debtId: 'd-1', userId: 'u2', amount: new Prisma.Decimal('20.00'), status: 'PENDING',
        debt: {
          id: 'd-1', householdId: 'hh-1', debtorId: 'u2', creditorId: 'u1', source: 'MANUAL', expenseId: null,
          amount: new Prisma.Decimal('50.00'), remainingAmount: new Prisma.Decimal('50.00'), status: 'PENDING', description: 'Groceries',
          debtor: { id: 'u2', fullName: 'Bob' }, creditor: { id: 'u1', fullName: 'Alice' }, expense: null,
        },
      });
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.decideSettlement('hh-1', 'd-1', 'set-1', 'u1', 'CONFIRMED');

      expect(result.settlement.status).toBe('CONFIRMED');
      expect(result.debt.remainingAmount.toString()).toBe('30');
      expect(result.debt.status).toBe('PARTIALLY_PAID');
      expect(mockPrisma.settlement.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'set-1', debtId: 'd-1', status: 'PENDING' },
        data: expect.objectContaining({ status: 'CONFIRMED', decisionById: 'u1' }),
      }));
      expect(mockPrisma.debt.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ id: 'd-1', householdId: 'hh-1' }),
        data: { remainingAmount: new Prisma.Decimal('30.00'), status: 'PARTIALLY_PAID' },
      }));
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ userId: 'u2', message: expect.stringContaining('20.00'), dedupeKey: 'living:debt-payment:set-1:confirmed' }),
      }));
    });

    it('rejects a claim without changing the debt and preserves the reason', async () => {
      mockPrisma.settlement.findFirst.mockResolvedValue({
        id: 'set-1', debtId: 'd-1', userId: 'u2', amount: new Prisma.Decimal('20.00'), status: 'PENDING',
        debt: {
          id: 'd-1', debtorId: 'u2', creditorId: 'u1', source: 'MANUAL', expenseId: null,
          amount: new Prisma.Decimal('50'), remainingAmount: new Prisma.Decimal('50'), status: 'PENDING', description: 'Groceries',
          debtor: { id: 'u2', fullName: 'Bob' }, creditor: { id: 'u1', fullName: 'Alice' }, expense: null,
        },
      });
      mockPrisma.auditLog.create.mockResolvedValue({});
      const result = await service.decideSettlement('hh-1', 'd-1', 'set-1', 'u1', 'REJECTED', 'Not received');
      expect(result.settlement).toMatchObject({ status: 'REJECTED', rejectionReason: 'Not received' });
      expect(result.debt.remainingAmount.toString()).toBe('50');
      expect(mockPrisma.debt.updateMany).not.toHaveBeenCalled();
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ userId: 'u2', message: expect.stringContaining('Not received') }),
      }));
    });

    it('only lets the associated creditor decide and rejects repeat actions', async () => {
      mockPrisma.settlement.findFirst.mockResolvedValue({
        id: 'set-1', debtId: 'd-1', userId: 'u2', amount: new Prisma.Decimal('20'), status: 'PENDING',
        debt: { id: 'd-1', debtorId: 'u2', creditorId: 'u1', amount: new Prisma.Decimal('50'), remainingAmount: new Prisma.Decimal('50'), status: 'PENDING', source: 'MANUAL', expenseId: null, debtor: { id: 'u2', fullName: 'Bob' }, creditor: { id: 'u1', fullName: 'Alice' }, expense: null },
      });
      await expect(service.decideSettlement('hh-1', 'd-1', 'set-1', 'u2', 'CONFIRMED')).rejects.toThrow(ForbiddenException);
      await expect(service.decideSettlement('hh-1', 'd-1', 'set-1', 'u3', 'REJECTED')).rejects.toThrow(ForbiddenException);
      mockPrisma.settlement.findFirst.mockResolvedValueOnce({
        id: 'set-1', debtId: 'd-1', userId: 'u2', amount: new Prisma.Decimal('20'), status: 'CONFIRMED',
        debt: { id: 'd-1', debtorId: 'u2', creditorId: 'u1', amount: new Prisma.Decimal('50'), remainingAmount: new Prisma.Decimal('50'), status: 'PENDING', source: 'MANUAL', expenseId: null, debtor: { id: 'u2', fullName: 'Bob' }, creditor: { id: 'u1', fullName: 'Alice' }, expense: null },
      });
      await expect(service.decideSettlement('hh-1', 'd-1', 'set-1', 'u1', 'CONFIRMED')).rejects.toThrow(ConflictException);
      expect(mockPrisma.debt.updateMany).not.toHaveBeenCalled();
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

