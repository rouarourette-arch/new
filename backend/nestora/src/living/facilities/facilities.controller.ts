import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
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
import { FacilitiesService } from './facilities.service.js';
import {
  CreateFacilityDto,
  CreateInspectionDto,
  CreateReservationDto,
  ReportIssueDto,
  UpdateFacilityDto,
  UpdateReservationDto,
} from './dto/facilities.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Living - Facilities & Reservations')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard, PermissionsGuard)
@RequirePermissions('workspace:view')
@Controller('households/:workspaceId/facilities')
export class FacilitiesController {
  constructor(private readonly facilitiesService: FacilitiesService) {}

  // -------------------------------------------------------------
  // Facilities CRUD
  // -------------------------------------------------------------

  @Post()
  @RequirePermissions('workspace:edit')
  @ApiOperation({ summary: 'Add a shared facility' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiCreatedResponse({ description: 'Facility created' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateFacilityDto,
  ) {
    const facility = await this.facilitiesService.create(workspaceId, userId, dto);
    return { facility };
  }

  @Get()
  @ApiOperation({ summary: 'List all facilities for this household' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiOkResponse({ description: 'Facilities retrieved' })
  async findAll(@Param('workspaceId') workspaceId: string, @CurrentUser('id') userId: string) {
    const facilities = await this.facilitiesService.findAll(workspaceId, userId);
    return { facilities };
  }

  @Get('reservations')
  @ApiOperation({ summary: 'List all facility reservations for this household' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiQuery({ name: 'facilityId', required: false })
  @ApiOkResponse({ description: 'Reservations retrieved' })
  async findAllReservations(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Query('facilityId') facilityId?: string,
  ) {
    const reservations = await this.facilitiesService.findAllReservations(workspaceId, userId, facilityId);
    return { reservations };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get facility details by ID' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Facility ID' })
  @ApiOkResponse({ description: 'Facility retrieved' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    const facility = await this.facilitiesService.findOne(workspaceId, id, userId);
    return { facility };
  }

  @Patch(':id')
  @RequirePermissions('workspace:edit')
  @ApiOperation({ summary: 'Update facility' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Facility ID' })
  @ApiOkResponse({ description: 'Facility updated' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateFacilityDto,
  ) {
    const facility = await this.facilitiesService.update(workspaceId, id, userId, dto);
    return { facility };
  }

  @Delete(':id')
  @RequirePermissions('workspace:edit')
  @ApiOperation({ summary: 'Delete facility' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Facility ID' })
  @ApiOkResponse({ description: 'Facility deleted' })
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.facilitiesService.delete(workspaceId, id, userId);
  }

  // -------------------------------------------------------------
  // Inspections & Issues
  // -------------------------------------------------------------

  @Post(':id/inspections')
  @ApiOperation({ summary: 'Record equipment sanitation/inspection' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Facility ID' })
  @ApiCreatedResponse({ description: 'Inspection recorded' })
  async recordInspection(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') inspectorId: string,
    @Body() dto: CreateInspectionDto,
  ) {
    const inspection = await this.facilitiesService.recordInspection(workspaceId, id, inspectorId, dto);
    return { inspection };
  }

  @Post(':id/issues')
  @ApiOperation({ summary: 'Report a facility problem' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Facility ID' })
  @ApiCreatedResponse({ description: 'Issue reported' })
  async reportIssue(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') reporterId: string,
    @Body() dto: ReportIssueDto,
  ) {
    const issue = await this.facilitiesService.reportIssue(workspaceId, id, reporterId, dto);
    return { issue };
  }

  // -------------------------------------------------------------
  // Reservations
  // -------------------------------------------------------------

  @Post(':id/reservations')
  @ApiOperation({ summary: 'Reserve facility time slot' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Facility ID' })
  @ApiCreatedResponse({ description: 'Reservation confirmed' })
  async createReservation(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') reserverId: string,
    @Body() dto: CreateReservationDto,
  ) {
    const reservation = await this.facilitiesService.createReservation(workspaceId, id, reserverId, dto);
    return { reservation };
  }

  @Patch(':id/reservations/:reservationId')
  @ApiOperation({ summary: 'Update or cancel facility reservation' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Facility ID' })
  @ApiParam({ name: 'reservationId', description: 'Reservation ID' })
  @ApiOkResponse({ description: 'Reservation updated' })
  async updateReservation(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Param('reservationId') reservationId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateReservationDto,
  ) {
    const reservation = await this.facilitiesService.updateReservation(workspaceId, id, reservationId, userId, dto);
    return { reservation };
  }

  @Delete(':id/reservations/:reservationId')
  @ApiOperation({ summary: 'Delete facility reservation' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Facility ID' })
  @ApiParam({ name: 'reservationId', description: 'Reservation ID' })
  @ApiOkResponse({ description: 'Reservation deleted' })
  async deleteReservation(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Param('reservationId') reservationId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.facilitiesService.deleteReservation(workspaceId, id, reservationId, userId);
  }
}
