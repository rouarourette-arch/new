import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AuthModule } from '../../auth/auth.module.js';
import { ContributionPointsService } from './contribution-points.service.js';
import { ContributionPointsController } from './contribution-points.controller.js';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [ContributionPointsController],
  providers: [ContributionPointsService],
  exports: [ContributionPointsService],
})
export class ContributionPointsModule {}
