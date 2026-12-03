import {
  Body,
  Controller,
  Delete,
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
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { MaintenanceService } from './maintenance.service.js';
import {
  CreateInterventionDto,
  CreateMaintenanceRequestDto,
  CreateServiceProviderDto,
  ReviewMaintenanceRequestDto,
  UpdateInterventionDto,
} from './dto/maintenance.dto.js';
import { MaintenanceStatus } from '../../../../generated/prisma/client.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Buildings - Maintenance & Interventions')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('buildings/:workspaceId')
export class MaintenanceController {
  constructor(private readonly maintenanceService: MaintenanceService) {}

  @Post('maintenance-requests')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('maintenance:submit')
  @ApiOperation({ summary: 'Submit a new maintenance request' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async createRequest(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateMaintenanceRequestDto,
  ) {
    const request = await this.maintenanceService.createRequest(
      workspaceId,
      userId,
      dto,
    );
    return { request };
  }

  @Get('maintenance-requests')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('maintenance:view')
  @ApiOperation({ summary: 'List maintenance requests with optional filters' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiQuery({ name: 'status', enum: MaintenanceStatus, required: false })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'priority', required: false })
  async findAllRequests(
    @Param('workspaceId') workspaceId: string,
    @Query('status') status?: MaintenanceStatus,
    @Query('category') category?: string,
    @Query('priority') priority?: string,
  ) {
    const requests = await this.maintenanceService.findAllRequests(workspaceId, {
      status,
      category,
      priority,
    });
    return { requests };
  }

  @Get('maintenance-requests/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('maintenance:view')
  @ApiOperation({ summary: 'Get single maintenance request detail' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Maintenance Request ID' })
  async findOneRequest(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    const request = await this.maintenanceService.findOneRequest(workspaceId, id);
    return { request };
  }

  @Patch('maintenance-requests/:id/review')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('maintenance:process')
  @ApiOperation({ summary: 'Review and accept/reject maintenance request' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Maintenance Request ID' })
  async reviewRequest(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: ReviewMaintenanceRequestDto,
  ) {
    const request = await this.maintenanceService.reviewRequest(
      workspaceId,
      id,
      userId,
      dto,
    );
    return { request };
  }

  @Post('service-providers')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:edit')
  @ApiOperation({ summary: 'Register a new service provider' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async createServiceProvider(
    @Param('workspaceId') workspaceId: string,
    @Body() dto: CreateServiceProviderDto,
  ) {
    const serviceProvider = await this.maintenanceService.createServiceProvider(workspaceId, dto);
    // `provider` is retained as a response alias for older maintenance clients.
    return { serviceProvider, provider: serviceProvider };
  }

  @Get('service-providers')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'List all service providers' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async findAllServiceProviders() {
    const providers = await this.maintenanceService.findAllServiceProviders();
    return { providers };
  }

  @Patch('service-providers/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:edit')
  @ApiOperation({ summary: 'Update a service provider' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Service Provider ID' })
  async updateServiceProvider(
    @Param('id') id: string,
    @Body() dto: Partial<CreateServiceProviderDto>,
  ) {
    const serviceProvider = await this.maintenanceService.updateServiceProvider(id, dto);
    return { serviceProvider };
  }

  @Delete('service-providers/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:edit')
  @ApiOperation({ summary: 'Delete a service provider' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Service Provider ID' })
  async deleteServiceProvider(
    @Param('id') id: string,
  ) {
    const result = await this.maintenanceService.deleteServiceProvider(id);
    return result;
  }

  @Post('interventions')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('interventions:assign')
  @ApiOperation({ summary: 'Create intervention and assign to service provider' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async createIntervention(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateInterventionDto,
  ) {
    const intervention = await this.maintenanceService.createIntervention(
      workspaceId,
      userId,
      dto,
    );
    return { intervention };
  }

  @Patch('interventions/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('interventions:update')
  @ApiOperation({ summary: 'Update intervention progress, instructions, or completion' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Intervention ID' })
  async updateIntervention(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() dto: UpdateInterventionDto,
  ) {
    const roles = (user.memberships || [])
      .filter((m: any) => m.workspaceId === workspaceId)
      .map((m: any) => m.role?.name || '');

    const intervention = await this.maintenanceService.updateIntervention(
      workspaceId,
      id,
      user.id,
      user.email,
      roles,
      dto,
    );
    return { intervention };
  }

  @Get('interventions')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('interventions:read')
  @ApiOperation({ summary: 'List interventions for members with read access; providers use their approved assignment operations route' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async findAllInterventions(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: any,
    @Req() request: { workspaceRole?: string },
  ) {
    const interventions = await this.maintenanceService.findAllInterventions(
      workspaceId,
      user.id,
      request.workspaceRole || '',
    );
    return { interventions };
  }
}

