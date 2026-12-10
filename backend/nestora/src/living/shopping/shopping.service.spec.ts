import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { afterEach } from 'vitest';
import { ShoppingService } from './shopping.service.js';

describe('ShoppingService workflow permissions', () => {
  const workspaceId = 'workspace-1';
  const monthlyList = { id: 'monthly-1', householdId: workspaceId, listType: 'MONTHLY', monthKey: '2026-12' };
  const restockList = { id: 'restock-1', householdId: workspaceId, listType: 'RESTOCK', monthKey: null };
  const item = { id: 'item-1', name: 'Milk', quantity: 2, isPurchased: false, status: 'PENDING', addedById: 'roommate-1', shoppingList: monthlyList };
  let prisma: any;
  let service: ShoppingService;
  let lockTails: Map<string, Promise<void>>;

  const setRole = (roleName: string) => {
    prisma.membership.findUnique.mockResolvedValue({ status: 'ACTIVE', role: { name: roleName, permissions: [{ code: 'shopping:manage' }] } });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-15T12:00:00.000Z'));
    prisma = {
      membership: { findUnique: vi.fn() },
      household: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn().mockResolvedValue({ workspace: { timezone: 'Africa/Tunis' } }) },
      $transaction: vi.fn(async (callback: any) => {
        const releases: Array<() => void> = [];
        const tx = Object.create(prisma);
        tx.$queryRaw = async (strings: TemplateStringsArray, lockKey: string) => {
          prisma.$queryRaw(strings, lockKey);
          const previous = lockTails.get(lockKey) ?? Promise.resolve();
          let release!: () => void;
          const locked = new Promise<void>((resolve) => { release = resolve; });
          lockTails.set(lockKey, previous.then(() => locked));
          await previous;
          releases.push(release);
          return [];
        };
        try { return await callback(tx); }
        finally { releases.forEach((release) => release()); }
      }),
      $queryRaw: vi.fn().mockResolvedValue([]),
      shoppingList: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
      shoppingItem: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
      shoppingItemHistory: { create: vi.fn() },
      user: { findUnique: vi.fn().mockResolvedValue({ fullName: 'Test Member' }) },
      auditLog: { create: vi.fn() },
    };
    lockTails = new Map();
    service = new ShoppingService(prisma);
    prisma.shoppingItemHistory.create.mockResolvedValue({});
    prisma.shoppingItem.create.mockImplementation(async ({ data }: any) => ({ id: 'carried-item', ...data }));
  });

  afterEach(() => vi.useRealTimers());

  const configureMonthlyStorage = (existingMonthly: any[] = [], restockLists: any[] = []) => {
    const monthly = [...existingMonthly];
    const restocks = [...restockLists];
    let nextListId = 0;
    let nextItemId = 0;
    prisma.shoppingList.findMany.mockImplementation(async ({ where, include }: any) => {
      if (where.listType === 'MONTHLY') return monthly.filter((list) => list.householdId === where.householdId);
      if (where.listType === 'RESTOCK') {
        return restocks.filter((list) => list.householdId === where.householdId).map((list) => ({
          ...list,
          items: (list.items ?? []).filter((candidate: any) =>
            candidate.status === include.items.where.status && candidate.isPurchased === include.items.where.isPurchased,
          ),
        }));
      }
      return [];
    });
    prisma.shoppingList.create.mockImplementation(async ({ data }: any) => {
      const list = { id: `monthly-created-${++nextListId}`, ...data, items: [] as any[] };
      monthly.push(list);
      return list;
    });
    prisma.shoppingItem.create.mockImplementation(async ({ data }: any) => {
      const created = { id: `shopping-item-${++nextItemId}`, ...data };
      monthly.find((list) => list.id === data.shoppingListId)?.items.push(created);
      return created;
    });
    return { monthly, restocks };
  };

  it('creates ROOMMATE monthly proposals as pending and records the actor', async () => {
    setRole('ROOMMATE');
    prisma.shoppingList.findFirst.mockResolvedValue(monthlyList);
    prisma.shoppingItem.create.mockResolvedValue({ ...item, addedBy: { id: 'roommate-1', fullName: 'Test Member' } });
    const created = await service.addItem(workspaceId, monthlyList.id, 'roommate-1', { name: 'Milk', quantity: 2 });
    expect(created.status).toBe('PENDING');
    expect(prisma.shoppingItemHistory.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'PROPOSED', actorId: 'roommate-1' }) }));
  });

  it('allows OWNER approval and rejection and appends each review action', async () => {
    setRole('OWNER');
    prisma.shoppingItem.findFirst.mockResolvedValue(item);
    prisma.shoppingList.findFirst.mockResolvedValue(monthlyList);
    prisma.shoppingItem.update.mockImplementation(async ({ data }: any) => ({ ...item, ...data }));
    expect((await service.reviewItem(workspaceId, monthlyList.id, item.id, 'owner-1', true)).status).toBe('APPROVED');
    expect((await service.reviewItem(workspaceId, monthlyList.id, item.id, 'owner-1', false)).status).toBe('REJECTED');
    expect(prisma.shoppingItemHistory.create.mock.calls.map((call: any[]) => call[0].data.action)).toEqual(['APPROVED', 'REJECTED']);
  });

  it('prevents ROOMMATE approval and edits to an approved monthly item', async () => {
    setRole('ROOMMATE');
    await expect(service.reviewItem(workspaceId, monthlyList.id, item.id, 'roommate-1', true)).rejects.toBeInstanceOf(ForbiddenException);
    prisma.shoppingItem.findFirst.mockResolvedValue({ ...item, status: 'APPROVED' });
    await expect(service.updateItem(workspaceId, monthlyList.id, item.id, 'roommate-1', { name: 'New milk' })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('excludes PROVIDER membership from shopping writes even if a permission is present', async () => {
    setRole('PROVIDER');
    await expect(service.createList(workspaceId, 'provider-1', { name: 'Monthly', listType: 'MONTHLY', monthKey: '2026-12' }))
      .rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.addItem(workspaceId, monthlyList.id, 'provider-1', { name: 'Milk', quantity: 1 }))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.shoppingList.create).not.toHaveBeenCalled();
    expect(prisma.shoppingItem.create).not.toHaveBeenCalled();
  });

  it('allows ROOMMATE to edit and remove only their own pending monthly proposals', async () => {
    setRole('ROOMMATE');
    prisma.shoppingItem.findFirst.mockResolvedValue(item);
    prisma.shoppingItem.update.mockResolvedValue({ ...item, name: 'Oat milk' });
    await service.updateItem(workspaceId, monthlyList.id, item.id, 'roommate-1', { name: 'Oat milk' });
    expect(prisma.shoppingItemHistory.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'UPDATED' }) }));
    prisma.shoppingItem.delete.mockResolvedValue(item);
    await service.deleteItem(workspaceId, monthlyList.id, item.id, 'roommate-1');
    expect(prisma.shoppingItemHistory.create.mock.calls.at(-1)?.[0].data.action).toBe('REMOVED');
    prisma.shoppingItem.findFirst.mockResolvedValue({ ...item, addedById: 'another-roommate' });
    await expect(service.deleteItem(workspaceId, monthlyList.id, item.id, 'roommate-1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('lets ROOMMATE manage only their own Restock items and logs purchase/restoration', async () => {
    setRole('ROOMMATE');
    prisma.shoppingItem.findFirst
      .mockResolvedValueOnce({ ...item, status: 'APPROVED', isPurchased: false, shoppingList: restockList })
      .mockResolvedValueOnce({ ...item, status: 'APPROVED', isPurchased: true, shoppingList: restockList });
    prisma.shoppingItem.update.mockImplementation(async ({ data }: any) => ({ ...item, ...data }));
    await service.updateItem(workspaceId, restockList.id, item.id, 'roommate-1', { isPurchased: true });
    await service.updateItem(workspaceId, restockList.id, item.id, 'roommate-1', { isPurchased: false });
    expect(prisma.shoppingItemHistory.create.mock.calls.map((call: any[]) => call[0].data.action)).toEqual(['PURCHASED', 'RESTORED']);
    prisma.shoppingItem.findFirst.mockResolvedValue({ ...item, addedById: 'another-roommate', shoppingList: restockList });
    await expect(service.updateItem(workspaceId, restockList.id, item.id, 'roommate-1', { name: 'Other item' })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('computes month keys in the household timezone at month boundaries', () => {
    const instant = new Date('2026-12-01T00:30:00.000Z');
    expect(ShoppingService.monthKeyForDate(instant, 'Africa/Tunis')).toBe('2026-12');
    expect(ShoppingService.monthKeyForDate(instant, 'America/Los_Angeles')).toBe('2026-11');
  });

  it('initializes all four months from the latest eligible Restock list when no monthly list exists', async () => {
    const { monthly, restocks } = configureMonthlyStorage([], [{
      id: 'restock-seed', householdId: workspaceId, listType: 'RESTOCK', name: 'Weekly shopping',
      items: [
        { id: 'milk', name: 'Milk', quantity: 2, addedById: 'owner-1', status: 'APPROVED', isPurchased: false },
        { id: 'coffee', name: 'Coffee', quantity: 1, addedById: 'owner-1', status: 'APPROVED', isPurchased: true },
        { id: 'oil', name: 'Olive oil', quantity: 1, addedById: 'roommate-1', status: 'PENDING', isPurchased: false },
        { id: 'snacks', name: 'Snacks', quantity: 1, addedById: 'roommate-1', status: 'REJECTED', isPurchased: false },
      ],
    }, {
      id: 'older-restock', householdId: workspaceId, listType: 'RESTOCK', name: 'Older shopping',
      items: [{ id: 'oats', name: 'Oats', quantity: 1, addedById: 'owner-1', status: 'APPROVED', isPurchased: false }],
    }]);
    prisma.household.findMany.mockResolvedValue([{ workspaceId, workspace: { timezone: 'Africa/Tunis' } }]);

    await expect(service.ensureCurrentMonthlyLists(new Date('2027-01-01T00:30:00.000Z')))
      .resolves.toEqual({ householdsEnsured: 1 });

    expect(monthly.map((list) => list.monthKey)).toEqual(['2026-12', '2027-01', '2027-02', '2027-03']);
    expect(monthly).toHaveLength(4);
    expect(monthly.every((list) => list.items.length === 1)).toBe(true);
    expect(monthly.every((list) => list.items[0].name === 'Milk' && Number(list.items[0].quantity) === 2)).toBe(true);
    expect(new Set(monthly.map((list) => list.items[0].id)).size).toBe(4);
    expect(restocks[0].items).toHaveLength(4);
    expect(prisma.shoppingList.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { householdId: workspaceId, listType: 'RESTOCK' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }));
    expect(prisma.shoppingItemHistory.create).not.toHaveBeenCalled();
    expect(prisma.shoppingList.delete).not.toHaveBeenCalled();

    await service.ensureCurrentMonthlyLists(new Date('2027-01-01T00:30:00.000Z'));
    expect(monthly).toHaveLength(4);
    expect(prisma.shoppingList.create).toHaveBeenCalledTimes(4);
    expect(prisma.shoppingItem.create).toHaveBeenCalledTimes(4);
  });

  it('backfills an empty previous month from the current monthly source without replacing existing history', async () => {
    const existingNovember = { id: 'november', householdId: workspaceId, listType: 'MONTHLY', monthKey: '2026-11', items: [] as any[] };
    const existingDecember = {
      id: 'december', householdId: workspaceId, listType: 'MONTHLY', monthKey: '2026-12',
      items: [
        { id: 'oat-milk', name: 'Oat milk', quantity: 3, addedById: 'owner-1', status: 'APPROVED', isPurchased: false },
        { id: 'coffee', name: 'Coffee', quantity: 2, addedById: 'roommate-1', status: 'APPROVED', isPurchased: true },
        { id: 'proposal', name: 'Olive oil', quantity: 1, addedById: 'roommate-1', status: 'PENDING', isPurchased: false },
        { id: 'rejected', name: 'Snacks', quantity: 1, addedById: 'roommate-1', status: 'REJECTED', isPurchased: false },
      ],
    };
    const originalDecemberItems = [...existingDecember.items];
    const { monthly } = configureMonthlyStorage([existingNovember, existingDecember]);
    prisma.household.findMany.mockResolvedValue([{ workspaceId, workspace: { timezone: 'Africa/Tunis' } }]);

    await service.ensureCurrentMonthlyLists(new Date('2026-12-15T12:00:00.000Z'));

    expect(monthly.map((list) => list.monthKey)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(existingNovember.id).toBe('november');
    expect(existingNovember.items.map((entry) => entry.name)).toEqual(['Oat milk']);
    expect(existingDecember.items).toEqual(originalDecemberItems);
    expect(monthly.find((list) => list.monthKey === '2027-01')?.items.map((entry) => entry.name)).toEqual(['Oat milk']);
    expect(monthly.find((list) => list.monthKey === '2027-02')?.items.map((entry) => entry.name)).toEqual(['Oat milk']);
    const novemberCopy = existingNovember.items[0];
    const januaryCopy = monthly.find((list) => list.monthKey === '2027-01')!.items[0];
    expect(novemberCopy.id).not.toBe(januaryCopy.id);
    novemberCopy.name = 'Changed in November';
    expect(januaryCopy.name).toBe('Oat milk');
    expect(prisma.shoppingItemHistory.create).not.toHaveBeenCalled();
    expect(prisma.shoppingItem.delete).not.toHaveBeenCalled();
  });

  it('skips without creating empty lists when no eligible source items exist', async () => {
    configureMonthlyStorage([], [{
      id: 'restock-empty', householdId: workspaceId, listType: 'RESTOCK', items: [
        { id: 'bought', name: 'Already bought', quantity: 1, status: 'APPROVED', isPurchased: true },
        { id: 'proposal', name: 'Pending', quantity: 1, status: 'PENDING', isPurchased: false },
      ],
    }]);
    prisma.household.findMany.mockResolvedValue([{ workspaceId, workspace: { timezone: 'Africa/Tunis' } }]);

    await expect(service.ensureCurrentMonthlyLists(new Date('2026-12-15T12:00:00.000Z')))
      .resolves.toEqual({ householdsEnsured: 1 });
    expect(prisma.shoppingList.create).not.toHaveBeenCalled();
  });

  it('uses workspace timezone and serializes concurrent generation across restart-like runs', async () => {
    const households = [
      { workspaceId: 'tunis-home', workspace: { timezone: 'Africa/Tunis' } },
      { workspaceId: 'los-angeles-home', workspace: { timezone: 'America/Los_Angeles' } },
    ];
    prisma.household.findMany.mockResolvedValue(households);
    const { monthly } = configureMonthlyStorage([], households.map(({ workspaceId }) => ({
      id: `restock-${workspaceId}`, householdId: workspaceId, listType: 'RESTOCK',
      items: [{ id: `milk-${workspaceId}`, name: 'Milk', quantity: 2, status: 'APPROVED', isPurchased: false, addedById: 'owner-1' }],
    })));
    const boundary = new Date('2026-12-31T23:30:00.000Z');

    await Promise.all([
      service.ensureCurrentMonthlyLists(boundary),
      service.ensureCurrentMonthlyLists(boundary),
    ]);

    const tunisMonths = monthly.filter((list) => list.householdId === 'tunis-home').map((list) => list.monthKey).sort();
    const laMonths = monthly.filter((list) => list.householdId === 'los-angeles-home').map((list) => list.monthKey).sort();
    expect(tunisMonths).toEqual(['2026-12', '2027-01', '2027-02', '2027-03']);
    expect(laMonths).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(monthly).toHaveLength(8);
    expect(monthly.every((list) => list.items.length === 1)).toBe(true);
    expect(prisma.shoppingList.create).toHaveBeenCalledTimes(8);
    expect(prisma.shoppingItem.create).toHaveBeenCalledTimes(8);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(4);
  });

  it('keeps previous monthly lists read-only and leaves Restock creation unchanged', async () => {
    setRole('OWNER');
    prisma.shoppingList.findFirst.mockResolvedValue({ ...monthlyList, monthKey: '2026-11' });
    await expect(service.updateList(workspaceId, monthlyList.id, 'owner-1', { name: 'Old list' }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.shoppingList.update).not.toHaveBeenCalled();

    configureMonthlyStorage([], [{ id: 'restock-seed', householdId: workspaceId, listType: 'RESTOCK', items: [{ name: 'Milk', quantity: 1, status: 'APPROVED', isPurchased: false }] }]);
    prisma.shoppingList.create.mockResolvedValue(restockList);
    await service.createList(workspaceId, 'owner-1', { name: 'Pantry Restock' });
    expect(prisma.shoppingList.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ name: 'Pantry Restock', listType: 'RESTOCK', monthKey: null }),
    }));
  });
});
