import {
  Controller,
  ForbiddenException,
  Get,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CONTRIBUTION_POINT_VALUES } from './contribution-points.config.js';
import { ContributionPointsService } from './contribution-points.service.js';

@ApiTags('Living - Contribution Points')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard, PermissionsGuard)
@Controller('households/:workspaceId/contribution-points')
export class ContributionPointsController {
  constructor(
    private readonly contributionPointsService: ContributionPointsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @RequirePermissions('members:view')
  @ApiOperation({ summary: 'Get household contribution point totals and history' })
  @ApiOkResponse({ description: 'Contribution point totals and history retrieved' })
  async summary(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser() user: { id: string },
    @Query('userId') userId?: string,
    @Query('limit') limit?: string,
  ) {
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: user.id, workspaceId } },
      include: { role: { select: { name: true } } },
    });
    const role = membership?.role?.name?.toUpperCase() ?? '';
    if (!membership || membership.status !== 'ACTIVE' || !['OWNER', 'ROOMMATE'].includes(role)) {
      throw new ForbiddenException('Only active household owners and roommates can view contribution points');
    }

    const parsedLimit = limit ? Number.parseInt(limit, 10) : undefined;
    const [totalsByUserId, history] = await Promise.all([
      this.contributionPointsService.getMemberTotals(workspaceId),
      this.contributionPointsService.getHistory(workspaceId, {
        ...(userId ? { userId } : {}),
        ...(Number.isFinite(parsedLimit) ? { limit: parsedLimit } : {}),
      }),
    ]);

    return {
      pointValues: CONTRIBUTION_POINT_VALUES,
      totalsByUserId,
      history,
    };
  }
}
