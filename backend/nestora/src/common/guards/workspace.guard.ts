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

    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    const workspaceId =
      request.params?.workspaceId ||
      request.params?.id ||
      request.headers['x-workspace-id'] ||
      request.body?.workspaceId ||
      request.query?.workspaceId;

    if (!workspaceId || typeof workspaceId !== 'string') {
      throw new BadRequestException(
        'Workspace ID is required (via route parameter or x-workspace-id header)',
      );
    }

    // Platform Admins can bypass membership check
    if (user.isPlatformAdmin) {
      const workspace = await this.prisma.workspace.findUnique({
        where: { id: workspaceId },
        include: {
          building: true,
          household: true,
        },
      });

      if (!workspace) {
        throw new NotFoundException(`Workspace with ID ${workspaceId} not found`);
      }

      request.workspace = workspace;
      request.membership = null;
      request.workspaceRole = 'PLATFORM_ADMIN';
      request.workspacePermissions = ['*'];
      return true;
    }

    // Regular users must have an ACTIVE membership
    const membership = await this.prisma.membership.findUnique({
      where: {
        userId_workspaceId: {
          userId: user.id,
          workspaceId,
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

    request.workspace = membership.workspace;
    request.membership = membership;
    request.workspaceRole = membership.role.name;
    request.workspacePermissions = membership.role.permissions.map((p) => p.code);

    return true;
  }
}

