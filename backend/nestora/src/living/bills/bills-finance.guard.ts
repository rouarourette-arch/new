import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

@Injectable()
export class BillsFinanceGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    if (!request.workspace?.household) {
      throw new ForbiddenException('Bills are available only in Living households.');
    }
    if (String(request.workspaceRole ?? '').toUpperCase() === 'PROVIDER') {
      throw new ForbiddenException('Service providers cannot access household finances.');
    }
    return true;
  }
}
