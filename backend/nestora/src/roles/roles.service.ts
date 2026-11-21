import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCustomRoleDto } from './dto/create-custom-role.dto.js';
import { UpdateCustomRoleDto } from './dto/update-custom-role.dto.js';

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Get all system permissions
   */
  async getAllPermissions() {
    return this.prisma.permission.findMany({
      orderBy: { code: 'asc' },
    });
  }

  /**
   * Get all roles available for a workspace (global predefined + workspace custom)
   */
  async getAvailableRoles(workspaceId: string) {
    return this.prisma.role.findMany({
      where: {
        OR: [{ workspaceId: null }, { workspaceId }],
      },
      include: {
        permissions: {
          select: {
            id: true,
            code: true,
            description: true,
          },
        },
      },
      orderBy: [{ isCustom: 'asc' }, { name: 'asc' }],
    });
  }

  /**
   * Get single role details
   */
  async getRole(workspaceId: string, roleId: string) {
    const role = await this.prisma.role.findFirst({
      where: {
        id: roleId,
        OR: [{ workspaceId: null }, { workspaceId }],
      },
      include: {
        permissions: {
          select: {
            id: true,
            code: true,
            description: true,
          },
        },
      },
    });

    if (!role) {
      throw new NotFoundException(`Role ${roleId} not found`);
    }

    return role;
  }

  /**
   * Create custom role within workspace, preventing privilege escalation
   */
  async createCustomRole(
    workspaceId: string,
    userId: string,
    dto: CreateCustomRoleDto,
    isPlatformAdmin = false,
  ) {
    const roleName = dto.name.trim().toUpperCase();

    // Check duplicate name in workspace
    const existing = await this.prisma.role.findFirst({
      where: {
        name: roleName,
        OR: [{ workspaceId: null }, { workspaceId }],
      },
    });

    if (existing) {
      throw new ConflictException(
        `Role with name "${roleName}" already exists for this workspace`,
      );
    }

    // Verify all requested permission codes exist in DB
    const validPermissions = await this.prisma.permission.findMany({
      where: {
        code: { in: dto.permissionCodes },
      },
    });

    if (validPermissions.length !== dto.permissionCodes.length) {
      const foundCodes = new Set(validPermissions.map((p) => p.code));
      const invalid = dto.permissionCodes.filter((c) => !foundCodes.has(c));
      throw new BadRequestException(
        `Invalid permission codes specified: ${invalid.join(', ')}`,
      );
    }

    // Prevent privilege escalation: user cannot grant permissions they do not possess
    await this.assertNoPrivilegeEscalation(
      workspaceId,
      userId,
      dto.permissionCodes,
      isPlatformAdmin,
    );

    const role = await this.prisma.role.create({
      data: {
        name: roleName,
        description: dto.description?.trim() || null,
        isCustom: true,
        workspaceId,
        permissions: {
          connect: validPermissions.map((p) => ({ id: p.id })),
        },
      },
      include: {
        permissions: {
          select: {
            id: true,
            code: true,
            description: true,
          },
        },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'ROLE_CREATED',
        entityType: 'ROLE',
        entityId: role.id,
        userId,
        workspaceId,
      },
    });

    return role;
  }

  /**
   * Update custom role
   */
  async updateCustomRole(
    workspaceId: string,
    roleId: string,
    userId: string,
    dto: UpdateCustomRoleDto,
    isPlatformAdmin = false,
  ) {
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
    });

    if (!role) {
      throw new NotFoundException(`Role ${roleId} not found`);
    }

    if (!role.isCustom || role.workspaceId !== workspaceId) {
      throw new BadRequestException('Cannot modify global predefined system roles');
    }

    let roleName = role.name;
    if (dto.name) {
      roleName = dto.name.trim().toUpperCase();
      if (roleName !== role.name) {
        const existing = await this.prisma.role.findFirst({
          where: {
            name: roleName,
            id: { not: roleId },
            OR: [{ workspaceId: null }, { workspaceId }],
          },
        });
        if (existing) {
          throw new ConflictException(
            `Role with name "${roleName}" already exists for this workspace`,
          );
        }
      }
    }

    let validPermissions;
    if (dto.permissionCodes) {
      validPermissions = await this.prisma.permission.findMany({
        where: { code: { in: dto.permissionCodes } },
      });

      if (validPermissions.length !== dto.permissionCodes.length) {
        throw new BadRequestException('One or more permission codes are invalid');
      }

      await this.assertNoPrivilegeEscalation(
        workspaceId,
        userId,
        dto.permissionCodes,
        isPlatformAdmin,
      );
    }

    const updated = await this.prisma.role.update({
      where: { id: roleId },
      data: {
        name: roleName,
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() || null }
          : {}),
        ...(validPermissions
          ? {
              permissions: {
                set: validPermissions.map((p) => ({ id: p.id })),
              },
            }
          : {}),
      },
      include: {
        permissions: {
          select: {
            id: true,
            code: true,
            description: true,
          },
        },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'ROLE_UPDATED',
        entityType: 'ROLE',
        entityId: roleId,
        userId,
        workspaceId,
      },
    });

    return updated;
  }

  /**
   * Delete custom role
   */
  async deleteCustomRole(
    workspaceId: string,
    roleId: string,
    userId: string,
    isPlatformAdmin = false,
  ) {
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
    });

    if (!role) {
      throw new NotFoundException(`Role ${roleId} not found`);
    }

    if (!role.isCustom || role.workspaceId !== workspaceId) {
      throw new BadRequestException('Cannot delete global predefined system roles');
    }

    // Check if role is actively in use
    const activeMembersCount = await this.prisma.membership.count({
      where: {
        roleId,
        status: 'ACTIVE',
      },
    });

    if (activeMembersCount > 0) {
      throw new BadRequestException(
        `Cannot delete role "${role.name}": It is currently assigned to ${activeMembersCount} active member(s). Reassign them first.`,
      );
    }

    await this.prisma.role.delete({
      where: { id: roleId },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'ROLE_DELETED',
        entityType: 'ROLE',
        entityId: roleId,
        userId,
        workspaceId,
      },
    });

    return { message: `Role ${role.name} deleted successfully` };
  }

  // --- Helpers ---

  private async assertNoPrivilegeEscalation(
    workspaceId: string,
    userId: string,
    requestedPermissions: string[],
    isPlatformAdmin: boolean,
  ) {
    if (isPlatformAdmin) return;

    const membership = await this.prisma.membership.findUnique({
      where: {
        userId_workspaceId: { userId, workspaceId },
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
      throw new ForbiddenException('Active membership required');
    }

    // Owner has unrestricted permission grant capabilities within their workspace
    if (membership.role.name === 'OWNER') {
      return;
    }

    const userHeldCodes = new Set(
      membership.role.permissions.map((p) => p.code),
    );

    const missing = requestedPermissions.filter((code) => !userHeldCodes.has(code));
    if (missing.length > 0) {
      throw new ForbiddenException(
        `Privilege escalation prevented: You cannot grant permissions you do not possess (${missing.join(', ')})`,
      );
    }
  }
}

