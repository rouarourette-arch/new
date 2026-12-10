import {
  Body,
  CanActivate,
  Controller,
  Delete,
  ExecutionContext,
  ForbiddenException,
  Get,
  Injectable,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { TasksService } from './tasks.service.js';
import { CreateTaskDto } from './dto/create-task.dto.js';
import { UpdateTaskDto } from './dto/update-task.dto.js';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { TaskStatus } from '../../../../generated/prisma/client.js';

/** Tasks are never available to Provider memberships, even if a custom role is misconfigured. */
@Injectable()
export class TasksWorkspaceRoleGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ workspaceRole?: string }>();
    if (request.workspaceRole?.toUpperCase() === 'PROVIDER') {
      throw new ForbiddenException('Providers cannot access household tasks');
    }
    return true;
  }
}

@ApiTags('Living - Tasks & Chores')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard, TasksWorkspaceRoleGuard)
@Controller('households/:workspaceId/tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:create')
  @ApiOperation({ summary: 'Create a household task or chore (requires tasks:create)' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiCreatedResponse({ description: 'Task created successfully' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateTaskDto,
    @Req() request: { workspacePermissions?: string[] },
  ) {
    const task = await this.tasksService.create(
      workspaceId,
      userId,
      dto,
      request.workspacePermissions ?? [],
    );
    return { task };
  }

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view') // all active roommates can view tasks
  @ApiOperation({ summary: 'List household tasks with status, priority, and assignee filters' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiQuery({ name: 'status', enum: TaskStatus, required: false })
  @ApiQuery({ name: 'priority', required: false })
  @ApiQuery({ name: 'assignedUserId', required: false })
  @ApiOkResponse({ description: 'List of tasks retrieved' })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @Query('status') status?: TaskStatus,
    @Query('priority') priority?: string,
    @Query('assignedUserId') assignedUserId?: string,
  ) {
    const tasks = await this.tasksService.findAll(workspaceId, {
      status,
      priority,
      assignedUserId,
    });
    return { tasks };
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'Get single task details' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Task ID' })
  @ApiOkResponse({ description: 'Task retrieved' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    const task = await this.tasksService.findOne(workspaceId, id);
    return { task };
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:create')
  @ApiOperation({ summary: 'Update task details and assignment' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Task ID' })
  @ApiOkResponse({ description: 'Task updated' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateTaskDto,
    @Req() request: { workspacePermissions?: string[] },
  ) {
    const task = await this.tasksService.update(
      workspaceId,
      id,
      userId,
      dto,
      request.workspacePermissions ?? [],
    );
    return { task };
  }

  @Patch(':id/status')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:update_status')
  @ApiOperation({ summary: 'Update task progress status (e.g. mark COMPLETED)' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Task ID' })
  @ApiOkResponse({ description: 'Task status updated' })
  async updateStatus(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateTaskStatusDto,
  ) {
    const task = await this.tasksService.updateStatus(
      workspaceId,
      id,
      userId,
      dto.status,
    );
    return { task };
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:delete')
  @ApiOperation({ summary: 'Delete task (requires tasks:delete)' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Task ID' })
  @ApiOkResponse({ description: 'Task deleted' })
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.tasksService.delete(workspaceId, id, userId);
  }
}

