import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  QueryAdminUsersDto,
  QueryAdminWorkspacesDto,
  UpdateUserStatusDto,
  UpdateWorkspaceStatusDto,
} from './dto/admin.dto.js';

@Injectable()
export class PlatformAdminService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Platform-wide monitoring overview and metrics
   */
  async getStats() {
    const [
      totalUsers,
      activeUsers,
      totalWorkspaces,
      buildingWorkspaces,
      householdWorkspaces,
      activeWorkspaces,
      suspendedWorkspaces,
      totalExpenses,
      pendingMaintenance,
      totalAuditLogs,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isActive: true } }),
      this.prisma.workspace.count(),
      this.prisma.building.count(),
      this.prisma.household.count(),
      this.prisma.workspace.count({ where: { status: 'ACTIVE' } }),
      this.prisma.workspace.count({ where: { status: 'SUSPENDED' } }),
      this.prisma.householdExpense.count().then(async (h) => h + (await this.prisma.buildingExpense.count())),
      this.prisma.maintenanceRequest.count({ where: { status: 'PENDING' } }),
      this.prisma.auditLog.count(),
    ]);

    return {
      users: {
        total: totalUsers,
        active: activeUsers,
        inactive: totalUsers - activeUsers,
      },
      workspaces: {
        total: totalWorkspaces,
        buildings: buildingWorkspaces,
        households: householdWorkspaces,
        active: activeWorkspaces,
        suspended: suspendedWorkspaces,
      },
      operations: {
        totalExpensesRecorded: totalExpenses,
        pendingMaintenanceRequests: pendingMaintenance,
        totalAuditEventsLogged: totalAuditLogs,
      },
    };
  }

  /**
   * List platform users with search, status filters, and pagination
   */
  async findAllUsers(query: QueryAdminUsersDto) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const limit = query.limit && query.limit > 0 ? query.limit : 20;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    if (query.search) {
      const term = query.search.trim();
      where.OR = [
        { fullName: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          isActive: true,
          createdAt: true,
          platformAdmin: {
            select: { adminLevel: true },
          },
          _count: {
            select: { memberships: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: users.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        isActive: u.isActive,
        isPlatformAdmin: !!u.platformAdmin,
        adminLevel: u.platformAdmin?.adminLevel || null,
        membershipsCount: u._count.memberships,
        createdAt: u.createdAt,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Get comprehensive user profile details
   */
  async findOneUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        accountSettings: true,
        platformAdmin: true,
        memberships: {
          include: {
            workspace: {
              select: { id: true, name: true, status: true, building: true, household: true },
            },
            role: {
              select: { id: true, name: true },
            },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      avatar: user.avatar,
      isActive: user.isActive,
      createdAt: user.createdAt,
      accountSettings: user.accountSettings,
      platformAdmin: user.platformAdmin,
      memberships: user.memberships.map((m) => ({
        id: m.id,
        workspaceId: m.workspaceId,
        workspaceName: m.workspace.name,
        workspaceType: m.workspace.building ? 'BUILDING' : 'HOUSEHOLD',
        workspaceStatus: m.workspace.status,
        role: m.role.name,
        status: m.status,
        joinedAt: m.joinedAt,
      })),
    };
  }

  /**
   * Update user active/suspended status with safety protection
   */
  async updateUserStatus(
    adminUserId: string,
    targetUserId: string,
    dto: UpdateUserStatusDto,
  ) {
    if (adminUserId === targetUserId && !dto.isActive) {
      throw new BadRequestException(
        'Platform administrators cannot suspend their own account',
      );
    }

    const targetUser = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });

    if (!targetUser) {
      throw new NotFoundException(`User ${targetUserId} not found`);
    }

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { isActive: dto.isActive },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'PLATFORM_USER_STATUS_UPDATED',
        entityType: 'USER',
        entityId: targetUserId,
        userId: adminUserId,
      },
    });

    return {
      id: updated.id,
      email: updated.email,
      isActive: updated.isActive,
    };
  }

  /**
   * List platform workspaces with search, type, and status filtering
   */
  async findAllWorkspaces(query: QueryAdminWorkspacesDto) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const limit = query.limit && query.limit > 0 ? query.limit : 20;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (query.type === 'BUILDING') {
      where.building = { isNot: null };
    } else if (query.type === 'HOUSEHOLD') {
      where.household = { isNot: null };
    }

    if (query.status) {
      where.status = query.status;
    }

    if (query.search) {
      where.name = { contains: query.search.trim(), mode: 'insensitive' };
    }

    const [workspaces, total] = await Promise.all([
      this.prisma.workspace.findMany({
        where,
        include: {
          building: true,
          household: true,
          _count: {
            select: { memberships: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.workspace.count({ where }),
    ]);

    return {
      items: workspaces.map((w) => ({
        id: w.id,
        name: w.name,
        description: w.description,
        type: w.building ? 'BUILDING' : 'HOUSEHOLD',
        status: w.status,
        membersCount: w._count.memberships,
        createdAt: w.createdAt,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Update workspace status (ACTIVE, ARCHIVED, SUSPENDED)
   */
  async updateWorkspaceStatus(
    adminUserId: string,
    workspaceId: string,
    dto: UpdateWorkspaceStatusDto,
  ) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
    });

    if (!workspace) {
      throw new NotFoundException(`Workspace ${workspaceId} not found`);
    }

    const updated = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { status: dto.status },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'PLATFORM_WORKSPACE_STATUS_UPDATED',
        entityType: 'WORKSPACE',
        entityId: workspaceId,
        userId: adminUserId,
        workspaceId,
      },
    });

    return updated;
  }

  /**
   * List all platform roles (system predefined and workspace custom roles)
   */
  async listRoles() {
    return this.prisma.role.findMany({
      include: {
        _count: {
          select: { permissions: true, memberships: true },
        },
      },
      orderBy: [{ isCustom: 'asc' }, { name: 'asc' }],
    });
  }
}
