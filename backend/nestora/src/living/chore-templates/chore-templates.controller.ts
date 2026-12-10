import {
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  ForbiddenException,
  Get,
  Injectable,
  Param,
  Patch,
  Post,
  Put,
  Query,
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
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { CreateChoreTemplateDto } from './dto/create-chore-template.dto.js';
import { ListChoreTemplatesDto } from './dto/list-chore-templates.dto.js';
import { UpdateChoreTemplateDto } from './dto/update-chore-template.dto.js';
import { ReplaceChoreRotationMembersDto } from './dto/replace-chore-rotation-members.dto.js';
import { ChoreTemplatesService } from './chore-templates.service.js';

@Injectable()
export class ChoreTemplatesOwnerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      workspaceRole?: string;
      workspace?: { household?: unknown; building?: unknown };
    }>();
    if (!request.workspace?.household || request.workspace.building) {
      throw new ForbiddenException('Recurring chore templates are available only in Living workspaces');
    }
    if (request.workspaceRole?.toUpperCase() !== 'OWNER') {
      throw new ForbiddenException('Only household Owners can manage recurring chore templates');
    }
    return true;
  }
}

@ApiTags('Living - Recurring Chore Templates')
@ApiBearerAuth()
@ApiCookieAuth()
@ApiParam({ name: 'workspaceId', description: 'Living household Workspace ID' })
@UseGuards(JwtAuthGuard, WorkspaceGuard, ChoreTemplatesOwnerGuard)
@Controller('households/:workspaceId/chore-templates')
export class ChoreTemplatesController {
  constructor(private readonly choreTemplatesService: ChoreTemplatesService) {}

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:create')
  @ApiOperation({ summary: 'Create a recurring chore template' })
  @ApiCreatedResponse({ description: 'Recurring chore template created' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateChoreTemplateDto,
  ) {
    return { template: await this.choreTemplatesService.create(workspaceId, userId, dto) };
  }

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:create')
  @ApiOperation({ summary: 'List recurring chore templates in the Living household' })
  @ApiQuery({ name: 'state', required: false, enum: ['ACTIVE', 'PAUSED', 'ARCHIVED'] })
  @ApiQuery({ name: 'frequency', required: false, enum: ['DAILY', 'WEEKLY', 'CUSTOM'] })
  @ApiOkResponse({ description: 'Recurring chore templates retrieved' })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Query() filters: ListChoreTemplatesDto,
  ) {
    return { templates: await this.choreTemplatesService.findAll(workspaceId, userId, filters) };
  }

  @Get(':templateId')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:create')
  @ApiOperation({ summary: 'Get a recurring chore template' })
  @ApiParam({ name: 'templateId', description: 'Recurring chore template ID' })
  @ApiOkResponse({ description: 'Recurring chore template retrieved' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('templateId') templateId: string,
    @CurrentUser('id') userId: string,
  ) {
    return { template: await this.choreTemplatesService.findOne(workspaceId, userId, templateId) };
  }

  @Patch(':templateId')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:create')
  @ApiOperation({ summary: 'Update a recurring chore template configuration' })
  @ApiParam({ name: 'templateId', description: 'Recurring chore template ID' })
  @ApiOkResponse({ description: 'Recurring chore template updated' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('templateId') templateId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateChoreTemplateDto,
  ) {
    return { template: await this.choreTemplatesService.update(workspaceId, userId, templateId, dto) };
  }

  @Patch(':templateId/pause')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:create')
  @ApiOperation({ summary: 'Pause a recurring chore template' })
  @ApiParam({ name: 'templateId', description: 'Recurring chore template ID' })
  @ApiOkResponse({ description: 'Recurring chore template paused' })
  async pause(
    @Param('workspaceId') workspaceId: string,
    @Param('templateId') templateId: string,
    @CurrentUser('id') userId: string,
  ) {
    return { template: await this.choreTemplatesService.pause(workspaceId, userId, templateId) };
  }

  @Patch(':templateId/resume')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:create')
  @ApiOperation({ summary: 'Resume a paused recurring chore template without generating occurrences' })
  @ApiParam({ name: 'templateId', description: 'Recurring chore template ID' })
  @ApiOkResponse({ description: 'Recurring chore template resumed' })
  async resume(
    @Param('workspaceId') workspaceId: string,
    @Param('templateId') templateId: string,
    @CurrentUser('id') userId: string,
  ) {
    return { template: await this.choreTemplatesService.resume(workspaceId, userId, templateId) };
  }

  @Patch(':templateId/archive')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:create')
  @ApiOperation({ summary: 'Archive a recurring chore template while preserving its history' })
  @ApiParam({ name: 'templateId', description: 'Recurring chore template ID' })
  @ApiOkResponse({ description: 'Recurring chore template archived' })
  async archive(
    @Param('workspaceId') workspaceId: string,
    @Param('templateId') templateId: string,
    @CurrentUser('id') userId: string,
  ) {
    return { template: await this.choreTemplatesService.archive(workspaceId, userId, templateId) };
  }

  @Get(':templateId/rotation-members')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:create')
  @ApiOperation({ summary: 'List the ordered rotation roster for a recurring chore template' })
  @ApiParam({ name: 'templateId', description: 'Recurring chore template ID' })
  @ApiOkResponse({ description: 'Rotation members retrieved' })
  async getRotationMembers(
    @Param('workspaceId') workspaceId: string,
    @Param('templateId') templateId: string,
    @CurrentUser('id') userId: string,
  ) {
    return { members: await this.choreTemplatesService.getRotationMembers(workspaceId, userId, templateId) };
  }

  @Put(':templateId/rotation-members')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:create')
  @ApiOperation({ summary: 'Atomically replace or reorder a recurring chore rotation roster' })
  @ApiParam({ name: 'templateId', description: 'Recurring chore template ID' })
  @ApiOkResponse({ description: 'Rotation roster replaced' })
  async replaceRotationMembers(
    @Param('workspaceId') workspaceId: string,
    @Param('templateId') templateId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: ReplaceChoreRotationMembersDto,
  ) {
    return {
      members: await this.choreTemplatesService.replaceRotationMembers(
        workspaceId,
        userId,
        templateId,
        dto.memberIds,
      ),
    };
  }
}
