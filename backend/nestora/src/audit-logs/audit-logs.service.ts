import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { QueryAuditLogsDto } from './dto/query-audit-logs.dto.js';

@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Centralized helper to create an audit log entry
   */
  async record(
    action: string,
    entityType: string,
    entityId: string,
    userId: string,
    workspaceId?: string,
  ) {
    return this.prisma.auditLog.create({
      data: {
        action: action.trim().toUpperCase(),
        entityType: entityType.trim().toUpperCase(),
        entityId,
        userId,
        workspaceId: workspaceId || null,
      },
    });
  }

  /**
   * Paginated audit logs query with workspace, actor, and entity filtering
   */
  async findAll(
    filters: QueryAuditLogsDto & { workspaceId?: string },
  ) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = filters.limit && filters.limit > 0 ? filters.limit : 20;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (filters.workspaceId) {
      where.workspaceId = filters.workspaceId;
    }

    if (filters.userId) {
      where.userId = filters.userId;
    }

    if (filters.action) {
      where.action = filters.action.trim().toUpperCase();
    }

    if (filters.entityType) {
      where.entityType = filters.entityType.trim().toUpperCase();
    }

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        include: {
          user: {
            select: { id: true, fullName: true, email: true },
          },
          workspace: {
            select: { id: true, name: true, building: true, household: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }
}
