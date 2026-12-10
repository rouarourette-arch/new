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
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { BuildingExpensesService } from './building-expenses.service.js';
import { CreateBuildingExpenseDto, UpdateBuildingExpenseDto } from './dto/create-building-expense.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Buildings - Expenses')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('buildings/:workspaceId/expenses')
export class BuildingExpensesController {
  constructor(private readonly expensesService: BuildingExpensesService) {}

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:create')
  @ApiOperation({ summary: 'Create building expense and allocate contributions to apartments' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateBuildingExpenseDto,
  ) {
    const expense = await this.expensesService.create(workspaceId, userId, dto);
    return { expense };
  }

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'List all building expenses with payment summaries' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
  ) {
    const expenses = await this.expensesService.findAll(workspaceId, userId);
    return { expenses };
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'Get single building expense with apartment contributions breakdown' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Expense ID' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    const expense = await this.expensesService.findOne(workspaceId, id, userId);
    return { expense };
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:edit_all')
  @ApiOperation({ summary: 'Update building expense metadata' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Expense ID' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateBuildingExpenseDto,
  ) {
    const expense = await this.expensesService.update(workspaceId, id, userId, dto);
    return { expense };
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:edit_all')
  @ApiOperation({ summary: 'Delete building expense (if no contributions have payments)' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Expense ID' })
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.expensesService.delete(workspaceId, id, userId);
  }
}

