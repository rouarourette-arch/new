import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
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
import { WorkspacesService } from './workspaces.service.js';
import { CreateWorkspaceDto } from './dto/create-workspace.dto.js';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto.js';
import { UpdateWorkspaceStatusDto } from './dto/update-workspace-status.dto.js';
import { TransferOwnershipDto } from './dto/transfer-ownership.dto.js';
import { DiscoverWorkspacesDto } from './dto/discover-workspaces.dto.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@ApiTags('Workspaces')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspacesService: WorkspacesService) {}

  @Post()
  @ApiOperation({
    summary: 'Create a new Workspace (Building or Household)',
    description:
      'Creates a workspace, sets up building/household specialization, and assigns creator as Owner.',
  })
  @ApiCreatedResponse({ description: 'Workspace created successfully' })
  async create(
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean; onboardingJourney?: string | null },
    @Body() dto: CreateWorkspaceDto,
  ) {
    const workspace = await this.workspacesService.create(user.id, dto, user.isPlatformAdmin, user.onboardingJourney);
    return { workspace };
  }

  @Get()
  @ApiOperation({ summary: 'List all workspaces accessible to the authenticated user' })
  @ApiOkResponse({ description: 'List of workspaces retrieved successfully' })
  async findAll(@CurrentUser('id') userId: string) {
    const workspaces = await this.workspacesService.findAllForUser(userId);
    return { workspaces };
  }

  @Get('discovery')
  @ApiOperation({
    summary: 'Discover active workspaces that opted in to discovery',
  })
  @ApiQuery({ type: DiscoverWorkspacesDto })
  @ApiOkResponse({
    description: 'Paginated public workspace summaries',
  })
  async discover(
    @Query() query: DiscoverWorkspacesDto,
    @CurrentUser() user: { isPlatformAdmin: boolean; onboardingJourney?: string | null },
  ) {
    return this.workspacesService.discover(query, user.onboardingJourney, user.isPlatformAdmin);
  }

  @Get(':id/public')
  @ApiOperation({
    summary: 'Get the safe public projection of a discoverable workspace',
  })
  @ApiParam({ name: 'id', description: 'Workspace ID' })
  @ApiOkResponse({ description: 'Public workspace details retrieved' })
  async findPublicDetails(
    @Param('id') id: string,
    @CurrentUser() user: { isPlatformAdmin: boolean },
  ) {
    const workspace = await this.workspacesService.findPublicDetails(
      id,
      user.isPlatformAdmin,
    );
    return { workspace };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get workspace details and active membership info' })
  @ApiParam({ name: 'id', description: 'Workspace ID' })
  @ApiOkResponse({ description: 'Workspace details retrieved successfully' })
  async findOne(
    @Param('id') id: string,
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
  ) {
    const workspace = await this.workspacesService.findOne(
      id,
      user.id,
      user.isPlatformAdmin,
    );
    return { workspace };
  }

  @Get(':id/select')
  @ApiOperation({
    summary: 'Select / switch workspace and retrieve complete context',
  })
  @ApiParam({ name: 'id', description: 'Workspace ID' })
  @ApiOkResponse({ description: 'Workspace context loaded successfully' })
  async select(
    @Param('id') id: string,
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
  ) {
    const workspace = await this.workspacesService.selectWorkspace(
      id,
      user.id,
      user.isPlatformAdmin,
    );
    return { workspace };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update workspace metadata and specialization details' })
  @ApiParam({ name: 'id', description: 'Workspace ID' })
  @ApiOkResponse({ description: 'Workspace updated successfully' })
  async update(
    @Param('id') id: string,
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
    @Body() dto: UpdateWorkspaceDto,
  ) {
    const workspace = await this.workspacesService.update(
      id,
      user.id,
      dto,
      user.isPlatformAdmin,
    );
    return { workspace };
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update workspace status (ACTIVE, ARCHIVED, SUSPENDED)' })
  @ApiParam({ name: 'id', description: 'Workspace ID' })
  @ApiOkResponse({ description: 'Workspace status updated successfully' })
  async updateStatus(
    @Param('id') id: string,
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
    @Body() dto: UpdateWorkspaceStatusDto,
  ) {
    const workspace = await this.workspacesService.updateStatus(
      id,
      user.id,
      dto.status,
      user.isPlatformAdmin,
    );
    return { workspace };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Archive workspace' })
  @ApiParam({ name: 'id', description: 'Workspace ID' })
  @ApiOkResponse({ description: 'Workspace archived successfully' })
  async archive(
    @Param('id') id: string,
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
  ) {
    const workspace = await this.workspacesService.archive(
      id,
      user.id,
      user.isPlatformAdmin,
    );
    return { workspace, message: 'Workspace archived successfully' };
  }

  @Post(':id/transfer-ownership')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Transfer workspace ownership to another active member',
  })
  @ApiParam({ name: 'id', description: 'Workspace ID' })
  @ApiOkResponse({ description: 'Ownership transferred successfully' })
  async transferOwnership(
    @Param('id') id: string,
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
    @Body() dto: TransferOwnershipDto,
  ) {
    const result = await this.workspacesService.transferOwnership(
      id,
      user.id,
      dto.targetUserId,
      user.isPlatformAdmin,
    );
    return result;
  }
}

