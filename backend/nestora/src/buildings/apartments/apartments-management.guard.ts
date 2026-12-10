import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

@Injectable()
export class ApartmentsManagementGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ workspaceRole?: string }>();
    const role = request.workspaceRole?.toUpperCase();
    if (role !== 'OWNER' && role !== 'MANAGER') {
      throw new ForbiddenException('Only building owners and managers can access apartment management');
    }
    return true;
  }
}
