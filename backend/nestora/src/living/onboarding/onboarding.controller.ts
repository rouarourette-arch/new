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
import { OnboardingService } from './onboarding.service.js';
import { CreateOnboardingItemDto, UpdateOnboardingItemDto } from './dto/onboarding.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Living - Onboarding Checklist')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard, PermissionsGuard)
@RequirePermissions('workspace:view')
@Controller('households/:workspaceId/onboarding')
export class OnboardingController {
  constructor(private readonly onboardingService: OnboardingService) {}

  @Post()
  @ApiOperation({ summary: 'Create onboarding item' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiCreatedResponse({ description: 'Item created' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateOnboardingItemDto,
  ) {
    const item = await this.onboardingService.create(workspaceId, dto, userId);
    return { item };
  }

  @Get()
  @ApiOperation({ summary: 'List all onboarding items for this household' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiOkResponse({ description: 'Items retrieved' })
  async findAll(@Param('workspaceId') workspaceId: string) {
    const items = await this.onboardingService.findAll(workspaceId);
    return { items };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update an onboarding item' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Item ID' })
  @ApiOkResponse({ description: 'Item updated' })
  async update(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateOnboardingItemDto,
  ) {
    const item = await this.onboardingService.update(workspaceId, id, dto, userId);
    return { item };
  }

  @Patch(':id/toggle')
  @ApiOperation({ summary: 'Toggle completion status of onboarding item' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Item ID' })
  @ApiOkResponse({ description: 'Status toggled' })
  async toggle(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    const item = await this.onboardingService.toggleStatus(workspaceId, id, userId);
    return { item };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an onboarding item' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Item ID' })
  @ApiOkResponse({ description: 'Item deleted' })
  async delete(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.onboardingService.delete(workspaceId, id, userId);
  }
}
