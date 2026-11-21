import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../decorators/require-permissions.decorator.js';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    // Platform Admins have all permissions
    if (user.isPlatformAdmin) {
      return true;
    }

    let userPermissions: string[] = request.workspacePermissions;

    // If WorkspaceGuard hasn't already populated permissions, resolve them now
    if (!userPermissions) {
      const workspaceId =
        request.params?.workspaceId ||
        request.params?.id ||
        request.headers['x-workspace-id'] ||
        request.body?.workspaceId ||
        request.query?.workspaceId;

      if (!workspaceId) {
        throw new ForbiddenException(
          'Workspace context is required to evaluate permissions',
        );
      }

      const membership = await this.prisma.membership.findUnique({
        where: {
          userId_workspaceId: {
            userId: user.id,
            workspaceId,
          },
        },
        include: {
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

      userPermissions = membership.role.permissions.map((p) => p.code);
      request.workspacePermissions = userPermissions;
      request.workspaceRole = membership.role.name;
    }

    // Check wildcard permission
    if (userPermissions.includes('*')) {
      return true;
    }

    // Verify all required permissions are held
    const missingPermissions = requiredPermissions.filter(
      (permission) => !userPermissions.includes(permission),
    );

    if (missingPermissions.length > 0) {
      throw new ForbiddenException(
        `Access denied. Missing required permission(s): ${missingPermissions.join(', ')}`,
      );
    }

    return true;
  }
}

