import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

@Injectable()
export class WorkspaceOwnerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    if (request.user?.isPlatformAdmin) return true;
    const role = String(request.workspaceRole ?? '').toUpperCase();
    if (role === 'OWNER' || role === 'WORKSPACE_OWNER') return true;
    throw new ForbiddenException('This Shared Core page is available to workspace owners only.');
  }
}
