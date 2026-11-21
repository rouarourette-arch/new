import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user || !user.id) {
      throw new ForbiddenException('Authentication required');
    }

    const admin = await this.prisma.platformAdmin.findUnique({
      where: { userId: user.id },
    });

    if (!admin) {
      throw new ForbiddenException(
        'Access restricted to platform administrators only',
      );
    }

    // Attach admin details to request
    request.platformAdmin = admin;
    return true;
  }
}

