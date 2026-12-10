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
import { BillsService } from './bills.service.js';
import { CreateBillDto, RecordBillPaymentDto, UpdateBillDto, UpdateBillStatusDto } from './dto/create-bill.dto.js';
import { BillsFinanceGuard } from './bills-finance.guard.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Living - Household Bills')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard, BillsFinanceGuard)
@Controller('households/:workspaceId/bills')
export class BillsController {
  constructor(private readonly billsService: BillsService) {}

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('bills:manage')
  @ApiOperation({ summary: 'Create recurring or one-off household bill' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiCreatedResponse({ description: 'Bill created successfully' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateBillDto,
  ) {
    const bill = await this.billsService.create(workspaceId, userId, dto);
    return { bill };
  }

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'List all household bills' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiOkResponse({ description: 'Bills retrieved successfully' })
  async findAll(@Param('workspaceId') workspaceId: string) {
    const bills = await this.billsService.findAll(workspaceId);
    return { bills };
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'Get single bill details' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Bill ID' })
  @ApiOkResponse({ description: 'Bill details retrieved' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    const bill = await this.billsService.findOne(workspaceId, id);
    return { bill };
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('bills:manage')
  @ApiOperation({ summary: 'Update bill details or payment status' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Bill ID' })
  @ApiOkResponse({ description: 'Bill updated successfully' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateBillDto,
  ) {
    const bill = await this.billsService.update(workspaceId, id, userId, dto);
    return { bill };
  }

  @Patch(':id/status')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('bills:manage')
  @ApiOperation({ summary: 'Set a bill to UNPAID or PENDING; PAID requires a payment record and OVERDUE is date-derived' })
  async updateStatus(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateBillStatusDto,
  ) {
    const bill = await this.billsService.updateStatus(workspaceId, id, userId, dto.status);
    return { bill };
  }

  @Post(':id/payments')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('payments:record')
  @ApiOperation({ summary: 'Record a household bill payment' })
  @ApiCreatedResponse({ description: 'Payment recorded and appended to bill history' })
  async recordPayment(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: RecordBillPaymentDto,
  ) {
    const bill = await this.billsService.recordPayment(workspaceId, id, userId, dto);
    return { bill };
  }

  @Get(':id/payments')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  async paymentHistory(@Param('workspaceId') workspaceId: string, @Param('id') id: string) {
    const payments = await this.billsService.paymentHistory(workspaceId, id);
    return { payments };
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('bills:manage')
  @ApiOperation({ summary: 'Delete household bill' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Bill ID' })
  @ApiOkResponse({ description: 'Bill deleted successfully' })
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.billsService.delete(workspaceId, id, userId);
  }
}

