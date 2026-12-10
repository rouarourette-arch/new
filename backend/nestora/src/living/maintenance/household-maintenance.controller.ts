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
import { HouseholdMaintenanceService } from './household-maintenance.service.js';
import {
  CreateHouseholdMaintenanceDto,
  UpdateHouseholdMaintenanceDto,
} from './dto/household-maintenance.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Living - Household Maintenance')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('households/:workspaceId/maintenance')
export class HouseholdMaintenanceController {
  constructor(
    private readonly maintenanceService: HouseholdMaintenanceService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Submit a household maintenance request' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiCreatedResponse({ description: 'Maintenance request submitted' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateHouseholdMaintenanceDto,
  ) {
    const request = await this.maintenanceService.create(workspaceId, userId, dto);
    return { request };
  }

  @Get()
  @ApiOperation({ summary: 'List all household maintenance requests' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiOkResponse({ description: 'Maintenance requests retrieved' })
  async findAll(@Param('workspaceId') workspaceId: string, @CurrentUser('id') userId: string) {
    const requests = await this.maintenanceService.findAll(workspaceId, userId);
    return { requests };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a maintenance request details' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Request ID' })
  @ApiOkResponse({ description: 'Maintenance request retrieved' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    const request = await this.maintenanceService.findOne(workspaceId, id, userId);
    return { request };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a maintenance request' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Request ID' })
  @ApiOkResponse({ description: 'Maintenance request updated' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateHouseholdMaintenanceDto,
  ) {
    const request = await this.maintenanceService.update(workspaceId, id, dto, userId);
    return { request };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a maintenance request' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Request ID' })
  @ApiOkResponse({ description: 'Maintenance request deleted' })
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.maintenanceService.delete(workspaceId, id, userId);
  }

  @Patch(':id/assignment/:assignmentId')
  async assign(@Param('workspaceId') workspaceId: string, @Param('id') id: string, @Param('assignmentId') assignmentId: string, @CurrentUser('id') userId: string) {
    return { request: await this.maintenanceService.assign(workspaceId, id, assignmentId, userId) };
  }

  @Post(':id/confirm-completion')
  @ApiOperation({ summary: 'Confirm provider work and complete a household service request' })
  async confirmCompletion(@Param('workspaceId') workspaceId: string, @Param('id') id: string, @CurrentUser('id') userId: string) {
    return { request: await this.maintenanceService.confirmCompletion(workspaceId, id, userId) };
  }
}
