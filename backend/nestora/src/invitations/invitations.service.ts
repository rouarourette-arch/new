import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateInvitationDto } from './dto/create-invitation.dto.js';
import { InvitationStatus } from '../../../generated/prisma/client.js';

@Injectable()
export class InvitationsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create and issue a cryptographically secure workspace invitation
   */
  async create(
    workspaceId: string,
    inviterUserId: string,
    dto: CreateInvitationDto,
  ) {
    const email = dto.email.trim().toLowerCase();

    // 1. Verify workspace exists
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      include: { building: true, household: true },
    });

    if (!workspace) {
      throw new NotFoundException(`Workspace ${workspaceId} not found`);
    }

    // 2. Check if the user is already an ACTIVE member
    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      const activeMembership = await this.prisma.membership.findUnique({
        where: {
          userId_workspaceId: {
            userId: existingUser.id,
            workspaceId,
          },
        },
      });

      if (activeMembership && activeMembership.status === 'ACTIVE') {
        throw new ConflictException(
          'This user is already an active member of this workspace',
        );
      }
    }

    // 3. Check for existing active/pending invitation
    const existingPending = await this.prisma.invitation.findFirst({
      where: {
        workspaceId,
        email,
        status: InvitationStatus.PENDING,
        expiresAt: { gt: new Date() },
      },
    });

    if (existingPending) {
      // Re-use or refresh existing valid invitation token
      return {
        id: existingPending.id,
        email: existingPending.email,
        token: existingPending.token,
        status: existingPending.status,
        expiresAt: existingPending.expiresAt,
        message: 'An active invitation for this email already exists',
      };
    }

    // 4. Generate crypto token and 7-day expiration
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invitation = await this.prisma.invitation.create({
      data: {
        workspaceId,
        email,
        token,
        status: InvitationStatus.PENDING,
        expiresAt,
        invitedUserId: existingUser?.id || null,
      },
      include: {
        workspace: {
          select: { id: true, name: true },
        },
      },
    });

    // 5. Send in-app notification if user already registered
    if (existingUser) {
      await this.prisma.notification.create({
        data: {
          userId: existingUser.id,
          workspaceId,
          title: 'Workspace Invitation',
          message: `You have been invited to join "${workspace.name}".`,
          type: 'INVITATION',
        },
      });
    }

    // 6. Record AuditLog
    await this.prisma.auditLog.create({
      data: {
        action: 'INVITATION_CREATED',
        entityType: 'INVITATION',
        entityId: invitation.id,
        userId: inviterUserId,
        workspaceId,
      },
    });

    return invitation;
  }

  /**
   * List all invitations for a workspace
   */
  async findAllForWorkspace(workspaceId: string) {
    return this.prisma.invitation.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Public preview for invitation recipient before acceptance
   */
  async getByToken(token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { token },
      include: {
        workspace: {
          select: {
            id: true,
            name: true,
            description: true,
            building: {
              select: { address: true, city: true },
            },
            household: {
              select: { address: true },
            },
          },
        },
      },
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    // Check expiration
    if (
      invitation.status === InvitationStatus.PENDING &&
      invitation.expiresAt < new Date()
    ) {
      await this.prisma.invitation.update({
        where: { id: invitation.id },
        data: { status: InvitationStatus.EXPIRED },
      });
      throw new BadRequestException('Invitation has expired');
    }

    return {
      id: invitation.id,
      email: invitation.email,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      workspace: {
        id: invitation.workspace.id,
        name: invitation.workspace.name,
        description: invitation.workspace.description,
        type: invitation.workspace.building ? 'BUILDING' : 'HOUSEHOLD',
        details: invitation.workspace.building || invitation.workspace.household,
      },
    };
  }

  /**
   * Accept an invitation (authenticated user)
   */
  async accept(token: string, userId: string, userEmail: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { token },
      include: {
        workspace: {
          include: { building: true, household: true },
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

    if (invitation.expiresAt < new Date()) {
      await this.prisma.invitation.update({
        where: { id: invitation.id },
        data: { status: InvitationStatus.EXPIRED },
      });
      throw new BadRequestException('Invitation has expired');
    }

    // Check email match (case-insensitive)
    if (userEmail.toLowerCase() !== invitation.email.toLowerCase()) {
      throw new ForbiddenException(
        'This invitation was sent to a different email address',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // Determine default role based on workspace specialization
      const defaultRoleName = invitation.workspace.building ? 'RESIDENT' : 'ROOMMATE';
      const defaultRole = await tx.role.findFirst({
        where: {
          workspaceId: null,
          name: defaultRoleName,
        },
      });

      if (!defaultRole) {
        throw new InternalServerErrorException(
          `Default role "${defaultRoleName}" not found`,
        );
      }

      // Check existing membership
      const existingMembership = await tx.membership.findUnique({
        where: {
          userId_workspaceId: {
            userId,
            workspaceId: invitation.workspaceId,
          },
        },
      });

      let membership;
      if (existingMembership) {
        membership = await tx.membership.update({
          where: { id: existingMembership.id },
          data: {
            status: 'ACTIVE',
            joinedAt: new Date(),
          },
          include: { role: true },
        });
      } else {
        membership = await tx.membership.create({
          data: {
            userId,
            workspaceId: invitation.workspaceId,
            roleId: defaultRole.id,
            status: 'ACTIVE',
            joinedAt: new Date(),
          },
          include: { role: true },
        });
      }

      // Mark invitation accepted
      await tx.invitation.update({
        where: { id: invitation.id },
        data: {
          status: InvitationStatus.ACCEPTED,
          invitedUserId: userId,
        },
      });

      // Audit log
      await tx.auditLog.create({
        data: {
          action: 'INVITATION_ACCEPTED',
          entityType: 'INVITATION',
          entityId: invitation.id,
          userId,
          workspaceId: invitation.workspaceId,
        },
      });

      return {
        message: 'Invitation accepted successfully',
        workspaceId: invitation.workspaceId,
        role: membership.role.name,
      };
    });
  }

  /**
   * Reject an invitation
   */
  async reject(token: string, userId?: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { token },
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(
        `Invitation is no longer valid (status: ${invitation.status})`,
      );
    }

    await this.prisma.invitation.update({
      where: { id: invitation.id },
      data: { status: InvitationStatus.REJECTED },
    });

    if (userId) {
      await this.prisma.auditLog.create({
        data: {
          action: 'INVITATION_REJECTED',
          entityType: 'INVITATION',
          entityId: invitation.id,
          userId,
          workspaceId: invitation.workspaceId,
        },
      });
    }

    return { message: 'Invitation rejected successfully' };
  }

  /**
   * Revoke invitation (workspace manager/owner)
   */
  async revoke(workspaceId: string, invitationId: string, userId: string) {
    const invitation = await this.prisma.invitation.findFirst({
      where: {
        id: invitationId,
        workspaceId,
      },
    });

    if (!invitation) {
      throw new NotFoundException(`Invitation ${invitationId} not found`);
    }

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(
        `Cannot revoke invitation with status "${invitation.status}"`,
      );
    }

    await this.prisma.invitation.update({
      where: { id: invitationId },
      data: { status: InvitationStatus.REVOKED },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'INVITATION_REVOKED',
        entityType: 'INVITATION',
        entityId: invitationId,
        userId,
        workspaceId,
      },
    });

    return { message: 'Invitation revoked successfully' };
  }

  /**
   * Resend / refresh an invitation token and expiry
   */
  async resend(workspaceId: string, invitationId: string, userId: string) {
    const invitation = await this.prisma.invitation.findFirst({
      where: {
        id: invitationId,
        workspaceId,
      },
    });

    if (!invitation) {
      throw new NotFoundException(`Invitation ${invitationId} not found`);
    }

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(
        `Cannot resend invitation with status "${invitation.status}"`,
      );
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const updated = await this.prisma.invitation.update({
      where: { id: invitationId },
      data: {
        token,
        expiresAt,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'INVITATION_RESENT',
        entityType: 'INVITATION',
        entityId: invitationId,
        userId,
        workspaceId,
      },
    });

    return {
      message: 'Invitation resent successfully',
      invitation: updated,
    };
  }
}

