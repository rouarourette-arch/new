import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { RulesService } from './rules.service.js';
import { CreateHouseholdRuleDto, UpdateHouseholdRuleDto } from './dto/rules.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Living - House Rules')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard, PermissionsGuard)
@RequirePermissions('workspace:view')
@Controller('households/:workspaceId/rules')
export class RulesController {
  constructor(private readonly rulesService: RulesService) {}

  @Post()
  @ApiOperation({ summary: 'Propose a new house rule' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiCreatedResponse({ description: 'Rule created' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateHouseholdRuleDto,
  ) {
    const rule = await this.rulesService.create(workspaceId, userId, dto);
    return { rule };
  }

  @Get()
  @ApiOperation({ summary: 'List all house rules for this household' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiOkResponse({ description: 'Rules retrieved' })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
  ) {
    const rules = await this.rulesService.findAll(workspaceId, userId);
    return { rules };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a house rule' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Rule ID' })
  @ApiOkResponse({ description: 'Rule updated' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateHouseholdRuleDto,
  ) {
    const rule = await this.rulesService.update(workspaceId, id, dto, userId);
    return { rule };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a house rule' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Rule ID' })
  @ApiOkResponse({ description: 'Rule deleted' })
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.rulesService.delete(workspaceId, id, userId);
  }

  @Post(':id/acknowledge')
  @ApiOperation({ summary: 'Roommate agreement/acknowledgment of a rule' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Rule ID' })
  @ApiOkResponse({ description: 'Rule acknowledged' })
  async acknowledge(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    const rule = await this.rulesService.acknowledge(workspaceId, id, userId);
    return { rule };
  }
}
