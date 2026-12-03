import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  JoinRequestStatus,
  MembershipStatus,
  Prisma,
  WorkspaceStatus,
} from '../../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RejectJoinRequestDto } from './dto/reject-join-request.dto.js';

const REVIEW_PERMISSION = 'members:review_join_requests';

@Injectable()
export class JoinRequestsService {
  constructor(private readonly prisma: PrismaService) {}

  async submit(requesterId: string, workspaceId: string) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const requester = await tx.user.findUnique({
            where: { id: requesterId },
            select: { onboardingJourney: true },
          });
          if (!requester || !['LIVING_MEMBER', 'BUILDINGS_MEMBER'].includes(requester.onboardingJourney ?? '')) {
            throw new ForbiddenException('Join requests require a Living Member or Buildings Member registration journey.');
          }
          const workspace = await tx.workspace.findUnique({
            where: { id: workspaceId },
            select: {
              id: true,
              name: true,
              status: true,
              isDiscoverable: true,
              allowJoinRequests: true,
              building: { select: { workspaceId: true } },
              household: { select: { workspaceId: true } },
            },
          });
          if (!workspace) throw new NotFoundException('Workspace not found');
          const workspaceType = workspace.building ? 'BUILDING' : 'LIVING';
          if ((requester.onboardingJourney === 'LIVING_MEMBER' && workspaceType !== 'LIVING') ||
              (requester.onboardingJourney === 'BUILDINGS_MEMBER' && workspaceType !== 'BUILDING')) {
            throw new ForbiddenException('You can only request access to workspaces matching your selected member journey.');
          }
          if (
            workspace.status !== WorkspaceStatus.ACTIVE ||
            !workspace.isDiscoverable ||
            !workspace.allowJoinRequests ||
            Boolean(workspace.building) === Boolean(workspace.household)
          ) {
            throw new ConflictException(
              'This workspace is not accepting join requests',
            );
          }

          const membership = await tx.membership.findUnique({
            where: { userId_workspaceId: { userId: requesterId, workspaceId } },
          });
          if (membership) {
            throw new ConflictException(
              membership.status === MembershipStatus.ACTIVE
                ? 'You already have active membership in this workspace'
                : 'An existing membership must be resolved before requesting access',
            );
          }

          const joinRequest = await tx.joinRequest.create({
            data: { requesterId, workspaceId },
          });
          await tx.auditLog.create({
            data: {
              action: 'JOIN_REQUEST_SUBMITTED',
              entityType: 'JOIN_REQUEST',
              entityId: joinRequest.id,
              userId: requesterId,
              workspaceId,
            },
          });

          const reviewers = await tx.membership.findMany({
            where: {
              workspaceId,
              status: MembershipStatus.ACTIVE,
              OR: [
                { role: { name: 'OWNER' } },
                {
                  role: {
                    permissions: { some: { code: REVIEW_PERMISSION } },
                  },
                },
              ],
            },
            select: { userId: true },
          });
          if (reviewers.length) {
            await tx.notification.createMany({
              data: reviewers.map(({ userId }) => ({
                userId,
                workspaceId,
                title: 'New join request',
                message: `A user requested to join ${workspace.name}.`,
                type: 'JOIN_REQUEST_SUBMITTED',
              })),
            });
          }

