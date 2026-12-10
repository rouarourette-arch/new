import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  MembershipStatus,
  Prisma,
  WorkspaceStatus,
} from '../../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdateMembershipDto } from './dto/update-membership.dto.js';
import { ContributionPointsService } from '../living/contribution-points/contribution-points.service.js';

const MEMBER_VIEW = {
  id: true,
  userId: true,
  status: true,
  joinedAt: true,
  user: { select: { id: true, fullName: true, email: true, avatar: true, phone: true, emergencyContactName: true, emergencyContactRelation: true, emergencyContactPhone: true } },
  role: {
    select: {
      id: true,
      name: true,
      isCustom: true,
      permissions: { select: { id: true, code: true } },
    },
  },
} satisfies Prisma.MembershipSelect;

@Injectable()
export class MembershipsService {
  private readonly pointsService: ContributionPointsService;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() contributionPoints?: ContributionPointsService,
  ) {
    this.pointsService = contributionPoints ?? new ContributionPointsService(prisma);
  }

  async findAll(workspaceId: string) {
    const [memberships, totals] = await Promise.all([
      this.prisma.membership.findMany({
        where: { workspaceId },
        select: MEMBER_VIEW,
        orderBy: [{ status: 'asc' }, { joinedAt: 'asc' }],
      }),
      this.pointsService.getMemberTotals(workspaceId),
    ]);
    return memberships.map((membership) =>
      this.present(membership, totals[membership.userId] ?? 0),
    );
  }

  async findOne(workspaceId: string, memberId: string) {
    const membership = await this.prisma.membership.findFirst({
      where: { id: memberId, workspaceId },
      select: MEMBER_VIEW,
    });
    if (!membership) throw new NotFoundException('Membership not found');
    const totals = await this.pointsService.getMemberTotals(workspaceId);
    return this.present(membership, totals[membership.userId] ?? 0);
  }

  async update(
    workspaceId: string,
    memberId: string,
    operatorUserId: string,
    dto: UpdateMembershipDto,
    isPlatformAdmin = false,
  ) {
    if (dto.status === undefined && dto.roleId === undefined) {
      throw new BadRequestException('At least one membership change is required');
    }
    if (dto.status !== undefined && dto.roleId !== undefined) {
      throw new BadRequestException('Change membership role and status in separate requests');
    }

    return this.prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.findUnique({
        where: { id: workspaceId },
        select: {
          status: true,
          building: { select: { workspaceId: true } },
          household: { select: { workspaceId: true } },
        },
      });
      if (!workspace) throw new NotFoundException('Workspace not found');
      if (workspace.status !== WorkspaceStatus.ACTIVE) {
        throw new ConflictException('Only active workspaces can be managed');
      }
      if (Boolean(workspace.building) === Boolean(workspace.household)) {
        throw new ConflictException('Workspace specialization is invalid');
      }

      const membership = await tx.membership.findFirst({
        where: { id: memberId, workspaceId },
        include: { role: true, user: { select: { isActive: true } } },
      });
      if (!membership) {
        throw new NotFoundException(`Membership ${memberId} not found in workspace`);
      }
      if (membership.status === MembershipStatus.LEFT) {
        throw new ConflictException('LEFT memberships cannot be changed or restored');
      }
      if (membership.status !== MembershipStatus.ACTIVE &&
        membership.status !== MembershipStatus.SUSPENDED) {
        throw new ConflictException('Only active or suspended memberships can be managed');
      }
      if (membership.role.name === 'OWNER' &&
        ((dto.status !== undefined && dto.status !== MembershipStatus.ACTIVE) ||
          (dto.roleId !== undefined && dto.roleId !== membership.roleId))) {
        throw new BadRequestException(
          'Cannot suspend, remove, or change the workspace OWNER. Transfer ownership first.',
        );
      }
      if (membership.userId === operatorUserId &&
        dto.roleId !== undefined && dto.roleId !== membership.roleId) {
        throw new BadRequestException('Members cannot change their own role');
      }

      const operator = isPlatformAdmin
        ? null
        : await tx.membership.findUnique({
            where: { userId_workspaceId: { userId: operatorUserId, workspaceId } },
            include: { role: { include: { permissions: true } } },
          });
      if (!isPlatformAdmin &&
        (!operator || operator.status !== MembershipStatus.ACTIVE)) {
        throw new ForbiddenException('Active workspace membership is required');
      }

      let targetRole: {
        id: string;
        name: string;
        workspaceId: string | null;
        permissions: { code: string }[];
      } | null = null;
      const roleChanged = dto.roleId !== undefined && dto.roleId !== membership.roleId;
      const statusChanged = dto.status !== undefined && dto.status !== membership.status;
      if (!roleChanged && !statusChanged) {
        throw new BadRequestException('The membership already has the requested values');
      }
      if (roleChanged) {
        if (membership.status !== MembershipStatus.ACTIVE) {
          throw new ConflictException('Only active memberships can change roles');
        }
        if (!membership.user.isActive) {
          throw new ConflictException('Inactive users cannot receive workspace roles');
        }
        if (!isPlatformAdmin && membership.userId !== operatorUserId &&
          operator?.role.name !== 'OWNER' &&
          !operator?.role.permissions.some((permission) => permission.code === 'roles:assign')) {
          throw new ForbiddenException('Only the OWNER or a member with roles:assign may change roles');
        }

        targetRole = await tx.role.findFirst({
          where: { id: dto.roleId!, OR: [{ workspaceId: null }, { workspaceId }] },
          include: { permissions: true },
        });
        if (!targetRole) throw new NotFoundException('Selected role is unavailable in this workspace');
        if (targetRole.name === 'OWNER') {
          throw new BadRequestException('Use the transfer-ownership endpoint to assign OWNER');
        }
        if (targetRole.name === 'PLATFORM_ADMIN' || targetRole.name === 'PROVIDER') {
          throw new BadRequestException('This role is not assignable as workspace membership');
        }
        if (targetRole.permissions.some((permission) => permission.code.startsWith('admin:'))) {
          throw new BadRequestException('Platform permissions cannot be assigned through workspace roles');
        }
        if (targetRole.name === 'MANAGER' && operator?.role.name !== 'OWNER') {
          throw new ForbiddenException('Only the workspace OWNER may assign MANAGER');
        }
        if (targetRole.name === 'MANAGER' && !workspace.building) {
          throw new BadRequestException('MANAGER is only valid in a BUILDING workspace');
        }
        if (membership.role.name === 'MANAGER' && targetRole.name !== 'MANAGER' &&
          !isPlatformAdmin && operator?.role.name !== 'OWNER') {
          throw new ForbiddenException('Only the workspace OWNER may demote a MANAGER');
        }
        if (targetRole.name === 'ROOMMATE' && !workspace.household) {
          throw new BadRequestException('ROOMMATE is only valid in a LIVING workspace');
        }
        if (targetRole.name === 'RESIDENT' && !workspace.building) {
          throw new BadRequestException('RESIDENT is only valid in a BUILDING workspace');
        }
        if (membership.role.name === 'MANAGER' && targetRole.name !== 'MANAGER') {
          const defaultRoleName = workspace.building ? 'RESIDENT' : 'ROOMMATE';
          if (targetRole.name !== defaultRoleName || targetRole.workspaceId !== null) {
            throw new BadRequestException(`MANAGER must be demoted to ${defaultRoleName}`);
          }
        }
        if (!isPlatformAdmin && operator?.role.name !== 'OWNER') {
          const held = new Set(operator?.role.permissions.map((permission) => permission.code));
          const missing = targetRole.permissions
            .map((permission) => permission.code)
            .filter((permission) => !held.has(permission));
          if (missing.length) {
            throw new ForbiddenException('Cannot assign a role with permissions you do not hold');
          }
        }
      }

      if (dto.status !== undefined) {
        if (dto.status === MembershipStatus.ACTIVE && membership.status !== MembershipStatus.ACTIVE &&
          !membership.user.isActive) {
          throw new ConflictException('Inactive users cannot be restored to active membership');
        }
        if (!isPlatformAdmin &&
          operator?.role.name !== 'OWNER' &&
          !operator?.role.permissions.some((permission) => permission.code === 'members:update_status')) {
          throw new ForbiddenException('You are not authorized to change membership status');
        }
      }

      await this.ensureActiveOwner(tx, workspaceId);
      const updated = await tx.membership.update({
        where: { id: memberId },
        data: {
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(roleChanged ? { roleId: targetRole!.id } : {}),
        },
        select: MEMBER_VIEW,
      });

      const action = roleChanged
        ? (membership.role.name === 'MANAGER' && targetRole?.name !== 'MANAGER'
            ? 'MEMBERSHIP_DEMOTED_FROM_MANAGER'
            : targetRole?.name === 'MANAGER'
              ? 'MEMBERSHIP_PROMOTED_TO_MANAGER'
              : 'MEMBERSHIP_ROLE_ASSIGNED')
        : dto.status === MembershipStatus.ACTIVE && membership.status === MembershipStatus.SUSPENDED
          ? 'MEMBERSHIP_RESTORED'
          : 'MEMBERSHIP_SUSPENDED';
      await tx.auditLog.create({
        data: { action, entityType: 'MEMBERSHIP', entityId: memberId, userId: operatorUserId, workspaceId },
      });
      await tx.notification.create({
        data: {
          userId: membership.userId,
          workspaceId,
          title: roleChanged ? 'Workspace role updated' : 'Membership status updated',
          message: roleChanged
            ? `Your workspace role changed from ${membership.role.name} to ${targetRole!.name}.`
            : `Your workspace membership status changed to ${updated.status}.`,
          type: 'MEMBERSHIP_UPDATED',
        },
      });
      return this.present(updated);
    });
  }

  async remove(
    workspaceId: string,
    memberId: string,
    operatorUserId: string,
    isPlatformAdmin = false,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.findUnique({
        where: { id: workspaceId },
        select: { status: true },
      });
      if (!workspace) throw new NotFoundException('Workspace not found');
      if (workspace.status !== WorkspaceStatus.ACTIVE) {
        throw new ConflictException('Only active workspaces can be managed');
      }
      const membership = await tx.membership.findFirst({
        where: { id: memberId, workspaceId },
        include: { role: true },
      });
      if (!membership) throw new NotFoundException('Membership not found');
      if (membership.status === MembershipStatus.LEFT) {
        throw new ConflictException('Membership is already LEFT');
      }
      if (membership.role.name === 'OWNER') {
        throw new BadRequestException('Cannot remove the workspace OWNER. Transfer ownership first.');
      }
      if (!isPlatformAdmin) {
        const operator = await tx.membership.findUnique({
          where: { userId_workspaceId: { userId: operatorUserId, workspaceId } },
          include: { role: { include: { permissions: true } } },
        });
        if (!operator || operator.status !== MembershipStatus.ACTIVE ||
          (operator.role.name !== 'OWNER' &&
            !operator.role.permissions.some((permission) => permission.code === 'members:remove'))) {
          throw new ForbiddenException('You are not authorized to remove workspace members');
        }
      }
      await this.ensureActiveOwner(tx, workspaceId);
      await tx.membership.update({ where: { id: memberId }, data: { status: MembershipStatus.LEFT } });
      await tx.auditLog.create({
        data: { action: 'MEMBER_REMOVED', entityType: 'MEMBERSHIP', entityId: memberId, userId: operatorUserId, workspaceId },
      });
      await tx.notification.create({
        data: {
          userId: membership.userId,
          workspaceId,
          title: 'Workspace membership ended',
          message: 'Your membership in this workspace has ended.',
          type: 'MEMBERSHIP_UPDATED',
        },
      });
      return { message: 'Member successfully removed from workspace' };
    });
  }

  private async ensureActiveOwner(tx: Prisma.TransactionClient, workspaceId: string) {
    const ownerCount = await tx.membership.count({
      where: {
        workspaceId,
        status: MembershipStatus.ACTIVE,
        role: { name: 'OWNER' },
        user: { isActive: true },
      },
    });
    if (ownerCount < 1) throw new ConflictException('Workspace must have an active OWNER');
  }

  private present(membership: {
    id: string;
    userId: string;
    status: MembershipStatus;
    joinedAt: Date | null;
    user: {
      id: string;
      fullName: string;
      email: string;
      avatar: string | null;
      phone: string | null;
      emergencyContactName: string | null;
      emergencyContactRelation: string | null;
      emergencyContactPhone: string | null;
    };
    role: { id: string; name: string; isCustom: boolean; permissions: { id: string; code: string }[] };
  }, contributionPoints = 0) {
    return {
      id: membership.id,
      userId: membership.userId,
      status: membership.status,
      joinedAt: membership.joinedAt,
      contributionPoints,
      user: membership.user,
      role: {
        id: membership.role.id,
        name: membership.role.name,
        isCustom: membership.role.isCustom,
        permissions: membership.role.permissions.map(({ code }) => code),
      },
    };
  }
}
