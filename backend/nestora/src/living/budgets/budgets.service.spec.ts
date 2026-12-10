import { BudgetsService } from './budgets.service.js';

describe('BudgetsService', () => {
  let service: BudgetsService;
  let prisma: any;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T12:00:00.000Z'));
    prisma = {
      workspace: { findUnique: vi.fn().mockResolvedValue({ timezone: 'Africa/Tunis' }) },
      budget: { findMany: vi.fn(), create: vi.fn(), findFirst: vi.fn(), update: vi.fn(), delete: vi.fn() },
      householdExpense: { findMany: vi.fn() },
      auditLog: { create: vi.fn() },
    };
    service = new BudgetsService(prisma);
  });

  afterEach(() => vi.useRealTimers());

  it('loads persisted cap IDs and calculates monthly category spend with normalized matching and inclusive dates', async () => {
    const startDate = new Date('2026-12-01T00:00:00.000Z');
    const endDate = new Date('2026-12-31T00:00:00.000Z');
    prisma.budget.findMany.mockResolvedValue([{ id: 'preserved-cap-id', name: 'Groceries', amount: 100, period: 'MONTHLY', startDate, endDate }]);
    prisma.householdExpense.findMany.mockResolvedValue([
      { id: 'e1', category: 'GROCERIES', amount: 42.5, expenseDate: new Date('2026-12-01T00:00:00.000Z') },
      { id: 'e2', category: 'g r o c e r i e s', amount: 7.5, expenseDate: endDate },
      { id: 'e3', category: 'UTILITIES', amount: 500, expenseDate: endDate },
      { id: 'e4', category: 'GROCERIES', amount: 900, expenseDate: new Date('2027-01-01T00:00:00.000Z') },
    ]);

    const [result] = await service.findAll('living-1');

    expect(prisma.budget.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { householdId: 'living-1' } }));
    expect(prisma.householdExpense.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { householdId: 'living-1', expenseDate: { gte: startDate, lte: endDate } },
    }));
    expect(result).toMatchObject({ id: 'preserved-cap-id', actualSpent: 50, remaining: 50, utilizationPercentage: 50, isOverBudget: false });
  });

  it('calculates quarter-period household-wide caps across all categories without counting unrelated workspace expenses', async () => {
    const startDate = new Date('2026-10-01T00:00:00.000Z');
    const endDate = new Date('2026-12-31T00:00:00.000Z');
    prisma.budget.findMany.mockResolvedValue([{ id: 'quarter-id', name: 'Monthly household budget', amount: 1200, period: 'QUARTERLY', startDate, endDate }]);
    prisma.householdExpense.findMany.mockResolvedValue([
      { id: 'x1', category: 'GROCERIES', amount: 800, expenseDate: new Date('2026-10-10T00:00:00.000Z') },
      { id: 'x2', category: 'Utilities & Bills', amount: 450, expenseDate: new Date('2026-12-31T00:00:00.000Z') },
      { id: 'x3', category: 'GROCERIES', amount: 900, expenseDate: new Date('2026-09-30T00:00:00.000Z') },
    ]);

    const [result] = await service.findAll('living-1');
    expect(result).toMatchObject({ id: 'quarter-id', actualSpent: 1250, remaining: 0, utilizationPercentage: 104.17, isOverBudget: true });
    expect(prisma.householdExpense.findMany.mock.calls[0][0].where.householdId).toBe('living-1');
  });

  it('calculates quarterly category spend and only queries expenses once for the workspace', async () => {
    const startDate = new Date('2026-10-01T00:00:00.000Z');
    const endDate = new Date('2026-12-31T00:00:00.000Z');
    prisma.budget.findMany.mockResolvedValue([{ id: 'q-groceries', name: 'Groceries', amount: 400, period: 'QUARTERLY', startDate, endDate }]);
    prisma.householdExpense.findMany.mockResolvedValue([
      { id: 'q1', category: 'groceries', amount: 410, expenseDate: new Date('2026-11-30T00:00:00.000Z') },
    ]);
    const [result] = await service.findAll('living-q');
    expect(result).toMatchObject({ actualSpent: 410, isOverBudget: true, remaining: 0 });
    expect(prisma.householdExpense.findMany).toHaveBeenCalledTimes(1);
  });

  it('uses the workspace timezone to select the monthly calendar period at a UTC month boundary', async () => {
    vi.setSystemTime(new Date('2026-12-01T00:30:00.000Z'));
    prisma.workspace.findUnique.mockResolvedValue({ timezone: 'America/Los_Angeles' });
    const startDate = new Date('2026-11-01T00:00:00.000Z');
    const endDate = new Date('2026-12-31T00:00:00.000Z');
    prisma.budget.findMany.mockResolvedValue([{ id: 'timezone-month', name: 'Groceries', amount: 100, period: 'MONTHLY', startDate, endDate }]);
    prisma.householdExpense.findMany.mockResolvedValue([
      { id: 'nov', category: 'GROCERIES', amount: 40, expenseDate: new Date('2026-11-30T00:00:00.000Z') },
      { id: 'dec', category: 'GROCERIES', amount: 60, expenseDate: new Date('2026-12-01T00:00:00.000Z') },
    ]);
    const [result] = await service.findAll('timezone-workspace');
    expect(prisma.workspace.findUnique).toHaveBeenCalledWith({ where: { id: 'timezone-workspace' }, select: { timezone: true } });
    expect(prisma.householdExpense.findMany.mock.calls[0][0].where.expenseDate).toEqual({
      gte: new Date('2026-11-01T00:00:00.000Z'), lte: new Date('2026-11-30T00:00:00.000Z'),
    });
    expect(result.actualSpent).toBe(40);
  });

  it('reflects persisted expense creation, edits, and deletion on the next progress read', async () => {
    const startDate = new Date('2026-12-01T00:00:00.000Z');
    const endDate = new Date('2026-12-31T00:00:00.000Z');
    prisma.budget.findMany.mockResolvedValue([{ id: 'live-cap', name: 'Groceries', amount: 100, period: 'MONTHLY', startDate, endDate }]);
    let persistedExpenses: any[] = [];
    prisma.householdExpense.findMany.mockImplementation(async () => persistedExpenses);

    expect((await service.findAll('living-1'))[0].actualSpent).toBe(0);
    persistedExpenses = [{ id: 'expense-1', category: 'GROCERIES', amount: 25, expenseDate: new Date('2026-12-03T00:00:00.000Z') }];
    expect((await service.findAll('living-1'))[0].actualSpent).toBe(25);
    persistedExpenses = [{ ...persistedExpenses[0], amount: 70, category: 'groceries' }];
    expect((await service.findAll('living-1'))[0].actualSpent).toBe(70);
    persistedExpenses = [];
    expect((await service.findAll('living-1'))[0].actualSpent).toBe(0);
  });

  it('does not aggregate expenses for an empty workspace and preserves workspace scoping', async () => {
    prisma.budget.findMany.mockResolvedValue([]);
    await expect(service.findAll('living-empty')).resolves.toEqual([]);
    expect(prisma.householdExpense.findMany).not.toHaveBeenCalled();
  });

  it('audits cap updates and deletions with the responsible user and preserves existing IDs', async () => {
    prisma.budget.findFirst.mockResolvedValue({ id: 'budget-1', name: 'Groceries', startDate: new Date('2026-12-01'), endDate: new Date('2026-12-31') });
    prisma.budget.update.mockResolvedValue({ id: 'budget-1' });
    await service.update('ws-1', 'budget-1', 'owner-1', { name: 'Food' });
    expect(prisma.budget.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'budget-1' } }));
    expect(prisma.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: 'BUDGET_UPDATED', entityType: 'BUDGET', entityId: 'budget-1', userId: 'owner-1', workspaceId: 'ws-1' }) });

    await service.delete('ws-1', 'budget-1', 'owner-1');
    expect(prisma.auditLog.create).toHaveBeenLastCalledWith({ data: expect.objectContaining({ action: 'BUDGET_DELETED', entityId: 'budget-1', userId: 'owner-1', workspaceId: 'ws-1' }) });
  });
});
