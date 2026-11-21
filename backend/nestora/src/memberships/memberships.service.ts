import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdateMembershipDto } from './dto/update-membership.dto.js';

@Injectable()
export class MembershipsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * List all members of a workspace
   */
  async findAll(workspaceId: string) {
    const memberships = await this.prisma.membership.findMany({
      where: { workspaceId },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            avatar: true,
            phone: true,
          },
        },
        role: {
          select: {
            id: true,
            name: true,
            isCustom: true,
            permissions: {
              select: {
                id: true,
                code: true,
              },
            },
          },
        },
      },
      orderBy: [{ status: 'asc' }, { joinedAt: 'asc' }],
    });

    return memberships.map((m) => ({
      id: m.id,
      userId: m.userId,
      status: m.status,
      joinedAt: m.joinedAt,
      user: m.user,
      role: {
        id: m.role.id,
        name: m.role.name,
        isCustom: m.role.isCustom,
        permissions: m.role.permissions.map((p) => p.code),
      },
    }));
  }

  /**
   * Update member status or role
   */
  async update(
    workspaceId: string,
    memberId: string,
    operatorUserId: string,
    dto: UpdateMembershipDto,
    isPlatformAdmin = false,
  ) {
    const membership = await this.prisma.membership.findFirst({
      where: {
        id: memberId,
        workspaceId,
      },
      include: { role: true },
    });

    if (!membership) {
      throw new NotFoundException(`Membership ${memberId} not found in workspace`);
    }

    // Users cannot change their own role unless platform admin
    if (membership.userId === operatorUserId && !isPlatformAdmin && dto.roleId && dto.roleId !== membership.roleId) {
      throw new BadRequestException('Workspace members cannot change their own role.');
    }

    // Protect workspace OWNER from status changes or demotion through generic update
    if (membership.role.name === 'OWNER') {
      if (dto.status && dto.status !== 'ACTIVE') {
        throw new BadRequestException(
          'Cannot suspend or change status of workspace OWNER. Transfer ownership first.',
        );
      }
      if (dto.roleId && dto.roleId !== membership.roleId) {
        throw new BadRequestException(
          'Cannot change role of workspace OWNER via membership update. Use /transfer-ownership.',
        );
      }
    }

    // Role assignment validation
    if (dto.roleId && dto.roleId !== membership.roleId) {
      const targetRole = await this.prisma.role.findFirst({
        where: {
          id: dto.roleId,
          OR: [{ workspaceId: null }, { workspaceId }],
        },
        include: { permissions: true },
      });

      if (!targetRole) {
        throw new NotFoundException(`Role ${dto.roleId} not found`);
      }

      if (targetRole.name === 'OWNER') {
        throw new BadRequestException(
          'Cannot assign OWNER role directly. Use the /transfer-ownership endpoint.',
        );
      }

      // Check privilege escalation for the operator
      if (!isPlatformAdmin) {
        const operatorMembership = await this.prisma.membership.findUnique({
          where: {
            userId_workspaceId: { userId: operatorUserId, workspaceId },
          },
          include: {
            role: {
              include: { permissions: true },
            },
          },
        });

        if (operatorMembership && operatorMembership.role.name !== 'OWNER') {
          const operatorPermissions = new Set(
            operatorMembership.role.permissions.map((p) => p.code),
          );
          const targetPermissions = targetRole.permissions.map((p) => p.code);
          const missing = targetPermissions.filter(
            (code) => !operatorPermissions.has(code),
          );

          if (missing.length > 0) {
            throw new ForbiddenException(
              `Privilege escalation prevented: You cannot assign a role with permissions you do not possess (${missing.join(', ')})`,
            );
          }
        }
      }
    }

    const updated = await this.prisma.membership.update({
      where: { id: memberId },
      data: {
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.roleId ? { roleId: dto.roleId } : {}),
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            avatar: true,
            phone: true,
          },
        },
        role: {
          select: {
            id: true,
            name: true,
            isCustom: true,
            permissions: {
              select: {
                id: true,
                code: true,
              },
            },
          },
        },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'MEMBERSHIP_UPDATED',
        entityType: 'MEMBERSHIP',
        entityId: memberId,
        userId: operatorUserId,
        workspaceId,
      },
    });

    return {
      id: updated.id,
      userId: updated.userId,
      status: updated.status,
      joinedAt: updated.joinedAt,
      user: updated.user,
      role: {
        id: updated.role.id,
        name: updated.role.name,
        isCustom: updated.role.isCustom,
        permissions: updated.role.permissions.map((p) => p.code),
      },
    };
  }

  /**
   * Remove a member from the workspace
   */
  async remove(
    workspaceId: string,
    memberId: string,
    operatorUserId: string,
    isPlatformAdmin = false,
  ) {
    const membership = await this.prisma.membership.findFirst({
      where: {
        id: memberId,
        workspaceId,
      },
      include: { role: true },
    });

    if (!membership) {
      throw new NotFoundException(`Membership ${memberId} not found`);
    }

    if (membership.role.name === 'OWNER') {
      throw new BadRequestException(
        'Cannot remove the workspace OWNER. Transfer ownership first.',
      );
    }

    // Update status to LEFT (preserving relational records)
    await this.prisma.membership.update({
      where: { id: memberId },
      data: { status: 'LEFT' },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'MEMBER_REMOVED',
        entityType: 'MEMBERSHIP',
        entityId: memberId,
        userId: operatorUserId,
        workspaceId,
      },
    });

    return { message: 'Member successfully removed from workspace' };
  }
}

