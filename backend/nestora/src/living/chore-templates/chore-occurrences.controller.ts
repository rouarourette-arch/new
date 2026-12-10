import {
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  ForbiddenException,
  Get,
  Injectable,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { TaskStatus } from '../../../../generated/prisma/client.js';
import { CancelChoreOccurrenceDto } from './dto/cancel-chore-occurrence.dto.js';
import { ListChoreOccurrencesDto } from './dto/list-chore-occurrences.dto.js';
import { ChoreOccurrencesService } from './chore-occurrences.service.js';

@Injectable()
export class ChoreOccurrencesWorkspaceGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      workspaceRole?: string;
      workspace?: { household?: unknown; building?: unknown };
    }>();
    if (!request.workspace?.household || request.workspace.building) {
      throw new ForbiddenException('Chore occurrences are available only in Living workspaces');
    }
    if (request.workspaceRole?.toUpperCase() === 'PROVIDER') {
      throw new ForbiddenException('Providers cannot access chore occurrences');
    }
    return true;
  }
}

@ApiTags('Living - Recurring Chore Occurrences')
@ApiBearerAuth()
@ApiCookieAuth()
@ApiParam({ name: 'workspaceId', description: 'Living household Workspace ID' })
@UseGuards(JwtAuthGuard, WorkspaceGuard, ChoreOccurrencesWorkspaceGuard)
@Controller('households/:workspaceId/chore-occurrences')
export class ChoreOccurrencesController {
  constructor(private readonly choreOccurrencesService: ChoreOccurrencesService) {}

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'List recurring chore occurrences and their lifecycle history' })
  @ApiQuery({ name: 'fromDate', required: false, example: '2026-12-01' })
  @ApiQuery({ name: 'toDate', required: false, example: '2026-12-31' })
  @ApiQuery({ name: 'status', required: false, enum: TaskStatus })
  @ApiQuery({ name: 'assignedUserId', required: false, format: 'uuid' })
  @ApiQuery({ name: 'templateId', required: false, format: 'uuid' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 50, maximum: 100 })
  @ApiOkResponse({ description: 'Workspace-scoped recurring chore occurrences retrieved' })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Query() filters: ListChoreOccurrencesDto,
  ) {
    return this.choreOccurrencesService.findAll(workspaceId, userId, filters);
  }

  @Patch(':occurrenceId/complete')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:update_status')
  @ApiOperation({ summary: 'Complete an assigned recurring chore occurrence' })
  @ApiParam({ name: 'occurrenceId', description: 'Chore occurrence ID' })
  @ApiOkResponse({ description: 'Occurrence completed and lifecycle event appended' })
  async complete(
    @Param('workspaceId') workspaceId: string,
    @Param('occurrenceId', ParseUUIDPipe) occurrenceId: string,
    @CurrentUser('id') userId: string,
  ) {
    return {
      occurrence: await this.choreOccurrencesService.complete(workspaceId, occurrenceId, userId),
    };
  }

  @Patch(':occurrenceId/cancel')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:update_status')
  @ApiOperation({ summary: 'Cancel a recurring chore occurrence without deleting its history' })
  @ApiParam({ name: 'occurrenceId', description: 'Chore occurrence ID' })
  @ApiOkResponse({ description: 'Occurrence cancelled and lifecycle event appended' })
  async cancel(
    @Param('workspaceId') workspaceId: string,
    @Param('occurrenceId', ParseUUIDPipe) occurrenceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto?: CancelChoreOccurrenceDto,
  ) {
    return {
      occurrence: await this.choreOccurrencesService.cancel(
        workspaceId,
        occurrenceId,
        userId,
        dto?.reason,
      ),
    };
  }
}
