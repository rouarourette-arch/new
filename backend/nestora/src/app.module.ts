import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { UsersModule } from './users/users.module.js';
import { WorkspacesModule } from './workspaces/workspaces.module.js';
import { RolesModule } from './roles/roles.module.js';
import { InvitationsModule } from './invitations/invitations.module.js';
import { MembershipsModule } from './memberships/memberships.module.js';
import { LivingModule } from './living/living.module.js';
import { BuildingsModule } from './buildings/buildings.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { AuditLogsModule } from './audit-logs/audit-logs.module.js';
import { PlatformAdminModule } from './admin/admin.module.js';
import { JoinRequestsModule } from './join-requests/join-requests.module.js';
import { ProvidersModule } from './providers/providers.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../.env', '.env'],
    }),
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'nestora',
    }),
    PrismaModule,
    AuthModule,
    UsersModule,
    WorkspacesModule,
    RolesModule,
    InvitationsModule,
    MembershipsModule,
    LivingModule,
    BuildingsModule,
    NotificationsModule,
    AuditLogsModule,
    PlatformAdminModule,
    JoinRequestsModule,
    ProvidersModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
