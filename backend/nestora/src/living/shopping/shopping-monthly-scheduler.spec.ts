import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChoreOccurrenceGenerationScheduler } from '../chore-templates/chore-occurrence-generation.scheduler.js';
import { ShoppingService } from './shopping.service.js';

describe('Monthly Shopping Generation via ChoreOccurrenceGenerationScheduler', () => {
  let prisma: any;
  let shoppingService: ShoppingService;
  let scheduler: ChoreOccurrenceGenerationScheduler;
  let generationService: { runOnce: ReturnType<typeof vi.fn> };
  let billsService: { runReminderNotifications: ReturnType<typeof vi.fn> };
  let remindersService: { runReminderNotifications: ReturnType<typeof vi.fn> };

  function setupStorage(
    households: Array<{ workspaceId: string; status?: string; timezone: string }>,
    initialMonthly: Array<any>,
    initialRestock: Array<any> = [],
  ) {
    const monthly = initialMonthly.map((l) => ({ ...l, items: [...(l.items ?? [])] }));
    const restocks = initialRestock.map((l) => ({ ...l, items: [...(l.items ?? [])] }));
    let listSeq = 0;
    let itemSeq = 0;

    prisma.household.findMany.mockImplementation(async ({ where }: any) => {
      const requiredStatus = where?.workspace?.status;
      return households
        .filter((h) => !requiredStatus || (h.status ?? 'ACTIVE') === requiredStatus)
        .map((h) => ({ workspaceId: h.workspaceId, workspace: { timezone: h.timezone } }));
    });

    prisma.shoppingList.findMany.mockImplementation(async ({ where, include }: any) => {
      if (where.listType === 'MONTHLY') {
        return monthly
          .filter((l) => l.householdId === where.householdId)
          .map((l) => ({ ...l, items: [...l.items] }));
      }
      if (where.listType === 'RESTOCK') {
        return restocks
          .filter((l) => l.householdId === where.householdId)
          .map((l) => ({
            ...l,
            items: l.items.filter(
              (item: any) =>
                item.status === include?.items?.where?.status &&
                item.isPurchased === include?.items?.where?.isPurchased,
            ),
          }));
      }
      return [];
    });

    prisma.shoppingList.create.mockImplementation(async ({ data }: any) => {
      const created = { id: `gen-list-${++listSeq}`, ...data, items: [] as any[] };
      monthly.push(created);
      return created;
    });

    prisma.shoppingItem.create.mockImplementation(async ({ data }: any) => {
      const created = { id: `gen-item-${++itemSeq}`, ...data };
      const target = monthly.find((l) => l.id === data.shoppingListId);
      if (target) target.items.push(created);
      return created;
    });

    return { monthly, restocks };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    prisma = {
      household: { findMany: vi.fn(), findUnique: vi.fn() },
      shoppingList: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
      shoppingItem: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
      shoppingItemHistory: { create: vi.fn() },
      $queryRaw: vi.fn().mockResolvedValue([]),
      $transaction: vi.fn(async (cb: any) => cb(prisma)),
    };

    shoppingService = new ShoppingService(prisma);
    generationService = { runOnce: vi.fn().mockResolvedValue(undefined) };
    billsService = { runReminderNotifications: vi.fn().mockResolvedValue(undefined) };
    remindersService = { runReminderNotifications: vi.fn().mockResolvedValue(undefined) };

    scheduler = new ChoreOccurrenceGenerationScheduler(
      generationService as any,
      billsService as any,
      remindersService as any,
      shoppingService,
    );
  });

  afterEach(() => {
    scheduler.onModuleDestroy();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('runs on startup and automatically generates the next month when the clock crosses into January, idempotently', async () => {
    const workspaceId = '10000000-0000-4000-8000-000000000001';
    const decemberItems = [
      { id: 'dec-milk', name: 'Milk', quantity: 2, isPurchased: false, status: 'APPROVED', addedById: 'owner-1' },
      { id: 'dec-bread', name: 'Bread', quantity: 1, isPurchased: false, status: 'APPROVED', addedById: 'owner-1' },
      { id: 'dec-coffee', name: 'Coffee beans', quantity: 2, isPurchased: true, status: 'APPROVED', addedById: 'owner-1' },
      { id: 'dec-pending', name: 'Olive oil', quantity: 1, isPurchased: false, status: 'PENDING', addedById: 'rm-1' },
      { id: 'dec-rejected', name: 'Party snacks', quantity: 1, isPurchased: false, status: 'REJECTED', addedById: 'rm-2' },
    ];
    const restockItems = [
      { id: 'restock-1', name: 'LED bulbs', quantity: 4, isPurchased: true, status: 'APPROVED', addedById: 'rm-2' },
    ];

    const { monthly, restocks } = setupStorage(
      [{ workspaceId, status: 'ACTIVE', timezone: 'Africa/Tunis' }],
      [{ id: 'list-dec', householdId: workspaceId, listType: 'MONTHLY', monthKey: '2026-12', items: decemberItems }],
      [{ id: 'list-restock', householdId: workspaceId, listType: 'RESTOCK', items: restockItems }],
    );

    // 1. Startup in December 2026
    vi.setSystemTime(new Date('2026-12-15T12:00:00.000Z'));
    scheduler.onModuleInit();
    await vi.advanceTimersByTimeAsync(0);

    expect(monthly.map((l) => l.monthKey)).toEqual(['2026-12', '2026-11', '2027-01', '2027-02']);
    const janFromDec = monthly.find((l) => l.monthKey === '2027-01')!;
    expect(janFromDec.items.map((i: any) => i.name)).toEqual(['Milk', 'Bread']);
    expect(janFromDec.items.every((i: any) => i.isPurchased === false && i.status === 'APPROVED')).toBe(true);
    expect(janFromDec.items[0].quantity).toBe(2);
    expect(janFromDec.items[0].addedById).toBe('owner-1');
    // Independent item IDs
    expect(janFromDec.items[0].id).not.toBe('dec-milk');

    // 2. Advance clock to January 2027 and trigger the real 15-minute scheduled interval
    vi.setSystemTime(new Date('2027-01-01T00:15:00.000Z'));
    await vi.advanceTimersByTimeAsync(15 * 60 * 1000);

    // Window shifts to 2026-12 .. 2027-03 -> 2027-03 is automatically created & populated
    expect(monthly.map((l) => l.monthKey)).toEqual(['2026-12', '2026-11', '2027-01', '2027-02', '2027-03']);
    const marList = monthly.find((l) => l.monthKey === '2027-03')!;
    expect(marList.items.map((i: any) => i.name)).toEqual(['Milk', 'Bread']);

    // Previous month (2026-12) and Restock remain untouched
    const decList = monthly.find((l) => l.monthKey === '2026-12')!;
    expect(decList.items).toHaveLength(5);
    expect(restocks[0].items).toHaveLength(1);
    expect(restocks[0].items[0].id).toBe('restock-1');

    // 3. Trigger another 15-minute cycle in January -> idempotent (no duplicate lists or items)
    const countBefore = monthly.length;
    const totalItemsBefore = monthly.reduce((acc, l) => acc + l.items.length, 0);
    await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
    expect(monthly).toHaveLength(countBefore);
    expect(monthly.reduce((acc, l) => acc + l.items.length, 0)).toBe(totalItemsBefore);
  });

  it('discovers only ACTIVE Living workspaces and honors distinct workspace timezones', async () => {
    const { monthly } = setupStorage(
      [
        { workspaceId: 'tunis-ws', status: 'ACTIVE', timezone: 'Africa/Tunis' },
        { workspaceId: 'la-ws', status: 'ACTIVE', timezone: 'America/Los_Angeles' },
        { workspaceId: 'archived-ws', status: 'ARCHIVED', timezone: 'UTC' },
      ],
      [],
      [
        { id: 'r-tunis', householdId: 'tunis-ws', listType: 'RESTOCK', items: [{ id: 't1', name: 'Milk', quantity: 2, status: 'APPROVED', isPurchased: false, addedById: 'u1' }] },
        { id: 'r-la', householdId: 'la-ws', listType: 'RESTOCK', items: [{ id: 'l1', name: 'Eggs', quantity: 6, status: 'APPROVED', isPurchased: false, addedById: 'u2' }] },
        { id: 'r-arch', householdId: 'archived-ws', listType: 'RESTOCK', items: [{ id: 'a1', name: 'Bread', quantity: 1, status: 'APPROVED', isPurchased: false, addedById: 'u3' }] },
      ],
    );

    // 2026-12-31 23:30 UTC is 2027-01-01 00:30 in Africa/Tunis, but 2026-12-31 15:30 in America/Los_Angeles
    vi.setSystemTime(new Date('2026-12-31T23:30:00.000Z'));
    scheduler.onModuleInit();
    await vi.advanceTimersByTimeAsync(0);

    expect(monthly.filter((l) => l.householdId === 'tunis-ws').map((l) => l.monthKey).sort())
      .toEqual(['2026-12', '2027-01', '2027-02', '2027-03']);
    expect(monthly.filter((l) => l.householdId === 'la-ws').map((l) => l.monthKey).sort())
      .toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(monthly.filter((l) => l.householdId === 'archived-ws')).toHaveLength(0);
  });

  it('skips empty workspaces without creating lists or logging an error, and logs real failures', async () => {
    const { monthly } = setupStorage([{ workspaceId: 'empty-ws', status: 'ACTIVE', timezone: 'Africa/Tunis' }], [], []);
    const errorSpy = vi.spyOn((scheduler as any).logger, 'error').mockImplementation(() => {});

    vi.setSystemTime(new Date('2026-12-15T12:00:00.000Z'));
    scheduler.onModuleInit();
    await vi.advanceTimersByTimeAsync(0);

    expect(monthly).toHaveLength(0);
    expect(errorSpy).not.toHaveBeenCalled();

    prisma.$transaction.mockRejectedValueOnce(new Error('DB connection lost'));
    await vi.advanceTimersByTimeAsync(15 * 60 * 1000);

    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('Scheduled monthly shopping renewal failed:'),
    );
  });
});