          return this.present(joinRequest, workspace.id, workspace.name, workspace.building);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (this.isUniqueConflict(error) || this.isSerializationConflict(error)) {
        throw new ConflictException(
          'A pending join request already exists for this workspace',
        );
      }
      throw error;
    }
  }

  async listMine(userId: string) {
    const requests = await this.prisma.joinRequest.findMany({
      where: { requesterId: userId },
      include: {
        workspace: {
          select: {
            id: true,
            name: true,
            building: { select: { workspaceId: true } },
            household: { select: { workspaceId: true } },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return {
      requests: requests.map(({ workspace, ...item }) =>
        this.present(item, workspace.id, workspace.name, workspace.building),
      ),
    };
  }

  async findMine(userId: string, requestId: string) {
    const item = await this.prisma.joinRequest.findFirst({
      where: { id: requestId, requesterId: userId },
      include: {
        workspace: {
          select: {
            id: true,
            name: true,
            building: { select: { workspaceId: true } },
            household: { select: { workspaceId: true } },
          },
        },
      },
    });
    if (!item) throw new NotFoundException('Join request not found');
    const { workspace, ...request } = item;
    return this.present(request, workspace.id, workspace.name, workspace.building);
  }

  async cancel(userId: string, requestId: string) {
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.joinRequest.findFirst({
        where: { id: requestId, requesterId: userId },
        include: {
          workspace: {
            select: {
              id: true,
              name: true,
              building: { select: { workspaceId: true } },
            },
          },
        },
      });
      if (!item) throw new NotFoundException('Join request not found');
      if (item.status !== JoinRequestStatus.PENDING) {
        throw new ConflictException('Only pending requests can be cancelled');
      }
      const cancelledAt = new Date();
      const changed = await tx.joinRequest.updateMany({
        where: { id: requestId, requesterId: userId, status: 'PENDING' },
        data: { status: 'CANCELLED', cancelledAt },
      });
      if (changed.count !== 1) {
        throw new ConflictException('Join request is no longer pending');
      }
      await tx.auditLog.create({
        data: {
          action: 'JOIN_REQUEST_CANCELLED',
          entityType: 'JOIN_REQUEST',
          entityId: requestId,
          userId,
          workspaceId: item.workspaceId,
        },
      });
      return {
        ...this.present(
          { ...item, status: JoinRequestStatus.CANCELLED, cancelledAt },
          item.workspace.id,
          item.workspace.name,
          item.workspace.building,
        ),
      };
    });
  }

  async listPending(workspaceId: string, reviewerId: string, isPlatformAdmin = false) {
    await this.assertReviewer(this.prisma, workspaceId, reviewerId, isPlatformAdmin);
    const items = await this.prisma.joinRequest.findMany({
      where: { workspaceId, status: JoinRequestStatus.PENDING },
      include: {
        requester: { select: { id: true, fullName: true } },
        workspace: {
          select: {
            id: true,
            name: true,
            building: { select: { workspaceId: true } },
          },
        },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return {
      requests: items.map(({ workspace, ...item }) => ({
        ...this.present(item, workspace.id, workspace.name, workspace.building),
        requester: item.requester,
      })),
    };
  }

  async approve(
    workspaceId: string,
    requestId: string,
    reviewerId: string,
    isPlatformAdmin = false,
  ) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          await this.assertReviewer(tx, workspaceId, reviewerId, isPlatformAdmin);
          const item = await tx.joinRequest.findFirst({
            where: { id: requestId, workspaceId },
            include: {
              workspace: {
                select: {
                  name: true,
                  status: true,
                  isDiscoverable: true,
                  allowJoinRequests: true,
                  building: { select: { workspaceId: true } },
                  household: { select: { workspaceId: true } },
                },
              },
            },
          });
          if (!item) throw new NotFoundException('Join request not found');
          if (item.requesterId === reviewerId) {
            throw new ForbiddenException('Requesters cannot review their own requests');
          }
          if (item.status !== JoinRequestStatus.PENDING) {
            throw new ConflictException('Join request is no longer pending');
          }
          if (
            item.workspace.status !== WorkspaceStatus.ACTIVE ||
            !item.workspace.isDiscoverable ||
            !item.workspace.allowJoinRequests ||
            Boolean(item.workspace.building) === Boolean(item.workspace.household)
          ) {
            throw new ConflictException('Workspace is no longer accepting join requests');
          }
          const existing = await tx.membership.findUnique({
            where: {
              userId_workspaceId: {
                userId: item.requesterId,
                workspaceId,
              },
            },
          });
          if (existing) {
            throw new ConflictException(
              'Requester already has a membership record; it was not reactivated',
            );
          }
          const roleName = item.workspace.building ? 'RESIDENT' : 'ROOMMATE';
          const role = await tx.role.findFirst({
            where: { name: roleName, workspaceId: null },
            select: { id: true },
          });
          if (!role) {
            throw new ConflictException(`The global ${roleName} role is not configured`);
          }
          const reviewedAt = new Date();
          const updated = await tx.joinRequest.updateMany({
            where: { id: requestId, workspaceId, status: 'PENDING' },
            data: {
              status: 'APPROVED',
              reviewerId,
              reviewedAt,
              rejectionReason: null,
            },
          });
          if (updated.count !== 1) {
            throw new ConflictException('Join request is no longer pending');
          }
          const membership = await tx.membership.create({
            data: {
              userId: item.requesterId,
              workspaceId,
              roleId: role.id,
              status: MembershipStatus.ACTIVE,
              joinedAt: reviewedAt,
            },
          });
          await tx.auditLog.create({
            data: {
              action: 'JOIN_REQUEST_APPROVED',
              entityType: 'JOIN_REQUEST',
              entityId: requestId,
              userId: reviewerId,
              workspaceId,
            },
          });
          await tx.notification.create({
            data: {
              userId: item.requesterId,
              workspaceId,
              title: 'Join request approved',
              message: `Your request to join ${item.workspace.name} was approved.`,
              type: 'JOIN_REQUEST_APPROVED',
            },
          });
          return {
            request: {
              id: item.id,
              status: JoinRequestStatus.APPROVED,
              createdAt: item.createdAt,
              reviewerId,
              reviewedAt,
              workspace: {
                id: workspaceId,
                name: item.workspace.name,
                type: item.workspace.building ? 'BUILDING' : 'LIVING',
              },
            },
            membership: { id: membership.id, status: membership.status, joinedAt: membership.joinedAt, role: roleName },
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (this.isUniqueConflict(error) || this.isSerializationConflict(error)) {
        throw new ConflictException('Join request or membership was already processed');
      }
      throw error;
    }
  }

  async reject(
    workspaceId: string,
    requestId: string,
    reviewerId: string,
    dto: RejectJoinRequestDto,
    isPlatformAdmin = false,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.assertReviewer(tx, workspaceId, reviewerId, isPlatformAdmin);
      const item = await tx.joinRequest.findFirst({
        where: { id: requestId, workspaceId },
        include: {
          workspace: {
            select: {
              id: true,
              name: true,
              building: { select: { workspaceId: true } },
            },
          },
        },
      });
      if (!item) throw new NotFoundException('Join request not found');
      if (item.requesterId === reviewerId) {
        throw new ForbiddenException('Requesters cannot review their own requests');
      }
      if (item.status !== JoinRequestStatus.PENDING) {
        throw new ConflictException('Join request is no longer pending');
      }
      const reviewedAt = new Date();
      const rejectionReason = dto.reason?.trim() || null;
      const updated = await tx.joinRequest.updateMany({
        where: { id: requestId, workspaceId, status: 'PENDING' },
        data: { status: 'REJECTED', reviewerId, reviewedAt, rejectionReason },
      });
      if (updated.count !== 1) throw new ConflictException('Join request is no longer pending');
      await tx.auditLog.create({
        data: {
          action: 'JOIN_REQUEST_REJECTED',
          entityType: 'JOIN_REQUEST',
          entityId: requestId,
          userId: reviewerId,
          workspaceId,
        },
      });
      await tx.notification.create({
        data: {
          userId: item.requesterId,
          workspaceId,
          title: 'Join request update',
          message: `Your request to join ${item.workspace.name} was not approved.${rejectionReason ? ` Reason: ${rejectionReason}` : ''}`,
          type: 'JOIN_REQUEST_REJECTED',
        },
      });
      return {
        request: {
          id: requestId,
          status: JoinRequestStatus.REJECTED,
          createdAt: item.createdAt,
          reviewerId,
          reviewedAt,
          rejectionReason,
          workspace: {
            id: item.workspace.id,
            name: item.workspace.name,
            type: item.workspace.building ? 'BUILDING' : 'LIVING',
          },
        },
      };
    });
  }

  private async assertReviewer(
    client: PrismaService | Prisma.TransactionClient,
    workspaceId: string,
    userId: string,
    isPlatformAdmin: boolean,
  ) {
    const workspace = await client.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    if (isPlatformAdmin) return;
    const membership = await client.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
      include: { role: { include: { permissions: true } } },
    });
    if (!membership || membership.status !== MembershipStatus.ACTIVE) {
      throw new ForbiddenException('Active workspace membership is required');
    }
    if (
      membership.role.name !== 'OWNER' &&
      !membership.role.permissions.some((permission) => permission.code === REVIEW_PERMISSION)
    ) {
      throw new ForbiddenException('You are not authorized to review join requests');
    }
  }

  private present(
    item: {
      id: string;
      status: JoinRequestStatus;
      createdAt: Date;
      reviewerId: string | null;
      reviewedAt: Date | null;
      rejectionReason: string | null;
      cancelledAt: Date | null;
    },
    workspaceId: string,
    workspaceName: string,
    building: { workspaceId: string } | null,
  ) {
    return {
      id: item.id,
      status: item.status,
      createdAt: item.createdAt,
      reviewerId: item.reviewerId,
      reviewedAt: item.reviewedAt,
      rejectionReason: item.rejectionReason,
      cancelledAt: item.cancelledAt,
      workspace: {
        id: workspaceId,
        name: workspaceName,
        type: building ? 'BUILDING' : 'LIVING',
      },
    };
  }

  private isUniqueConflict(error: unknown) {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }

  private isSerializationConflict(error: unknown) {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2034'
    );
  }
}
