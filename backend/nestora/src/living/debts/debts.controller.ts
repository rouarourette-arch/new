import {
  Body,
  Controller,
  Get,
  Param,
  Post,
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
import { DebtsService } from './debts.service.js';
import { CreateSettlementDto } from '../expenses/dto/create-settlement.dto.js';
import { CreateManualDebtDto } from './dto/create-manual-debt.dto.js';
import { RejectSettlementDto } from './dto/reject-settlement.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Living - Debts & Settlements')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('households/:workspaceId/debts')
export class DebtsController {
  constructor(private readonly debtsService: DebtsService) {}

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'List all shared debts in the household' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'debtorId', required: false })
  @ApiQuery({ name: 'creditorId', required: false })
  @ApiOkResponse({ description: 'List of debts retrieved' })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Query('status') status?: string,
    @Query('debtorId') debtorId?: string,
    @Query('creditorId') creditorId?: string,
  ) {
    const debts = await this.debtsService.findAll(workspaceId, userId, {
      status,
      debtorId,
      creditorId,
    });
    return { debts };
  }

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:create')
  @ApiOperation({ summary: 'Create a direct household debt without an expense' })
  @ApiCreatedResponse({ description: 'Manual debt created' })
  async createManual(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateManualDebtDto,
  ) {
    const debt = await this.debtsService.createManualDebt(workspaceId, userId, dto);
    return { debt };
  }

  @Get('summary')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({
    summary: 'Get net balance matrix and breakdown for authenticated user in household',
  })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiOkResponse({ description: 'Household balance summary retrieved' })
  async getSummary(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
  ) {
    const summary = await this.debtsService.getHouseholdBalanceSummary(
      workspaceId,
      userId,
    );
    return { summary };
  }

  @Get('settlements')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'List all settlements recorded in the household' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiOkResponse({ description: 'List of settlements retrieved' })
  async findAllSettlements(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
  ) {
    const settlements = await this.debtsService.findAllSettlements(workspaceId, userId);
    return { settlements };
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'Get debt details and settlement payment history' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Debt ID' })
  @ApiOkResponse({ description: 'Debt details retrieved' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    const debt = await this.debtsService.findOne(workspaceId, id, userId);
    return { debt };
  }

  @Post(':id/settlements')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('payments:record')
  @ApiOperation({
    summary: 'Record a debt settlement repayment (requires payments:record)',
  })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Debt ID' })
  @ApiCreatedResponse({ description: 'Settlement recorded and debt updated' })
  async recordSettlement(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateSettlementDto,
  ) {
    const result = await this.debtsService.recordSettlement(
      workspaceId,
      id,
      userId,
      dto,
    );
    return result;
  }

  @Post(':id/settlements/:settlementId/confirm')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('payments:record')
  @ApiOperation({ summary: 'Confirm a debtor-submitted payment (creditor only)' })
  @ApiCreatedResponse({ description: 'Payment confirmed and debt balance updated once' })
  async confirmSettlement(
    @Param('workspaceId') workspaceId: string,
    @Param('id') debtId: string,
    @Param('settlementId') settlementId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.debtsService.decideSettlement(workspaceId, debtId, settlementId, userId, 'CONFIRMED');
  }

  @Post(':id/settlements/:settlementId/reject')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('payments:record')
  @ApiOperation({ summary: 'Reject a debtor-submitted payment (creditor only)' })
  @ApiCreatedResponse({ description: 'Payment rejected without changing debt balances' })
  async rejectSettlement(
    @Param('workspaceId') workspaceId: string,
    @Param('id') debtId: string,
    @Param('settlementId') settlementId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: RejectSettlementDto,
  ) {
    return this.debtsService.decideSettlement(workspaceId, debtId, settlementId, userId, 'REJECTED', dto.reason);
  }
}

