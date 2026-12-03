import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import {
  UserJoinRequestsController,
  WorkspaceJoinRequestsController,
} from './join-requests.controller.js';
import { JoinRequestsService } from './join-requests.service.js';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [UserJoinRequestsController, WorkspaceJoinRequestsController],
  providers: [JoinRequestsService],
  exports: [JoinRequestsService],
})
export class JoinRequestsModule {}
