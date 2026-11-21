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
import { ApartmentsService } from './apartments.service.js';
import { CreateApartmentDto, UpdateApartmentDto } from './dto/create-apartment.dto.js';
import { AssignOwnershipDto, UpdateOwnershipDto } from './dto/assign-ownership.dto.js';
import { AssignResidencyDto } from './dto/assign-residency.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Buildings - Apartments')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('buildings/:workspaceId/apartments')
export class ApartmentsController {
  constructor(private readonly apartmentsService: ApartmentsService) { }

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:edit')
  @ApiOperation({ summary: 'Create apartment unit in building (requires workspace:edit)' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateApartmentDto,
  ) {
    const apartment = await this.apartmentsService.create(workspaceId, userId, dto);
    return { apartment };
  }

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'List all apartments in building with owners and residents' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  async findAll(@Param('workspaceId') workspaceId: string) {
    const apartments = await this.apartmentsService.findAll(workspaceId);
    return { apartments };
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:view')
  @ApiOperation({ summary: 'Get single apartment with ownership/residency history' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Apartment ID' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    const apartment = await this.apartmentsService.findOne(workspaceId, id);
    return { apartment };
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:edit')
  @ApiOperation({ summary: 'Update apartment unit details (requires workspace:edit)' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Apartment ID' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateApartmentDto,
  ) {
    const apartment = await this.apartmentsService.update(workspaceId, id, userId, dto);
    return { apartment };
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:edit')
  @ApiOperation({ summary: 'Delete apartment unit (requires workspace:edit)' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Apartment ID' })
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.apartmentsService.delete(workspaceId, id, userId);
  }

  @Post(':id/ownerships')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:edit')
  @ApiOperation({ summary: 'Assign property owner to apartment' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Apartment ID' })
  async assignOwnership(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: AssignOwnershipDto,
  ) {
    const ownership = await this.apartmentsService.assignOwnership(
      workspaceId,
      id,
      userId,
      dto,
    );
    return { ownership };
  }

  @Patch(':id/ownerships/:ownershipId')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:edit')
  @ApiOperation({ summary: 'Update or terminate apartment ownership record' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Apartment ID' })
  @ApiParam({ name: 'ownershipId', description: 'Apartment Ownership ID' })
  async updateOwnership(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Param('ownershipId') ownershipId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateOwnershipDto,
  ) {
    const ownership = await this.apartmentsService.updateOwnership(
      workspaceId,
      id,
      ownershipId,
      userId,
      dto,
    );
    return { ownership };
  }

  @Post(':id/residencies')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('workspace:edit')
  @ApiOperation({ summary: 'Assign resident occupant to apartment' })
  @ApiParam({ name: 'workspaceId', description: 'Building Workspace ID' })
  @ApiParam({ name: 'id', description: 'Apartment ID' })
  async assignResidency(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: AssignResidencyDto,
  ) {
    const residency = await this.apartmentsService.assignResidency(
      workspaceId,
      id,
      userId,
      dto,
    );
    return { residency };
  }
}

