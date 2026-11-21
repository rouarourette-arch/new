import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateWorkspaceDto, WorkspaceType } from './dto/create-workspace.dto.js';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto.js';
import { WorkspaceStatus } from '../../../generated/prisma/client.js';

@Injectable()
export class WorkspacesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a new Workspace (Building or Household specialization)
   * and automatically assign the creator as OWNER.
   */
  async create(userId: string, dto: CreateWorkspaceDto) {
    if (dto.type === WorkspaceType.BUILDING) {
      if (!dto.address || !dto.city || dto.numberOfFloors === undefined) {
        throw new BadRequestException(
          'Building workspace requires address, city, and numberOfFloors',
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      // Find predefined global OWNER role
      const ownerRole = await tx.role.findFirst({
        where: {
          workspaceId: null,
          name: 'OWNER',
        },
        include: {
          permissions: true,
        },
      });

      if (!ownerRole) {
        throw new InternalServerErrorException(
          'Predefined OWNER role not found in database. Ensure core seed is applied.',
        );
      }

      // 1. Create Workspace with specialization
      const workspace = await tx.workspace.create({
        data: {
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          status: WorkspaceStatus.ACTIVE,
          ...(dto.type === WorkspaceType.BUILDING
            ? {
                building: {
                  create: {
                    address: dto.address!.trim(),
                    city: dto.city!.trim(),
                    numberOfFloors: dto.numberOfFloors!,
                  },
                },
              }
            : {
                household: {
                  create: {
                    name: dto.name.trim(),
                    description: dto.description?.trim() || null,
                    address: dto.address?.trim() || null,
                  },
                },
              }),
        },
        include: {
          building: true,
          household: true,
        },
      });

      // 2. Assign creator as initial OWNER
      const membership = await tx.membership.create({
        data: {
          userId,
          workspaceId: workspace.id,
          roleId: ownerRole.id,
          status: 'ACTIVE',
          joinedAt: new Date(),
        },
        include: {
          role: {
            include: {
              permissions: true,
            },
          },
        },
      });

      // 3. Create AuditLog
      await tx.auditLog.create({
        data: {
          action: 'WORKSPACE_CREATED',
          entityType: 'WORKSPACE',
          entityId: workspace.id,
          userId,
          workspaceId: workspace.id,
        },
      });

      return {
        id: workspace.id,
        name: workspace.name,
        description: workspace.description,
        status: workspace.status,
        createdAt: workspace.createdAt,
        type: dto.type,
        building: workspace.building,
        household: workspace.household,
        myMembership: {
          id: membership.id,
          role: membership.role.name,
          status: membership.status,
          joinedAt: membership.joinedAt,
          permissions: membership.role.permissions.map((p) => p.code),
        },
      };
    });
  }

  /**
   * Find all workspaces where user has an ACTIVE membership
   */
  async findAllForUser(userId: string) {
    const memberships = await this.prisma.membership.findMany({
      where: {
        userId,
        status: 'ACTIVE',
      },
      include: {
        workspace: {
          include: {
            building: true,
            household: true,
            _count: {
              select: {
                memberships: {
                  where: { status: 'ACTIVE' },
                },
              },
            },
          },
        },
        role: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        joinedAt: 'desc',
      },
    });

    return memberships.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      description: m.workspace.description,
      status: m.workspace.status,
      createdAt: m.workspace.createdAt,
      type: m.workspace.building ? 'BUILDING' : 'HOUSEHOLD',
      building: m.workspace.building,
      household: m.workspace.household,
      memberCount: m.workspace._count.memberships,
      myMembership: {
        id: m.id,
        role: m.role.name,
        status: m.status,
        joinedAt: m.joinedAt,
      },
    }));
  }

  /**
   * Find detailed information about a single workspace
   */
  async findOne(workspaceId: string, userId: string, isPlatformAdmin = false) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      include: {
        building: true,
        household: true,
        _count: {
          select: {
            memberships: {
              where: { status: 'ACTIVE' },
            },
          },
        },
      },
    });

    if (!workspace) {
      throw new NotFoundException(`Workspace ${workspaceId} not found`);
    }

    if (isPlatformAdmin) {
      return {
        ...workspace,
        type: workspace.building ? 'BUILDING' : 'HOUSEHOLD',
        memberCount: workspace._count.memberships,
        myMembership: {
          role: 'PLATFORM_ADMIN',
          status: 'ACTIVE',
          permissions: ['*'],
        },
      };
    }

    const membership = await this.prisma.membership.findUnique({
      where: {
        userId_workspaceId: {
          userId,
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

    return {
      id: workspace.id,
      name: workspace.name,
      description: workspace.description,
      status: workspace.status,
      createdAt: workspace.createdAt,
      type: workspace.building ? 'BUILDING' : 'HOUSEHOLD',
      building: workspace.building,
      household: workspace.household,
      memberCount: workspace._count.memberships,
      myMembership: {
        id: membership.id,
        role: membership.role.name,
        status: membership.status,
        joinedAt: membership.joinedAt,
        permissions: membership.role.permissions.map((p) => p.code),
      },
    };
  }

  /**
   * Workspace selection / switching context
   */
  async selectWorkspace(workspaceId: string, userId: string, isPlatformAdmin = false) {
    return this.findOne(workspaceId, userId, isPlatformAdmin);
  }

  /**
   * Update workspace details
   */
  async update(
    workspaceId: string,
    userId: string,
    dto: UpdateWorkspaceDto,
    isPlatformAdmin = false,
  ) {
    await this.assertCanManageWorkspace(workspaceId, userId, isPlatformAdmin);

    await this.prisma.$transaction(async (tx) => {
      const current = await tx.workspace.findUnique({
        where: { id: workspaceId },
        include: { building: true, household: true },
      });

      if (!current) {
        throw new NotFoundException(`Workspace ${workspaceId} not found`);
      }

      await tx.workspace.update({
        where: { id: workspaceId },
        data: {
          ...(dto.name ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description?.trim() || null }
            : {}),
        },
      });

      if (current.building && (dto.address || dto.city || dto.numberOfFloors)) {
        await tx.building.update({
          where: { workspaceId },
          data: {
            ...(dto.address ? { address: dto.address.trim() } : {}),
            ...(dto.city ? { city: dto.city.trim() } : {}),
            ...(dto.numberOfFloors ? { numberOfFloors: dto.numberOfFloors } : {}),
          },
        });
      }

      if (
        current.household &&
        (dto.address !== undefined || dto.name || dto.description !== undefined)
      ) {
        await tx.household.update({
          where: { workspaceId },
          data: {
            ...(dto.name ? { name: dto.name.trim() } : {}),
            ...(dto.description !== undefined
              ? { description: dto.description?.trim() || null }
              : {}),
            ...(dto.address !== undefined
              ? { address: dto.address?.trim() || null }
              : {}),
          },
        });
      }

      await tx.auditLog.create({
        data: {
          action: 'WORKSPACE_UPDATED',
          entityType: 'WORKSPACE',
          entityId: workspaceId,
          userId,
          workspaceId,
        },
      });
    });

    return this.findOne(workspaceId, userId, isPlatformAdmin);
  }

  /**
   * Update workspace status (ACTIVE, ARCHIVED, SUSPENDED)
   */
  async updateStatus(
    workspaceId: string,
    userId: string,
    status: WorkspaceStatus,
    isPlatformAdmin = false,
  ) {
    await this.assertIsOwnerOrAdmin(workspaceId, userId, isPlatformAdmin);

    const updated = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { status },
      include: { building: true, household: true },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'WORKSPACE_STATUS_UPDATED',
        entityType: 'WORKSPACE',
        entityId: workspaceId,
        userId,
        workspaceId,
      },
    });

    return updated;
  }

  /**
   * Archive workspace
   */
  async archive(workspaceId: string, userId: string, isPlatformAdmin = false) {
    return this.updateStatus(
      workspaceId,
      userId,
      WorkspaceStatus.ARCHIVED,
      isPlatformAdmin,
    );
  }

  /**
   * Transfer workspace ownership to an active eligible member
   */
  async transferOwnership(
    workspaceId: string,
    currentUserId: string,
    targetUserId: string,
    isPlatformAdmin = false,
  ) {
    if (currentUserId === targetUserId) {
      throw new BadRequestException('You are already the owner of this workspace');
    }

    if (!isPlatformAdmin) {
      const currentMembership = await this.prisma.membership.findUnique({
        where: {
          userId_workspaceId: {
            userId: currentUserId,
            workspaceId,
          },
        },
        include: { role: true },
      });

      if (!currentMembership || currentMembership.role.name !== 'OWNER') {
        throw new ForbiddenException(
          'Only the current workspace OWNER can transfer ownership',
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      // Verify target user is an ACTIVE member
      const targetMembership = await tx.membership.findUnique({
        where: {
          userId_workspaceId: {
            userId: targetUserId,
            workspaceId,
          },
        },
        include: { role: true },
      });

      if (!targetMembership || targetMembership.status !== 'ACTIVE') {
        throw new BadRequestException(
          'Target user must have an active membership in this workspace',
        );
      }

      // Find global OWNER and MANAGER roles
      const ownerRole = await tx.role.findFirst({
        where: { workspaceId: null, name: 'OWNER' },
      });
      const managerRole = await tx.role.findFirst({
        where: { workspaceId: null, name: 'MANAGER' },
      });

      if (!ownerRole || !managerRole) {
        throw new InternalServerErrorException(
          'Predefined OWNER or MANAGER roles not found',
        );
      }

      // Demote current owner to MANAGER if not platform admin transferring on behalf
      if (!isPlatformAdmin) {
        await tx.membership.update({
          where: {
            userId_workspaceId: {
              userId: currentUserId,
              workspaceId,
            },
          },
          data: {
            roleId: managerRole.id,
          },
        });
      }

      // Promote target member to OWNER
      const updatedTarget = await tx.membership.update({
        where: {
          userId_workspaceId: {
            userId: targetUserId,
            workspaceId,
          },
        },
        data: {
          roleId: ownerRole.id,
        },
        include: {
          role: true,
        },
      });

      // Audit log
      await tx.auditLog.create({
        data: {
          action: 'WORKSPACE_OWNERSHIP_TRANSFERRED',
          entityType: 'WORKSPACE',
          entityId: workspaceId,
          userId: currentUserId,
          workspaceId,
        },
      });

      return {
        message: 'Workspace ownership successfully transferred',
        workspaceId,
        newOwnerId: targetUserId,
        role: updatedTarget.role.name,
      };
    });
  }

  // --- Helpers ---

  private async assertCanManageWorkspace(
    workspaceId: string,
    userId: string,
    isPlatformAdmin: boolean,
  ) {
    if (isPlatformAdmin) return;

    const membership = await this.prisma.membership.findUnique({
      where: {
        userId_workspaceId: {
          userId,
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

    const hasPermission =
      membership.role.name === 'OWNER' ||
      membership.role.permissions.some(
        (p) => p.code === 'workspace:edit' || p.code === 'admin:manage_workspaces',
      );

    if (!hasPermission) {
      throw new ForbiddenException(
        'You lack the workspace:edit permission to update this workspace',
      );
    }
  }

  private async assertIsOwnerOrAdmin(
    workspaceId: string,
    userId: string,
    isPlatformAdmin: boolean,
  ) {
    if (isPlatformAdmin) return;

    const membership = await this.prisma.membership.findUnique({
      where: {
        userId_workspaceId: {
          userId,
          workspaceId,
        },
      },
      include: { role: true },
    });

    if (!membership || membership.status !== 'ACTIVE') {
      throw new ForbiddenException(
        'You do not have active membership in this workspace',
      );
    }

    if (membership.role.name !== 'OWNER') {
      throw new ForbiddenException(
        'Only the workspace OWNER or a Platform Administrator can perform this action',
      );
    }
  }
}
