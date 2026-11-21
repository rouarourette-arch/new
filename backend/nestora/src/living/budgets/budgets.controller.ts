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
import { BudgetsService } from './budgets.service.js';
import { CreateBudgetDto, UpdateBudgetDto } from './dto/create-budget.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Living - Budgets')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('households/:workspaceId/budgets')
export class BudgetsController {
  constructor(private readonly budgetsService: BudgetsService) {}

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('budgets:manage')
  @ApiOperation({ summary: 'Create household budget' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiCreatedResponse({ description: 'Budget created successfully' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateBudgetDto,
  ) {
    const budget = await this.budgetsService.create(workspaceId, userId, dto);
    return { budget };
  }

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({
    summary: 'List budgets and calculate actual spending vs. limit',
  })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiOkResponse({ description: 'Budgets with spending tracking retrieved' })
  async findAll(@Param('workspaceId') workspaceId: string) {
    const budgets = await this.budgetsService.findAll(workspaceId);
    return { budgets };
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('budgets:manage')
  @ApiOperation({ summary: 'Update budget parameters' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Budget ID' })
  @ApiOkResponse({ description: 'Budget updated' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateBudgetDto,
  ) {
    const budget = await this.budgetsService.update(
      workspaceId,
      id,
      userId,
      dto,
    );
    return { budget };
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('budgets:manage')
  @ApiOperation({ summary: 'Delete budget' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Budget ID' })
  @ApiOkResponse({ description: 'Budget deleted' })
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.budgetsService.delete(workspaceId, id, userId);
  }
}

