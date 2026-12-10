import { afterEach, beforeEach } from 'vitest';
import { ChoreOccurrenceGenerationScheduler } from './chore-occurrence-generation.scheduler.js';

describe('ChoreOccurrenceGenerationScheduler monthly shopping hook', () => {
  const previousInterval = process.env.CHORE_GENERATION_INTERVAL_MS;
  let shoppingService: { ensureCurrentMonthlyLists: ReturnType<typeof vi.fn> };
  let scheduler: ChoreOccurrenceGenerationScheduler;

  beforeEach(() => {
    vi.useFakeTimers();
    process.env.CHORE_GENERATION_INTERVAL_MS = '60000';
    shoppingService = { ensureCurrentMonthlyLists: vi.fn().mockResolvedValue({ householdsEnsured: 1 }) };
    scheduler = new ChoreOccurrenceGenerationScheduler(
      { runOnce: vi.fn().mockResolvedValue(undefined) } as any,
      { runReminderNotifications: vi.fn().mockResolvedValue(undefined) } as any,
      { runReminderNotifications: vi.fn().mockResolvedValue(undefined) } as any,
      shoppingService as any,
    );
  });

  afterEach(() => {
    scheduler.onModuleDestroy();
    vi.useRealTimers();
    if (previousInterval === undefined) delete process.env.CHORE_GENERATION_INTERVAL_MS;
    else process.env.CHORE_GENERATION_INTERVAL_MS = previousInterval;
  });

  it('runs generation at startup and again on the existing scheduled interval', async () => {
    scheduler.onModuleInit();
    for (let attempt = 0; attempt < 8; attempt += 1) await Promise.resolve();
    expect(shoppingService.ensureCurrentMonthlyLists).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(60000);
    for (let attempt = 0; attempt < 8; attempt += 1) await Promise.resolve();
    expect(shoppingService.ensureCurrentMonthlyLists).toHaveBeenCalledTimes(2);
  });
});
