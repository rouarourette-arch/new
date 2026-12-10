
import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user?.id) {
      throw new UnauthorizedException('Authentication required');
    }

    const workspaceId =
      request.params?.workspaceId ||
      request.params?.id ||
      request.headers?.['x-workspace-id'] ||
      request.body?.workspaceId ||
      request.query?.workspaceId;

    if (typeof workspaceId !== 'string' || !workspaceId.trim()) {
      throw new BadRequestException(
        'Workspace ID is required (via workspaceId route parameter or x-workspace-id header)',
      );
    }

    const normalizedWorkspaceId = workspaceId.trim();

    // Platform Admins can manage platform workspaces, but private households
    // still require an active household membership.
    if (user.isPlatformAdmin) {
      const workspace = await this.prisma.workspace.findUnique({
        where: { id: normalizedWorkspaceId },
        include: {
          building: true,
          household: true,
        },
      });

      if (!workspace) {
        throw new NotFoundException('Workspace not found');
      }

      if (!workspace.household) {
        request.workspace = workspace;
        request.membership = null;
        request.workspaceMembership = null;
        request.workspaceRole = 'PLATFORM_ADMIN';
        request.workspacePermissions = ['*'];

        return true;
      }
    }

    // Regular users must have an ACTIVE membership.
    const memberDelegate =
      this.prisma.membership || (this.prisma as any).workspaceMember;

    const membership = await memberDelegate.findUnique({
      where: {
        userId_workspaceId: {
          userId: user.id,
          workspaceId: normalizedWorkspaceId,
        },
      },
      include: {
        workspace: {
          include: {
            building: true,
            household: true,
          },
        },
        role: {
          include: {
            permissions: true,
          },
        },
      },
    });

    if (!membership || membership.status !== 'ACTIVE') {
      throw new ForbiddenException(
        'You do not have active membership in this workspace',
      );
    }

    if (membership.workspace.status !== 'ACTIVE') {
      throw new ForbiddenException(
        'This workspace is not currently available',
      );
    }

    request.workspace = membership.workspace;
    request.membership = membership;
    request.workspaceMembership = membership;
    request.workspaceRole = membership.role.name;
    request.workspacePermissions = membership.role.permissions.map(
      (permission: any) => permission.code || permission.name,
    );

    return true;
  }
}
