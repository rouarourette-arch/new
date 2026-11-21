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
    @Query('status') status?: string,
    @Query('debtorId') debtorId?: string,
    @Query('creditorId') creditorId?: string,
  ) {
    const debts = await this.debtsService.findAll(workspaceId, {
      status,
      debtorId,
      creditorId,
    });
    return { debts };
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
  async findAllSettlements(@Param('workspaceId') workspaceId: string) {
    const settlements = await this.debtsService.findAllSettlements(workspaceId);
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
  ) {
    const debt = await this.debtsService.findOne(workspaceId, id);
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
}

