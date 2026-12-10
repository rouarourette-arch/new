import {
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  ForbiddenException,
  Get,
  Injectable,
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
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { CreateChoreProposalDto } from './dto/create-chore-proposal.dto.js';
import { ListChoreProposalsDto } from './dto/list-chore-proposals.dto.js';
import { RejectChoreProposalDto } from './dto/reject-chore-proposal.dto.js';
import { ChoreProposalsService } from './chore-proposals.service.js';

@Injectable()
export class ChoreProposalMemberGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      workspaceRole?: string;
      workspace?: { household?: unknown; building?: unknown };
    }>();
    if (!request.workspace?.household || request.workspace.building) {
      throw new ForbiddenException('Chore proposals are available only in Living workspaces');
    }
    if (!['OWNER', 'ROOMMATE'].includes(request.workspaceRole?.toUpperCase() ?? '')) {
      throw new ForbiddenException('Only household Owners and Roommates can access chore proposals');
    }
    return true;
  }
}

@ApiTags('Living - Chore Proposals')
@ApiBearerAuth()
@ApiCookieAuth()
@ApiParam({ name: 'workspaceId', description: 'Living household Workspace ID' })
@UseGuards(JwtAuthGuard, WorkspaceGuard, ChoreProposalMemberGuard)
@Controller('households/:workspaceId/chore-proposals')
export class ChoreProposalsController {
  constructor(private readonly choreProposalsService: ChoreProposalsService) {}

  @Post()
  @ApiOperation({ summary: 'Submit a recurring chore proposal' })
  @ApiCreatedResponse({ description: 'Chore proposal created in PENDING state' })
  async create(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateChoreProposalDto,
  ) {
    return { proposal: await this.choreProposalsService.create(workspaceId, userId, dto) };
  }

  @Get()
  @ApiOperation({ summary: 'List chore proposals in the active Living household' })
  @ApiQuery({ name: 'status', required: false, enum: ['PENDING', 'APPROVED', 'REJECTED'] })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiOkResponse({ description: 'Workspace-scoped chore proposals and pagination' })
  async findAll(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Query() filters: ListChoreProposalsDto,
  ) {
    return this.choreProposalsService.findAll(workspaceId, userId, filters);
  }

  @Patch(':proposalId/approve')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:create')
  @ApiOperation({ summary: 'Approve a pending chore proposal and create its recurring template' })
  @ApiParam({ name: 'proposalId', description: 'Chore proposal ID' })
  @ApiOkResponse({ description: 'Proposal approved and template created atomically' })
  async approve(
    @Param('workspaceId') workspaceId: string,
    @Param('proposalId') proposalId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.choreProposalsService.approve(workspaceId, userId, proposalId);
  }

  @Patch(':proposalId/reject')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('tasks:create')
  @ApiOperation({ summary: 'Reject a pending chore proposal' })
  @ApiParam({ name: 'proposalId', description: 'Chore proposal ID' })
  @ApiOkResponse({ description: 'Proposal rejected with reviewer information' })
  async reject(
    @Param('workspaceId') workspaceId: string,
    @Param('proposalId') proposalId: string,
    @CurrentUser('id') userId: string,
    @Body() dto?: RejectChoreProposalDto,
  ) {
    return {
      proposal: await this.choreProposalsService.reject(
        workspaceId,
        userId,
        proposalId,
        dto?.reason,
      ),
    };
  }
}
