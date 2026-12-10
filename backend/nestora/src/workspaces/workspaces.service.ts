
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import {
  CreateWorkspaceDto,
  WorkspaceType,
} from './dto/create-workspace.dto.js';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto.js';
import {
  WorkspaceStatus,
} from '../../../generated/prisma/client.js';
import { Prisma } from '../../../generated/prisma/client.js';
import {
  DiscoverWorkspacesDto,
  DiscoveryWorkspaceSort,
  DiscoveryWorkspaceType,
} from './dto/discover-workspaces.dto.js';

@Injectable()
export class WorkspacesService {
  constructor(private readonly prisma: PrismaService) {}

  // ======================================================
  // CREATE WORKSPACE
  // ======================================================

  async create(userId: string, dto: CreateWorkspaceDto, isPlatformAdmin = false, onboardingJourney?: string | null) {
    const authorizedMembership = isPlatformAdmin || onboardingJourney === 'OWNER'
      ? true
      : Boolean(await this.prisma.membership.findFirst({
          where: {
            userId,
            status: 'ACTIVE',
            OR: [
              { role: { name: 'OWNER' } },
              { role: { permissions: { some: { code: 'workspace:create' } } } },
            ],
          },
          select: { id: true },
        }));
    if (!authorizedMembership) {
      throw new ForbiddenException('Workspace creation is available to workspace owners and authorized administrators.');
    }

    const name = dto.name.trim();

    if (name.length < 2) {
      throw new BadRequestException(
        'Workspace name must contain at least 2 characters',
      );
    }

    let address = dto.address?.trim() || null;
    let city = dto.city?.trim() || null;

    if (dto.type === WorkspaceType.BUILDING) {
      if (!address || !city || dto.numberOfFloors === undefined) {
        throw new BadRequestException(
          'Building workspace requires address, city, and numberOfFloors',
        );
      }

      if (dto.numberOfFloors < 1) {
        throw new BadRequestException(
          'Number of floors must be at least 1',
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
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
          'Predefined OWNER role not found. Ensure core seed is applied.',
        );
      }

      const workspace = await tx.workspace.create({
        data: {
          name,
          description: dto.description?.trim() || null,
          status: WorkspaceStatus.ACTIVE,

          ...(dto.type === WorkspaceType.BUILDING
            ? {
                building: {
                  create: {
                    address: address!,
                    city: city!,
                    numberOfFloors: dto.numberOfFloors!,
                  },
                },
              }
            : {
                household: {
                  create: {
                    name,
                    description: dto.description?.trim() || null,
                    address,
                  },
                },
              }),
        },
        include: {
          building: true,
          household: true,
        },
      });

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
        isDiscoverable: workspace.isDiscoverable,
        allowJoinRequests: workspace.allowJoinRequests,
        allowProviderAssignments: workspace.allowProviderAssignments,
        createdAt: workspace.createdAt,
        type:
          dto.type === WorkspaceType.BUILDING
            ? WorkspaceType.BUILDING
            : WorkspaceType.LIVING,
        building: workspace.building,
        household: workspace.household,
        myMembership: {
          id: membership.id,
          role: membership.role.name,
          status: membership.status,
          joinedAt: membership.joinedAt,
          permissions: membership.role.permissions.map(
            (permission) => permission.code,
          ),
        },
      };
    });
  }

  // ======================================================
  // FIND ALL WORKSPACES
  // ======================================================

  async findAllForUser(userId: string) {
    const memberships = await this.prisma.membership.findMany({
      where: {
        userId,
        status: 'ACTIVE',
        workspace: {
          status: WorkspaceStatus.ACTIVE,
        },
      },
      include: {
        workspace: {
          include: {
            building: true,
            household: true,
            _count: {
              select: {
                memberships: {
                  where: {
                    status: 'ACTIVE',
                  },
                },
              },
            },
          },
        },
        role: {
          select: {
            id: true,
            name: true,
            permissions: { select: { code: true } },
          },
        },
      },
      orderBy: {
        joinedAt: 'desc',
      },
    });

    return memberships.map((membership) => ({
      id: membership.workspace.id,
      name: membership.workspace.name,
      description: membership.workspace.description,
      status: membership.workspace.status,
      isDiscoverable: membership.workspace.isDiscoverable,
      allowJoinRequests: membership.workspace.allowJoinRequests,
      allowProviderAssignments: membership.workspace.allowProviderAssignments,
      createdAt: membership.workspace.createdAt,
      type: membership.workspace.building
        ? WorkspaceType.BUILDING
        : WorkspaceType.LIVING,
      building: membership.workspace.building,
      household: membership.workspace.household,
      memberCount: membership.workspace._count.memberships,
      myMembership: {
        id: membership.id,
        role: membership.role.name,
        status: membership.status,
        joinedAt: membership.joinedAt,
        permissions: (membership.role.permissions ?? []).map((permission) => permission.code),
      },
    }));
  }

  async discover(dto: DiscoverWorkspacesDto, onboardingJourney?: string | null, isPlatformAdmin = false) {
    const journeyType = onboardingJourney === 'LIVING_MEMBER'
      ? DiscoveryWorkspaceType.LIVING
      : onboardingJourney === 'BUILDINGS_MEMBER'
        ? DiscoveryWorkspaceType.BUILDING
        : null;
    if (!isPlatformAdmin && !journeyType) {
      throw new ForbiddenException('Workspace discovery requires a Living Member or Buildings Member registration journey.');
    }
    if (!isPlatformAdmin && dto.type !== journeyType) {
      throw new ForbiddenException('Workspace discovery is limited to the selected member journey.');
    }
    const effectiveType = isPlatformAdmin ? dto.type : journeyType;
    const where: Prisma.WorkspaceWhereInput = {
      status: WorkspaceStatus.ACTIVE,
      isDiscoverable: true,
      ...(effectiveType === DiscoveryWorkspaceType.BUILDING
        ? { building: { isNot: null }, household: { is: null } }
        : effectiveType === DiscoveryWorkspaceType.LIVING
          ? { building: { is: null }, household: { isNot: null } }
          : {
              OR: [
                { building: { isNot: null }, household: { is: null } },
                { building: { is: null }, household: { isNot: null } },
              ],
            }),
      ...(dto.search
        ? {
            name: {
              contains: dto.search.trim(),
              mode: 'insensitive',
            },
          }
        : {}),
    };

    const orderBy: Prisma.WorkspaceOrderByWithRelationInput[] =
      dto.sort === DiscoveryWorkspaceSort.NAME_ASC
        ? [{ name: 'asc' }, { id: 'asc' }]
        : dto.sort === DiscoveryWorkspaceSort.NAME_DESC
          ? [{ name: 'desc' }, { id: 'asc' }]
          : [{ createdAt: 'desc' }, { id: 'asc' }];
    const skip = (dto.page - 1) * dto.limit;

    const [total, workspaces] = await Promise.all([
      this.prisma.workspace.count({ where }),
      this.prisma.workspace.findMany({
        where,
        select: {
          id: true,
          name: true,
          description: true,
          allowJoinRequests: true,
          building: { select: { workspaceId: true } },
          household: { select: { workspaceId: true } },
        },
        orderBy,
        skip,
        take: dto.limit,
      }),
    ]);

    return {
      workspaces: workspaces.map((workspace) => ({
        id: workspace.id,
        name: workspace.name,
        description: workspace.description,
        type: workspace.building
          ? DiscoveryWorkspaceType.BUILDING
          : DiscoveryWorkspaceType.LIVING,
        allowJoinRequests: workspace.allowJoinRequests,
      })),
      pagination: {
        page: dto.page,
        limit: dto.limit,
        total,
        totalPages: Math.ceil(total / dto.limit),
      },
    };
  }

  async findPublicDetails(workspaceId: string, isPlatformAdmin = false) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: {
        id: true,
        name: true,
        description: true,
        status: true,
        isDiscoverable: true,
        allowJoinRequests: true,
        building: { select: { workspaceId: true } },
        household: { select: { workspaceId: true } },
      },
    });

    if (
      !workspace ||
      (!isPlatformAdmin &&
        (workspace.status !== WorkspaceStatus.ACTIVE ||
          !workspace.isDiscoverable)) ||
      Boolean(workspace.building) === Boolean(workspace.household)
    ) {
      // Hide both private workspaces and unknown IDs from normal users.
      throw new NotFoundException('Workspace not found');
    }

    return {
      id: workspace.id,
      name: workspace.name,
      description: workspace.description,
      type: workspace.building
        ? DiscoveryWorkspaceType.BUILDING
        : DiscoveryWorkspaceType.LIVING,
      allowJoinRequests: workspace.allowJoinRequests,
    };
  }

  // ======================================================
  // FIND ONE WORKSPACE
  // ======================================================

  async findOne(
    workspaceId: string,
    userId: string,
    isPlatformAdmin = false,
  ) {
    const workspace = await this.prisma.workspace.findUnique({
      where: {
        id: workspaceId,
      },
      include: {
        building: true,
        household: true,
        _count: {
          select: {
            memberships: {
              where: {
                status: 'ACTIVE',
              },
            },
          },
        },
      },
    });

    if (!workspace) {
      throw new NotFoundException(
        `Workspace ${workspaceId} not found`,
      );
    }

    if (isPlatformAdmin && !workspace.household) {
      return {
        id: workspace.id,
        name: workspace.name,
        description: workspace.description,
        status: workspace.status,
        isDiscoverable: workspace.isDiscoverable,
        allowJoinRequests: workspace.allowJoinRequests,
        allowProviderAssignments: workspace.allowProviderAssignments,
        createdAt: workspace.createdAt,
        type: workspace.building
          ? WorkspaceType.BUILDING
          : WorkspaceType.LIVING,
        building: workspace.building,
        household: workspace.household,
        memberCount: workspace._count.memberships,
        myMembership: {
          role: 'PLATFORM_ADMIN',
          status: 'ACTIVE',
          permissions: ['*'],
        },
      };
    }

    if (workspace.status !== WorkspaceStatus.ACTIVE) {
      throw new ForbiddenException(
        'This workspace is not currently available',
      );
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
      isDiscoverable: workspace.isDiscoverable,
      allowJoinRequests: workspace.allowJoinRequests,
      allowProviderAssignments: workspace.allowProviderAssignments,
      createdAt: workspace.createdAt,
      type: workspace.building
        ? WorkspaceType.BUILDING
        : WorkspaceType.LIVING,
      building: workspace.building,
      household: workspace.household,
      memberCount: workspace._count.memberships,
      myMembership: {
        id: membership.id,
        role: membership.role.name,
        status: membership.status,
        joinedAt: membership.joinedAt,
        permissions: membership.role.permissions.map(
          (permission) => permission.code,
        ),
      },
    };
  }

  // ======================================================
  // SELECT WORKSPACE
  // ======================================================

  async selectWorkspace(
    workspaceId: string,
    userId: string,
    isPlatformAdmin = false,
  ) {
    return this.findOne(
      workspaceId,
      userId,
      isPlatformAdmin,
    );
  }

  // ======================================================
  // UPDATE WORKSPACE
  // ======================================================

  async update(
    workspaceId: string,
    userId: string,
    dto: UpdateWorkspaceDto,
    isPlatformAdmin = false,
  ) {
    await this.assertCanManageWorkspace(
      workspaceId,
      userId,
      isPlatformAdmin,
    );

    await this.prisma.$transaction(async (tx) => {
      const current = await tx.workspace.findUnique({
        where: {
          id: workspaceId,
        },
        include: {
          building: true,
          household: true,
        },
      });

      if (!current) {
        throw new NotFoundException(
          `Workspace ${workspaceId} not found`,
        );
      }

      if (current.status !== WorkspaceStatus.ACTIVE) {
        throw new ForbiddenException(
          'Only active workspaces can be edited',
        );
      }

      const nextIsDiscoverable =
        dto.isDiscoverable ?? current.isDiscoverable;
      const nextAllowJoinRequests =
        dto.allowJoinRequests ??
        (dto.isDiscoverable === false
          ? false
          : current.allowJoinRequests);
      const nextAllowProviderAssignments = dto.allowProviderAssignments ??
        (dto.isDiscoverable === false ? false : current.allowProviderAssignments);

      if (nextAllowJoinRequests && !nextIsDiscoverable) {
        throw new BadRequestException(
          'Join requests can only be enabled for discoverable workspaces',
        );
      }
      if (nextAllowProviderAssignments && !nextIsDiscoverable) {
        throw new BadRequestException(
          'Provider assignments can only be enabled for discoverable workspaces',
        );
      }

      let updatedName: string | undefined;

      if (dto.name !== undefined) {
        updatedName = dto.name.trim();

        if (updatedName.length < 2) {
          throw new BadRequestException(
            'Workspace name must contain at least 2 characters',
          );
        }
      }

      if (current.building) {
        if (
          dto.address !== undefined &&
          !dto.address.trim()
        ) {
          throw new BadRequestException(
            'Building address cannot be empty',
          );
        }

        if (
          dto.city !== undefined &&
          !dto.city.trim()
        ) {
          throw new BadRequestException(
            'Building city cannot be empty',
          );
        }

        if (
          dto.numberOfFloors !== undefined &&
          dto.numberOfFloors < 1
        ) {
          throw new BadRequestException(
            'Number of floors must be at least 1',
          );
        }
      }

      await tx.workspace.update({
        where: {
          id: workspaceId,
        },
        data: {
          ...(updatedName !== undefined
            ? { name: updatedName }
            : {}),
          ...(dto.description !== undefined
            ? {
                description:
                  dto.description.trim() || null,
              }
            : {}),
          ...(dto.isDiscoverable !== undefined
            ? { isDiscoverable: dto.isDiscoverable }
            : {}),
          ...(dto.allowJoinRequests !== undefined ||
          (dto.isDiscoverable === false && current.allowJoinRequests)
            ? { allowJoinRequests: nextAllowJoinRequests }
            : {}),
          ...(dto.allowProviderAssignments !== undefined
            ? { allowProviderAssignments: nextAllowProviderAssignments }
            : dto.isDiscoverable === false && current.allowProviderAssignments
              ? { allowProviderAssignments: false }
            : {}),
        },
      });

      if (current.building) {
        const buildingData = {
          ...(dto.address !== undefined
            ? { address: dto.address.trim() }
            : {}),
          ...(dto.city !== undefined
            ? { city: dto.city.trim() }
            : {}),
          ...(dto.numberOfFloors !== undefined
            ? { numberOfFloors: dto.numberOfFloors }
            : {}),
        };

        if (Object.keys(buildingData).length > 0) {
          await tx.building.update({
            where: {
              workspaceId,
            },
            data: buildingData,
          });
        }
      }

      if (current.household) {
        const householdData = {
          ...(updatedName !== undefined
            ? { name: updatedName }
            : {}),
          ...(dto.description !== undefined
            ? {
                description:
                  dto.description.trim() || null,
              }
            : {}),
          ...(dto.address !== undefined
            ? {
                address:
                  dto.address.trim() || null,
              }
            : {}),
        };

        if (Object.keys(householdData).length > 0) {
          await tx.household.update({
            where: {
              workspaceId,
            },
            data: householdData,
          });
        }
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

    return this.findOne(
      workspaceId,
      userId,
      isPlatformAdmin,
    );
  }

  // ======================================================
  // UPDATE WORKSPACE STATUS
  // ======================================================

  async updateStatus(
    workspaceId: string,
    userId: string,
    status: WorkspaceStatus,
    isPlatformAdmin = false,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.findUnique({
        where: {
          id: workspaceId,
        },
        select: { id: true, status: true, household: { select: { workspaceId: true } } },
      });

      if (!workspace) {
        throw new NotFoundException(
          `Workspace ${workspaceId} not found`,
        );
      }

      if (isPlatformAdmin && workspace.household) {
        throw new ForbiddenException('Platform administrators do not have automatic access to private households');
      }

      if (!isPlatformAdmin) {
        const membership = await tx.membership.findUnique({
          where: {
            userId_workspaceId: {
              userId,
              workspaceId,
            },
          },
          include: {
            role: true,
          },
        });

        if (
          !membership ||
          membership.status !== 'ACTIVE' ||
          membership.role.name !== 'OWNER'
        ) {
          throw new ForbiddenException(
            'Only the workspace OWNER or a Platform Administrator can update workspace status',
          );
        }
      }

      if (workspace.status === status) {
        return tx.workspace.findUnique({
          where: {
            id: workspaceId,
          },
          include: {
            building: true,
            household: true,
          },
        });
      }

      const updated = await tx.workspace.update({
        where: {
          id: workspaceId,
        },
        data: {
          status,
        },
        include: {
          building: true,
          household: true,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'WORKSPACE_STATUS_UPDATED',
          entityType: 'WORKSPACE',
          entityId: workspaceId,
          userId,
          workspaceId,
        },
      });

      return updated;
    });
  }

  // ======================================================
  // ARCHIVE WORKSPACE
  // ======================================================

  async archive(
    workspaceId: string,
    userId: string,
    isPlatformAdmin = false,
  ) {
    return this.updateStatus(
      workspaceId,
      userId,
      WorkspaceStatus.ARCHIVED,
      isPlatformAdmin,
    );
  }

  // ======================================================
  // TRANSFER OWNERSHIP
  // ======================================================

  async transferOwnership(
    workspaceId: string,
    currentUserId: string,
    targetUserId: string,
    isPlatformAdmin = false,
  ) {
    if (currentUserId === targetUserId) {
      throw new BadRequestException(
        'You are already the owner of this workspace',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.findUnique({
        where: {
          id: workspaceId,
        },
        select: {
          id: true,
          status: true,
          household: { select: { workspaceId: true } },
        },
      });

      if (!workspace) {
        throw new NotFoundException(
          `Workspace ${workspaceId} not found`,
        );
      }

      if (isPlatformAdmin && workspace.household) {
        throw new ForbiddenException('Platform administrators do not have automatic access to private households');
      }

      if (workspace.status !== WorkspaceStatus.ACTIVE) {
        throw new BadRequestException(
          'Ownership can only be transferred for active workspaces',
        );
      }

      if (!isPlatformAdmin) {
        const currentMembership = await tx.membership.findUnique({
          where: {
            userId_workspaceId: {
              userId: currentUserId,
              workspaceId,
            },
          },
          include: {
            role: true,
          },
        });

        if (
          !currentMembership ||
          currentMembership.status !== 'ACTIVE' ||
          currentMembership.role.name !== 'OWNER'
        ) {
          throw new ForbiddenException(
            'Only the active workspace OWNER can transfer ownership',
          );
        }
      }

      const targetMembership = await tx.membership.findUnique({
        where: {
          userId_workspaceId: {
            userId: targetUserId,
            workspaceId,
          },
        },
        include: {
          user: {
            select: { isActive: true },
          },
        },
      });

      if (
        !targetMembership ||
        targetMembership.status !== 'ACTIVE' ||
        !targetMembership.user.isActive
      ) {
        throw new BadRequestException(
          'Target user must be active and have an active membership in this workspace',
        );
      }

      const ownerRole = await tx.role.findFirst({
        where: {
          workspaceId: null,
          name: 'OWNER',
        },
      });

      const managerRole = await tx.role.findFirst({
        where: {
          workspaceId: null,
          name: 'MANAGER',
        },
      });

      if (!ownerRole || !managerRole) {
        throw new InternalServerErrorException(
          'Predefined OWNER or MANAGER roles not found',
        );
      }

      // Demote every other OWNER to MANAGER.
      // This also handles transfers performed by Platform Admin.
      await tx.membership.updateMany({
        where: {
          workspaceId,
          roleId: ownerRole.id,
          userId: {
            not: targetUserId,
          },
        },
        data: {
          roleId: managerRole.id,
        },
      });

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

  // ======================================================
  // PERMISSION HELPERS
  // ======================================================

  private async assertCanManageWorkspace(
    workspaceId: string,
    userId: string,
    isPlatformAdmin: boolean,
  ) {
    const workspace = await this.prisma.workspace.findUnique({
      where: {
        id: workspaceId,
      },
      select: {
        id: true,
        status: true,
        household: { select: { workspaceId: true } },
      },
    });

    if (!workspace) {
      throw new NotFoundException(
        `Workspace ${workspaceId} not found`,
      );
    }

    if (workspace.status !== WorkspaceStatus.ACTIVE) {
      throw new ForbiddenException(
        'Only active workspaces can be edited',
      );
    }

    // Platform access is for platform operations, not private household data.
    if (isPlatformAdmin && workspace.household) {
      throw new ForbiddenException('Platform administrators do not have automatic access to private households');
    }

    if (isPlatformAdmin) {
      return;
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

    const hasPermission =
      membership.role.name === 'OWNER' ||
      (membership.role.name !== 'PROVIDER' && membership.role.permissions.some(
        (permission) => permission.code === 'workspace:edit',
      ));

    if (!hasPermission) {
      throw new ForbiddenException(
        'You lack the workspace:edit permission to update this workspace',
      );
    }
  }
}
