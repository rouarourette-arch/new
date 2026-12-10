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
import { GuestsService } from './guests.service.js';
import { CreateGuestEntryDto, UpdateGuestEntryDto } from './dto/guests.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Living - Guest Registry')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard, PermissionsGuard)
@RequirePermissions('workspace:view')
@Controller('households/:workspaceId/guests')
export class GuestsController {
  constructor(private readonly guestsService: GuestsService) {}

  @Post()
  @ApiOperation({ summary: 'Register a guest visit' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiCreatedResponse({ description: 'Guest registered' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') hostId: string,
    @Body() dto: CreateGuestEntryDto,
  ) {
    const guest = await this.guestsService.create(workspaceId, hostId, dto);
    return { guest };
  }

  @Get()
  @ApiOperation({ summary: 'List all guest visits for this household' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiOkResponse({ description: 'Guests retrieved' })
  async findAll(@Param('workspaceId') workspaceId: string) {
    const guests = await this.guestsService.findAll(workspaceId);
    return { guests };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a guest visit record' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Guest ID' })
  @ApiOkResponse({ description: 'Guest record updated' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Body() dto: UpdateGuestEntryDto,
  ) {
    const guest = await this.guestsService.update(workspaceId, id, dto);
    return { guest };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a guest visit record' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Guest ID' })
  @ApiOkResponse({ description: 'Guest record deleted' })
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    return this.guestsService.delete(workspaceId, id);
  }
}
