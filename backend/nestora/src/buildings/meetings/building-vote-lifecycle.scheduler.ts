import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { MeetingsService } from './meetings.service.js';

@Injectable()
export class BuildingVoteLifecycleScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BuildingVoteLifecycleScheduler.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly meetings: MeetingsService) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      void this.meetings.advanceVoteLifecycle().catch((error) => {
        this.logger.warn(`Could not advance building vote lifecycle: ${error instanceof Error ? error.message : 'unknown error'}`);
      });
    }, 30_000);
    this.timer.unref?.();
    void this.meetings.advanceVoteLifecycle().catch((error) => {
      this.logger.warn(`Could not advance building vote lifecycle: ${error instanceof Error ? error.message : 'unknown error'}`);
    });
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
}
