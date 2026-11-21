import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { AuditLogsModule } from '../audit-logs/audit-logs.module.js';
import { PlatformAdminController } from './admin.controller.js';
import { PlatformAdminService } from './admin.service.js';
import { PlatformAdminGuard } from '../common/guards/platform-admin.guard.js';

@Module({
  imports: [PrismaModule, AuthModule, AuditLogsModule],
  controllers: [PlatformAdminController],
  providers: [PlatformAdminService, PlatformAdminGuard],
  exports: [PlatformAdminService, PlatformAdminGuard],
})
export class PlatformAdminModule {}
