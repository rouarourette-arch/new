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
import {
  getIncompatibleWorkspacePermissions,
  type WorkspacePermissionType,
} from './permission-workspace-applicability.js';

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
  async getAvailableRoles(
    workspaceId: string,
    userId: string,
    isPlatformAdmin = false,
  ) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: {
        building: { select: { workspaceId: true } },
        household: { select: { workspaceId: true } },
      },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    if (Boolean(workspace.building) === Boolean(workspace.household)) {
      throw new ConflictException('Workspace specialization is invalid');
    }

    const member = isPlatformAdmin
      ? null
      : await this.prisma.membership.findUnique({
          where: { userId_workspaceId: { userId, workspaceId } },
          include: { role: { include: { permissions: true } } },
        });
    if (!isPlatformAdmin && (!member || member.status !== 'ACTIVE')) {
      throw new ForbiddenException('Active workspace membership is required');
    }
    const isOwner = member?.role.name === 'OWNER';
    const workspaceType: WorkspacePermissionType = workspace.building ? 'BUILDING' : 'LIVING';
    const heldCodes = new Set(member?.role.permissions.map((permission) => permission.code) ?? []);
    if (!isOwner && !isPlatformAdmin && !heldCodes.has('roles:assign')) return [];

    const roles = await this.prisma.role.findMany({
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
    return roles.filter((role) => {
      if (role.name === 'OWNER' || role.name === 'PROVIDER' || role.name === 'PLATFORM_ADMIN') return false;
      if (role.name === 'MANAGER' && !isOwner) return false;
      if (role.name === 'MANAGER' && workspaceType !== 'BUILDING') return false;
      if (role.name === 'ROOMMATE' && !workspace.household) return false;
      if (role.name === 'RESIDENT' && !workspace.building) return false;
      if (role.permissions.some((permission) => permission.code.startsWith('admin:'))) return false;
      if (isOwner || isPlatformAdmin) return true;
      return role.permissions.every((permission) => heldCodes.has(permission.code));
    });
  }

  async getInvitationRoles(workspaceId: string, userId: string, isPlatformAdmin = false) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { building: { select: { workspaceId: true } }, household: { select: { workspaceId: true } } },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    if (Boolean(workspace.building) === Boolean(workspace.household)) throw new ConflictException('Workspace specialization is invalid');

    const member = isPlatformAdmin ? null : await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
      include: { role: { include: { permissions: true } } },
    });
    if (!isPlatformAdmin && (!member || member.status !== 'ACTIVE')) throw new ForbiddenException('Active workspace membership is required');
    const isOwner = member?.role.name === 'OWNER';
    const heldCodes = new Set(member?.role.permissions.map(permission => permission.code) ?? []);
    const roles = await this.prisma.role.findMany({
      where: { OR: [{ workspaceId: null }, { workspaceId }] },
      include: { permissions: { select: { id: true, code: true, description: true } } },
      orderBy: [{ isCustom: 'asc' }, { name: 'asc' }],
    });
    return roles.filter(role => {
      const name = role.name.toUpperCase();
      if (['OWNER', 'MANAGER', 'PROVIDER', 'PLATFORM_ADMIN'].includes(name) || name.startsWith('PLATFORM_')) return false;
      if (role.workspaceId === null && !['RESIDENT', 'ROOMMATE'].includes(name)) return false;
      if (name === 'ROOMMATE' && !workspace.household) return false;
      if (name === 'RESIDENT' && !workspace.building) return false;
      if (role.permissions.some(permission => permission.code.startsWith('admin:'))) return false;
      return isOwner || isPlatformAdmin || role.permissions.every(permission => heldCodes.has(permission.code));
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
    this.validateWorkspaceRoleName(roleName);
    const workspaceType = await this.getWorkspaceType(workspaceId);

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
    this.validateWorkspacePermissionCodes(dto.permissionCodes);
    this.validatePermissionWorkspaceTypes(dto.permissionCodes, workspaceType);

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
      include: { permissions: { select: { id: true, code: true } } },
    });

    if (!role) {
      throw new NotFoundException(`Role ${roleId} not found`);
    }

    if (!role.isCustom || role.workspaceId !== workspaceId) {
      throw new BadRequestException('Cannot modify global predefined system roles');
    }

    const workspaceType = await this.getWorkspaceType(workspaceId);

    let roleName = role.name;
    if (dto.name) {
      roleName = dto.name.trim().toUpperCase();
      this.validateWorkspaceRoleName(roleName);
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
      this.validateWorkspacePermissionCodes(dto.permissionCodes);
      this.validatePermissionWorkspaceTypes(dto.permissionCodes, workspaceType);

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
        action: dto.permissionCodes !== undefined
          ? 'ROLE_PERMISSIONS_UPDATED'
          : 'ROLE_UPDATED',
        entityType: 'ROLE',
        entityId: roleId,
        userId,
        workspaceId,
      },
    });

    if (dto.permissionCodes !== undefined) {
      const assignedMembers = await this.prisma.membership.findMany({
        where: { roleId, status: 'ACTIVE' },
        select: { userId: true },
      });
      if (assignedMembers.length) {
        await this.prisma.notification.createMany({
          data: assignedMembers.map(({ userId }) => ({
            userId,
            workspaceId,
            title: 'Workspace permissions updated',
            message: `Permissions for your ${updated.name} role have changed.`,
            type: 'ROLE_PERMISSIONS_UPDATED',
          })),
        });
      }
    }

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

  private validateWorkspaceRoleName(name: string) {
    if (name === 'PLATFORM_ADMIN' || name === 'PROVIDER') {
      throw new BadRequestException(`${name} is not assignable as a workspace role`);
    }
  }

  private validateWorkspacePermissionCodes(codes: string[]) {
    if (codes.some((code) => code.startsWith('admin:'))) {
      throw new BadRequestException('Platform permissions cannot be assigned to workspace roles');
    }
  }

  private async getWorkspaceType(workspaceId: string): Promise<WorkspacePermissionType> {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: {
        building: { select: { workspaceId: true } },
        household: { select: { workspaceId: true } },
      },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    if (Boolean(workspace.building) === Boolean(workspace.household)) {
      throw new ConflictException('Workspace specialization is invalid');
    }
    return workspace.building ? 'BUILDING' : 'LIVING';
  }

  private validatePermissionWorkspaceTypes(codes: string[], workspaceType: WorkspacePermissionType) {
    const incompatible = getIncompatibleWorkspacePermissions(codes, workspaceType);
    if (incompatible.length) {
      throw new BadRequestException(
        `Permission(s) incompatible with ${workspaceType} workspace: ${incompatible.join(', ')}`,
      );
    }
  }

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

