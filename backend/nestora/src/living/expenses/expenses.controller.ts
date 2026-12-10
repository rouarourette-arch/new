import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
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
import { ExpensesService } from './expenses.service.js';
import { CreateExpenseDto } from './dto/create-expense.dto.js';
import { UpdateExpenseDto } from './dto/update-expense.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Living - Expenses')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('households/:workspaceId/expenses')
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:create')
  @ApiOperation({
    summary: 'Create a shared expense with multi-split calculation & debt generation',
  })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiCreatedResponse({ description: 'Expense created and debts generated' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateExpenseDto,
  ) {
    const expense = await this.expensesService.createExpense(
      workspaceId,
      userId,
      dto,
    );
    return { expense };
  }

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'List shared expenses for the household' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiOkResponse({ description: 'List of expenses retrieved' })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @Query('category') category?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    const expenses = await this.expensesService.findAll(workspaceId, {
      category,
      fromDate,
      toDate,
    });
    return { expenses };
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'Get single expense details with shares and debts' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Expense ID' })
  @ApiOkResponse({ description: 'Expense details retrieved' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    const expense = await this.expensesService.findOne(workspaceId, id);
    return { expense };
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:edit_own')
  @ApiOperation({ summary: 'Update expense details' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Expense ID' })
  @ApiOkResponse({ description: 'Expense updated successfully' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
    @Req() request: { workspacePermissions?: string[] },
    @Body() dto: UpdateExpenseDto,
  ) {
    const expense = await this.expensesService.update(
      workspaceId,
      id,
      user.id,
      dto,
      user.isPlatformAdmin ||
        request.workspacePermissions?.includes('expenses:edit_all') === true,
    );
    return { expense };
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:edit_all')
  @ApiOperation({ summary: 'Delete expense' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Expense ID' })
  @ApiOkResponse({ description: 'Expense deleted successfully' })
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
    @Req() request: { workspaceRole?: string },
  ) {
    if (request.workspaceRole !== 'OWNER') {
      throw new ForbiddenException('Only the household owner can delete expenses');
    }
    return this.expensesService.delete(
      workspaceId,
      id,
      user.id,
    );
  }
}

