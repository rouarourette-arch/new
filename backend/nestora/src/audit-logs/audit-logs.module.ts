import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { AuditLogsService } from './audit-logs.service.js';
import { WorkspaceAuditLogsController } from './workspace-audit-logs.controller.js';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [WorkspaceAuditLogsController],
  providers: [AuditLogsService],
  exports: [AuditLogsService],
})
export class AuditLogsModule {}
