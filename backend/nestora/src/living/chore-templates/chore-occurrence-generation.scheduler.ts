import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ChoreOccurrenceGenerationService } from './chore-occurrence-generation.service.js';
import { BillsService } from '../bills/bills.service.js';
import { RemindersService } from '../reminders/reminders.service.js';
import { ShoppingService } from '../shopping/shopping.service.js';

const DEFAULT_INTERVAL_MS = 15 * 60 * 1000;
const MIN_INTERVAL_MS = 60 * 1000;
const MAX_INTERVAL_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class ChoreOccurrenceGenerationScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ChoreOccurrenceGenerationScheduler.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly generationService: ChoreOccurrenceGenerationService,
    private readonly billsService: BillsService,
    private readonly remindersService: RemindersService,
    private readonly shoppingService: ShoppingService,
  ) {}

  onModuleInit() {
    const intervalMs = this.readIntervalMs();
    this.timer = setInterval(() => void this.runScheduledGeneration(), intervalMs);
    this.timer.unref();
    void this.runScheduledGeneration();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  private async runScheduledGeneration() {
    if (this.running) return;
    this.running = true;
    try {
      try {
        await this.generationService.runOnce();
      } catch (error) {
        const message = error instanceof Error ? error.message.slice(0, 300) : 'Unknown error';
        this.logger.error(`Scheduled chore occurrence generation failed: ${message}`);
      }
      try {
        await this.billsService.runReminderNotifications();
      } catch (error) {
        const message = error instanceof Error ? error.message.slice(0, 300) : 'Unknown error';
        this.logger.error(`Scheduled bill reminder delivery failed: ${message}`);
      }
      try {
        await this.remindersService.runReminderNotifications();
      } catch (error) {
        const message = error instanceof Error ? error.message.slice(0, 300) : 'Unknown error';
        this.logger.error(`Scheduled household reminder delivery failed: ${message}`);
      }
      try {
        await this.shoppingService.ensureCurrentMonthlyLists();
      } catch (error) {
        const message = error instanceof Error ? error.message.slice(0, 300) : 'Unknown error';
        this.logger.error(`Scheduled monthly shopping renewal failed: ${message}`);
      }
    } finally {
      this.running = false;
    }
  }

  private readIntervalMs() {
    const configured = Number(process.env.CHORE_GENERATION_INTERVAL_MS ?? DEFAULT_INTERVAL_MS);
    if (Number.isInteger(configured) && configured >= MIN_INTERVAL_MS && configured <= MAX_INTERVAL_MS) {
      return configured;
    }
    this.logger.warn(`Invalid CHORE_GENERATION_INTERVAL_MS; using ${DEFAULT_INTERVAL_MS}`);
    return DEFAULT_INTERVAL_MS;
  }
}
