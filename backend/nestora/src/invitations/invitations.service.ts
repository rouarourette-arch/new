
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { Prisma } from '../../../generated/prisma/client.js';

import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { CreateInvitationDto } from './dto/create-invitation.dto.js';
import { InvitationStatus } from '../../../generated/prisma/client.js';

const INVITATION_EXPIRY_DAYS = 7;

const FORBIDDEN_INVITATION_ROLES = ['OWNER', 'MANAGER', 'PLATFORM_ADMIN'];

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private generateToken(): string {
    return randomBytes(32).toString('hex');
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private getExpiryDate(): Date {
    return new Date(
      Date.now() + INVITATION_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
    );
  }

  private async markExpired(invitationId: string): Promise<void> {
    await this.prisma.$transaction(async tx => {
      await this.expirePending(tx, { id: invitationId });
    });
  }

  private async expirePending(tx: Prisma.TransactionClient, where: Prisma.InvitationWhereInput) {
    const expired = await tx.invitation.findMany({
      where: { ...where, status: InvitationStatus.PENDING, expiresAt: { lte: new Date() } },
      select: { id: true, workspaceId: true, invitedById: true, invitedUserId: true },
    });
    for (const invitation of expired) {
      const changed = await tx.invitation.updateMany({ where: { id: invitation.id, status: InvitationStatus.PENDING, expiresAt: { lte: new Date() } }, data: { status: InvitationStatus.EXPIRED } });
      if (!changed.count) continue;
      if (invitation.invitedById) await tx.auditLog.create({ data: { action: 'INVITATION_EXPIRED', entityType: 'INVITATION', entityId: invitation.id, userId: invitation.invitedById, workspaceId: invitation.workspaceId } });
      if (invitation.invitedUserId) await this.notifications.createNotificationInTransaction(tx, invitation.invitedUserId, 'Workspace invitation expired', 'A workspace invitation has expired.', 'INVITATION_EXPIRED', invitation.workspaceId);
    }
  }

  private validateInvitationRole(roleName: string): void {
    if (FORBIDDEN_INVITATION_ROLES.includes(roleName.toUpperCase()) || roleName.toUpperCase().startsWith('PLATFORM_') || roleName.toUpperCase() === 'PROVIDER') {
      throw new ForbiddenException(
        'This role cannot be assigned through an invitation',
      );
    }
  }

  // =====================================================
  // CREATE INVITATION
  // =====================================================

  async create(
    workspaceId: string,
    inviterUserId: string,
    dto: CreateInvitationDto,
  ) {
    const email = dto.email.trim().toLowerCase();

    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      include: {
        building: true,
        household: true,
      },
    });

    if (!workspace) {
      throw new NotFoundException('Workspace not found');
    }
    if (workspace.status !== 'ACTIVE' || Boolean(workspace.building) === Boolean(workspace.household)) {
      throw new ConflictException('Only active, valid workspaces can receive invitations');
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
      },
    });

    if (existingUser) {
      const membership = await this.prisma.membership.findUnique({
        where: {
          userId_workspaceId: {
            userId: existingUser.id,
            workspaceId,
          },
        },
      });

      if (membership) {
        throw new ConflictException(
          'An existing membership must be resolved before an invitation is created',
        );
      }
    }

    const defaultRoleName = workspace.building ? 'RESIDENT' : 'ROOMMATE';

    const role = dto.roleId
      ? await this.prisma.role.findFirst({
          where: {
            id: dto.roleId,
            OR: [
              { workspaceId: null },
              { workspaceId },
            ],
          },
          include: { permissions: true },
        })
      : await this.prisma.role.findFirst({
          where: {
            name: defaultRoleName,
            workspaceId: null,
          },
          include: { permissions: true },
        });

    if (!role) {
      if (dto.roleId) {
        throw new BadRequestException(
          'The selected role does not exist or does not belong to this workspace',
        );
      }

      throw new InternalServerErrorException(
        `Default role "${defaultRoleName}" was not found`,
      );
    }

    this.validateInvitationRole(role.name);
    const roleName = role.name.toUpperCase();
    if (role.workspaceId === null && roleName !== defaultRoleName) {
      throw new ForbiddenException('Only the default member role or a workspace custom role may be invited');
    }
    if (role.workspaceId === workspaceId && !role.isCustom) {
      throw new ForbiddenException('Only custom workspace roles may be invited');
    }
    if ((roleName === 'ROOMMATE' && !workspace.household) ||
      (roleName === 'RESIDENT' && !workspace.building)) {
      throw new BadRequestException('The selected role does not match the workspace type');
    }
    if (role.permissions.some((permission) => permission.code.startsWith('admin:'))) {
      throw new ForbiddenException('Platform permissions cannot be assigned through invitations');
    }

    const inviterMembership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId: inviterUserId, workspaceId } },
      include: { role: { include: { permissions: true } } },
    });
    const isPlatformAdmin = Boolean(await this.prisma.platformAdmin.findUnique({
      where: { userId: inviterUserId },
      select: { id: true },
    }));
    if (!isPlatformAdmin &&
      (!inviterMembership || inviterMembership.status !== 'ACTIVE')) {
      throw new ForbiddenException('Active workspace membership is required to invite members');
    }
    if (!isPlatformAdmin && inviterMembership?.role.name !== 'OWNER') {
      const held = new Set(inviterMembership?.role.permissions.map((permission) => permission.code));
      if (role.permissions.some((permission) => !held.has(permission.code))) {
        throw new ForbiddenException('Inviter cannot assign permissions they do not hold');
      }
    }

    const now = new Date();

    const token = this.generateToken();
    const tokenHash = this.hashToken(token);
    const expiresAt = this.getExpiryDate();

    let invitation;
    try {
      invitation = await this.prisma.$transaction(async tx => {
        await this.expirePending(tx, { workspaceId, email });
        const existingInvitation = await tx.invitation.findFirst({ where: { workspaceId, email, status: InvitationStatus.PENDING, expiresAt: { gt: now } }, select: { id: true } });
        if (existingInvitation) throw new ConflictException('A pending invitation already exists for this email address');
        const created = await tx.invitation.create({
          data: { email, tokenHash, status: InvitationStatus.PENDING, expiresAt, workspaceId, roleId: role.id, invitedById: inviterUserId, invitedUserId: existingUser?.id ?? null },
          include: { workspace: { select: { id: true, name: true } }, role: { select: { id: true, name: true } } },
        });
        if (existingUser) await this.notifications.createNotificationInTransaction(
          tx,
          existingUser.id,
          'Workspace Invitation',
          `You have been invited to join "${workspace.name}". Open the invitation to review and accept it.`,
          'INVITATION',
          workspaceId,
        );
        await tx.auditLog.create({ data: { action: 'INVITATION_CREATED', entityType: 'INVITATION', entityId: created.id, userId: inviterUserId, workspaceId } });
        return created;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('A pending invitation already exists for this email address');
      throw error;
    }

    return {
      id: invitation.id,
      email: invitation.email,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      workspace: invitation.workspace,
      role: invitation.role,
      token,
    };
  }

  // =====================================================
  // LIST INVITATIONS
  // =====================================================

  async findAllForWorkspace(workspaceId: string) {
    await this.prisma.$transaction(tx => this.expirePending(tx, { workspaceId }));
    const invitations = await this.prisma.invitation.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      include: {
        role: {
          select: {
            id: true,
            name: true,
          },
        },
        invitedBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });

    return invitations.map(
      ({ tokenHash, ...invitation }) => invitation,
    );
  }

  // =====================================================
  // GET INVITATION BY TOKEN
  // =====================================================

  async getByToken(token: string) {
    const tokenHash = this.hashToken(token);
    const invitation = await this.prisma.invitation.findUnique({
      where: {
        tokenHash,
      },
      include: {
        workspace: {
          select: {
            id: true,
            name: true,
            building: { select: { workspaceId: true } },
            household: { select: { workspaceId: true } },
          },
        },
        role: { select: { id: true, name: true } },
        invitedBy: {
          select: {
            fullName: true,
          },
        },
      },
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    if (
      invitation.status === InvitationStatus.PENDING &&
      invitation.expiresAt <= new Date()
    ) {
      await this.markExpired(invitation.id);

      throw new BadRequestException(
        'Invitation has expired',
      );
    }

    return {
      id: invitation.id,
      email: invitation.email,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      role: invitation.role,
      invitedBy: invitation.invitedBy,
      workspace: {
        id: invitation.workspace.id,
        name: invitation.workspace.name,
        type: invitation.workspace.building
          ? 'BUILDING'
          : 'HOUSEHOLD',
        workspaceType: invitation.workspace.building ? 'BUILDING' : 'LIVING',
      },
    };
  }

  // =====================================================
  // ACCEPT INVITATION
  // =====================================================

  async accept(
    token: string,
    userId: string,
    userEmail: string,
  ) {
    const tokenHash = this.hashToken(token);

    const result = await this.prisma.$transaction(async (tx) => {
      const invitation = await tx.invitation.findUnique({
        where: { tokenHash },
        include: {
          role: {
            select: {
              id: true,
              name: true,
              workspaceId: true,
              isCustom: true,
              permissions: { select: { code: true } },
            },
          },
          workspace: {
            select: {
              status: true,
              name: true,
              building: { select: { workspaceId: true } },
              household: { select: { workspaceId: true } },
            },
          },
        },
      });

      if (!invitation) {
        throw new NotFoundException('Invitation not found');
      }

      if (invitation.status !== InvitationStatus.PENDING) {
        throw new BadRequestException(
          `Invitation is no longer valid (status: ${invitation.status})`,
        );
      }

      const now = new Date();

      if (invitation.expiresAt <= now) {
        await this.expirePending(tx, { id: invitation.id });

        return { expired: true as const };
      }

      if (
        userEmail.trim().toLowerCase() !==
        invitation.email.trim().toLowerCase()
      ) {
        throw new ForbiddenException(
          'This invitation was sent to a different email address',
        );
      }

      const roleName = invitation.role.name.toUpperCase();
      this.validateInvitationRole(roleName);
      if (invitation.workspace.status !== 'ACTIVE') {
        throw new ConflictException('Workspace is not active');
      }
      if (invitation.role.workspaceId !== null && invitation.role.workspaceId !== invitation.workspaceId) {
        throw new ForbiddenException('Invitation role is not valid for this workspace');
      }
      const expectedGlobalRole = invitation.workspace.building ? 'RESIDENT' : 'ROOMMATE';
      if ((invitation.role.workspaceId === null && roleName !== expectedGlobalRole) ||
        (invitation.role.workspaceId === invitation.workspaceId && !invitation.role.isCustom)) {
        throw new ForbiddenException('Invitation role is not valid for this workspace');
      }
      if ((roleName === 'ROOMMATE' && !invitation.workspace.household) ||
        (roleName === 'RESIDENT' && !invitation.workspace.building) ||
        invitation.role.permissions.some((permission) => permission.code.startsWith('admin:'))) {
        throw new ForbiddenException('Invitation role is not valid for this workspace');
      }

      const existingMembership = await tx.membership.findUnique({
        where: { userId_workspaceId: { userId, workspaceId: invitation.workspaceId } },
      });
      if (existingMembership) {
        throw new ConflictException('An existing membership must be resolved before accepting this invitation');
      }

      const claimed = await tx.invitation.updateMany({
        where: {
          id: invitation.id,
          status: InvitationStatus.PENDING,
          expiresAt: { gt: now },
        },
        data: {
          status: InvitationStatus.ACCEPTED,
          acceptedAt: now,
          invitedUserId: userId,
        },
      });

      if (claimed.count !== 1) {
        throw new ConflictException(
          'This invitation has already been processed',
        );
      }

      const membership = await tx.membership.create({
        data: {
          userId,
          workspaceId: invitation.workspaceId,
          roleId: invitation.roleId,
          status: 'ACTIVE',
          joinedAt: now,
        },
        include: {
          role: {
            select: {
              name: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'INVITATION_ACCEPTED',
          entityType: 'INVITATION',
          entityId: invitation.id,
          userId,
          workspaceId: invitation.workspaceId,
        },
      });

      if (invitation.invitedById) await this.notifications.createNotificationInTransaction(
        tx,
        invitation.invitedById,
        'Invitation accepted',
        `${invitation.email} accepted your invitation to join the workspace.`,
        'INVITATION_ACCEPTED',
        invitation.workspaceId,
      );

      return {
        expired: false as const,
        workspaceId: invitation.workspaceId,
        role: membership.role.name,
        workspaceName: invitation.workspace.name,
        workspaceType: invitation.workspace.building ? 'BUILDING' as const : 'LIVING' as const,
      };
    });

    if (result.expired) {
      throw new BadRequestException('Invitation has expired');
    }

    return {
      message: 'Invitation accepted successfully',
      workspaceId: result.workspaceId,
      role: result.role,
      workspace: { id: result.workspaceId, name: result.workspaceName, type: result.workspaceType },
      workspaceType: result.workspaceType,
    };
  }

  // =====================================================
  // REJECT INVITATION
  // =====================================================

  async reject(token: string) {
    const tokenHash = this.hashToken(token);

    const result = await this.prisma.$transaction(async (tx) => {
      const invitation = await tx.invitation.findUnique({
        where: { tokenHash },
      });

      if (!invitation) {
        throw new NotFoundException('Invitation not found');
      }

      if (invitation.status !== InvitationStatus.PENDING) {
        throw new BadRequestException(
          `Invitation is no longer valid (status: ${invitation.status})`,
        );
      }

      const now = new Date();

      if (invitation.expiresAt <= now) {
        await this.expirePending(tx, { id: invitation.id });

        return { expired: true as const };
      }

      const rejected = await tx.invitation.updateMany({
        where: {
          id: invitation.id,
          status: InvitationStatus.PENDING,
          expiresAt: { gt: now },
        },
        data: {
          status: InvitationStatus.REJECTED,
        },
      });

      if (rejected.count !== 1) {
        throw new ConflictException(
          'This invitation has already been processed',
        );
      }

      const auditActorId = invitation.invitedUserId ?? invitation.invitedById;
      if (auditActorId) await tx.auditLog.create({ data: { action: 'INVITATION_REJECTED', entityType: 'INVITATION', entityId: invitation.id, userId: auditActorId, workspaceId: invitation.workspaceId } });
      if (invitation.invitedById) await this.notifications.createNotificationInTransaction(tx, invitation.invitedById, 'Invitation rejected', 'An invitation you sent was rejected.', 'INVITATION_REJECTED', invitation.workspaceId);

      return { expired: false as const };
    });

    if (result.expired) {
      throw new BadRequestException('Invitation has expired');
    }

    return {
      message: 'Invitation rejected successfully',
    };
  }

  // =====================================================
  // REVOKE INVITATION
  // =====================================================

  async revoke(
    workspaceId: string,
    invitationId: string,
    userId: string,
  ) {
    const result = await this.prisma.$transaction(async tx => {
      const invitation = await tx.invitation.findFirst({ where: { id: invitationId, workspaceId } });
      if (!invitation) throw new NotFoundException('Invitation not found');
      if (invitation.status === InvitationStatus.PENDING && invitation.expiresAt <= new Date()) {
        await this.expirePending(tx, { id: invitationId });
        return { expired: true as const };
      }
      if (invitation.status !== InvitationStatus.PENDING) throw new BadRequestException(`Cannot revoke invitation with status "${invitation.status}"`);
      const result = await tx.invitation.updateMany({ where: { id: invitationId, workspaceId, status: InvitationStatus.PENDING }, data: { status: InvitationStatus.REVOKED } });
      if (result.count !== 1) throw new ConflictException('This invitation has already been processed');
      await tx.auditLog.create({ data: { action: 'INVITATION_REVOKED', entityType: 'INVITATION', entityId: invitationId, userId, workspaceId } });
      if (invitation.invitedUserId) await this.notifications.createNotificationInTransaction(tx, invitation.invitedUserId, 'Workspace invitation revoked', 'A workspace invitation was revoked.', 'INVITATION_REVOKED', workspaceId);
      return { expired: false as const };
    });
    if (result.expired) throw new BadRequestException('Invitation has expired');

    return {
      message: 'Invitation revoked successfully',
    };
  }

  // =====================================================
  // RESEND INVITATION
  // =====================================================

  async resend(
    workspaceId: string,
    invitationId: string,
    userId: string,
  ) {
    const token = this.generateToken();
    const tokenHash = this.hashToken(token);
    const expiresAt = this.getExpiryDate();
    const result = await this.prisma.$transaction(async tx => {
      const current = await tx.invitation.findFirst({ where: { id: invitationId, workspaceId } });
      if (!current) throw new NotFoundException('Invitation not found');
      if (current.status !== InvitationStatus.PENDING) throw new BadRequestException(`Cannot resend invitation with status "${current.status}"`);
      if (current.expiresAt <= new Date()) {
        await this.expirePending(tx, { id: invitationId });
        return { expired: true as const, invitation: current };
      }
      const updated = await tx.invitation.updateMany({ where: { id: invitationId, workspaceId, status: InvitationStatus.PENDING, tokenHash: current.tokenHash }, data: { tokenHash, expiresAt } });
      if (updated.count !== 1) throw new ConflictException('Invitation changed during resend. Please try again.');
      await tx.auditLog.create({ data: { action: 'INVITATION_RESENT', entityType: 'INVITATION', entityId: invitationId, userId, workspaceId } });
      if (current.invitedUserId) await this.notifications.createNotificationInTransaction(tx, current.invitedUserId, 'Workspace invitation refreshed', 'A workspace invitation you received has been refreshed.', 'INVITATION_RESENT', workspaceId);
      return { expired: false as const, invitation: current };
    });
    if (result.expired) throw new BadRequestException('Invitation has expired');
    const invitation = result.invitation;

    return {
      message: 'Invitation refreshed successfully',
      invitation: {
        id: invitationId,
        email: invitation.email,
        expiresAt,
        token,
      },
    };
  }
}
