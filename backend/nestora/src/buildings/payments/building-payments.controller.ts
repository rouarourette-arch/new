import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { BuildingPaymentsService } from './building-payments.service.js';
import { RecordPaymentDto } from './dto/record-payment.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Buildings - Payments')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('buildings/:workspaceId')
export class BuildingPaymentsController {
  constructor(private readonly paymentsService: BuildingPaymentsService) {}

  @Post('contributions/:contributionId/payments')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('payments:record')
  @ApiOperation({ summary: 'Record external payment for a contribution' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'contributionId', description: 'Contribution ID' })
  async recordPayment(
    @Param('workspaceId') workspaceId: string,
    @Param('contributionId') contributionId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: RecordPaymentDto,
  ) {
    const result = await this.paymentsService.recordPayment(
      workspaceId,
      contributionId,
      userId,
      dto,
    );
    return result;
  }

  @Get('payments')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'List all payments in building with optional contribution filter' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiQuery({ name: 'contributionId', required: false })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @Query('contributionId') contributionId?: string,
  ) {
    const payments = await this.paymentsService.findAll(workspaceId, contributionId);
    return { payments };
  }

  @Get('payments/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'Get single payment details' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Payment ID' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    const payment = await this.paymentsService.findOne(workspaceId, id);
    return { payment };
  }

  @Delete('payments/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('payments:record')
  @ApiOperation({ summary: 'Reverse and delete a recorded payment' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Payment ID' })
  async reversePayment(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.paymentsService.reversePayment(workspaceId, id, userId);
  }
}

