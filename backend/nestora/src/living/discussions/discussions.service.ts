import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateCommentDto, CreateDiscussionDto, UpdateDiscussionDto } from './dto/create-discussion.dto.js';
import { LivingRealtimePublisher } from '../realtime/living-realtime.publisher.js';

@Injectable()
export class DiscussionsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly realtime?: LivingRealtimePublisher,
  ) {}

  async createDiscussion(
    householdId: string,
    authorId: string,
    dto: CreateDiscussionDto,
  ) {
    const household = await this.prisma.household.findUnique({
      where: { workspaceId: householdId },
    });

    if (!household) {
      throw new NotFoundException(`Household ${householdId} not found`);
    }

    if (dto.clientRequestId) {
      const prior = await this.prisma.discussion.findFirst({
        where: { id: dto.clientRequestId, householdId, authorId },
        include: {
          author: { select: { id: true, fullName: true, avatar: true } },
          _count: { select: { comments: true } },
        },
      });
      if (prior) return prior;
    }

    let discussion: any;
    try {
      discussion = await this.prisma.discussion.create({
      data: {
        ...(dto.clientRequestId ? { id: dto.clientRequestId } : {}),
        title: dto.title.trim(),
        content: dto.content.trim(),
        category: (dto.category || 'GENERAL').trim().toUpperCase(),
        isPinned: dto.isPinned ?? false,
        householdId,
        authorId,
      },
      include: {
        author: { select: { id: true, fullName: true, avatar: true } },
        _count: { select: { comments: true } },
      },
      });
    } catch (error) {
      if (dto.clientRequestId && (error as { code?: string })?.code === 'P2002') {
        const prior = await this.prisma.discussion.findFirst({
          where: { id: dto.clientRequestId, householdId, authorId },
          include: {
            author: { select: { id: true, fullName: true, avatar: true } },
            _count: { select: { comments: true } },
          },
        });
        if (prior) return prior;
      }
      throw error;
    }
    await this.realtime?.publishForum(householdId, 'forum:discussion:created', { discussion: this.safeDiscussion(discussion) });

    await this.prisma.auditLog.create({
      data: {
        action: 'DISCUSSION_CREATED',
        entityType: 'DISCUSSION',
        entityId: discussion.id,
        userId: authorId,
        workspaceId: householdId,
      },
    });

    // Notify other active members of household
    try {
      const otherMembers = await this.prisma.membership.findMany({
        where: {
          workspaceId: householdId,
          userId: { not: authorId },
          status: 'ACTIVE',
        },
        select: { userId: true },
      });

      if (otherMembers.length > 0) {
        await this.prisma.notification.createMany({
          data: otherMembers.map((m) => ({
            userId: m.userId,
            workspaceId: householdId,
            title: `New Discussion: ${discussion.title}`,
            message: discussion.content.slice(0, 150),
            type: 'DISCUSSION',
          })),
        });
      }
    } catch {
      // Non-blocking notification dispatch
    }

    return discussion;
  }

  async findAll(householdId: string, category?: string) {
    return this.prisma.discussion.findMany({
      where: {
        householdId,
        ...(category ? { category: category.trim().toUpperCase() } : {}),
      },
      include: {
        author: { select: { id: true, fullName: true, avatar: true } },
        _count: { select: { comments: true } },
      },
      orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async findOne(householdId: string, discussionId: string) {
    const discussion = await this.prisma.discussion.findFirst({
      where: { id: discussionId, householdId },
      include: {
          author: { select: { id: true, fullName: true, avatar: true } },
        comments: {
          include: {
            author: { select: { id: true, fullName: true, avatar: true } },
            replies: {
              include: {
                author: { select: { id: true, fullName: true, avatar: true } },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
          where: { parentId: null },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!discussion) {
      throw new NotFoundException(`Discussion ${discussionId} not found`);
    }

    return discussion;
  }

  async update(
    householdId: string,
    discussionId: string,
    userId: string,
    dto: UpdateDiscussionDto,
    isManagerOrAdmin: boolean,
  ) {
    const discussion = await this.prisma.discussion.findFirst({
      where: { id: discussionId, householdId },
    });

    if (!discussion) {
      throw new NotFoundException(`Discussion ${discussionId} not found`);
    }

    if (discussion.authorId !== userId && !isManagerOrAdmin) {
      throw new ForbiddenException('Only the author or a manager can edit this discussion');
    }

    const updated = await this.prisma.discussion.update({
      where: { id: discussionId },
      data: {
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.content ? { content: dto.content.trim() } : {}),
        ...(dto.category ? { category: dto.category.trim().toUpperCase() } : {}),
        ...(dto.isPinned !== undefined ? { isPinned: dto.isPinned } : {}),
      },
      include: {
        author: { select: { id: true, fullName: true, avatar: true } },
        _count: { select: { comments: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'DISCUSSION_UPDATED',
        entityType: 'DISCUSSION',
        entityId: discussionId,
        userId,
        workspaceId: householdId,
      },
    });

    await this.realtime?.publishForum(householdId, 'forum:discussion:updated', { discussion: this.safeDiscussion(updated) });

    return updated;
  }

  async delete(
    householdId: string,
    discussionId: string,
    userId: string,
    isManagerOrAdmin: boolean,
  ) {
    const discussion = await this.prisma.discussion.findFirst({
      where: { id: discussionId, householdId },
    });

    if (!discussion) {
      throw new NotFoundException(`Discussion ${discussionId} not found`);
    }

    if (discussion.authorId !== userId && !isManagerOrAdmin) {
      throw new ForbiddenException('Only the author or a manager can delete this discussion');
    }

    await this.prisma.discussion.delete({
      where: { id: discussionId },
    });

    await this.realtime?.publishForum(householdId, 'forum:discussion:deleted', { discussionId });

    await this.prisma.auditLog.create({
      data: {
        action: 'DISCUSSION_DELETED',
        entityType: 'DISCUSSION',
        entityId: discussionId,
        userId,
        workspaceId: householdId,
      },
    });

    return { message: 'Discussion successfully deleted' };
  }

  async addComment(
    householdId: string,
    discussionId: string,
    authorId: string,
    dto: CreateCommentDto,
  ) {
    const discussion = await this.prisma.discussion.findFirst({
      where: { id: discussionId, householdId },
    });

    if (!discussion) {
      throw new NotFoundException(`Discussion ${discussionId} not found`);
    }

    if (dto.parentId) {
      const parent = await this.prisma.discussionComment.findFirst({
        where: { id: dto.parentId, discussionId },
      });
      if (!parent) {
        throw new NotFoundException(`Parent comment ${dto.parentId} not found`);
      }
    }

    if (dto.clientRequestId) {
      const prior = await this.prisma.discussionComment.findFirst({
        where: { id: dto.clientRequestId, discussionId, authorId },
        include: { author: { select: { id: true, fullName: true, avatar: true } } },
      });
      if (prior) return prior;
    }

    let comment: any;
    try {
      comment = await this.prisma.discussionComment.create({
      data: {
        ...(dto.clientRequestId ? { id: dto.clientRequestId } : {}),
        content: dto.content.trim(),
        discussionId,
        authorId,
        parentId: dto.parentId || null,
      },
      include: {
        author: { select: { id: true, fullName: true, avatar: true } },
      },
      });
    } catch (error) {
      if (dto.clientRequestId && (error as { code?: string })?.code === 'P2002') {
        const prior = await this.prisma.discussionComment.findFirst({
          where: { id: dto.clientRequestId, discussionId, authorId },
          include: { author: { select: { id: true, fullName: true, avatar: true } } },
        });
        if (prior) return prior;
      }
      throw error;
    }
    await this.realtime?.publishForum(householdId, 'forum:reply:created', { discussionId, comment });

    // Notify discussion author if someone else commented
    if (discussion.authorId !== authorId) {
      try {
        await this.prisma.notification.create({
          data: {
            userId: discussion.authorId,
            workspaceId: householdId,
            title: `New reply on "${discussion.title}"`,
            message: comment.content.slice(0, 150),
            type: 'DISCUSSION_REPLY',
          },
        });
      } catch {
        // Non-blocking notification
      }
    }

    return comment;
  }

  async deleteComment(
    householdId: string,
    commentId: string,
    userId: string,
    isManagerOrAdmin: boolean,
  ) {
    const comment = await this.prisma.discussionComment.findFirst({
      where: {
        id: commentId,
        discussion: { householdId },
      },
    });

    if (!comment) {
      throw new NotFoundException(`Comment ${commentId} not found`);
    }

    if (comment.authorId !== userId && !isManagerOrAdmin) {
      throw new ForbiddenException('Only the author or a manager can delete this comment');
    }

    await this.prisma.discussionComment.delete({
      where: { id: commentId },
    });

    await this.realtime?.publishForum(householdId, 'forum:reply:deleted', { discussionId: comment.discussionId, commentId });

    return { message: 'Comment successfully deleted' };
  }

  private safeDiscussion(discussion: any) {
    return {
      ...discussion,
      author: discussion.author ? {
        id: discussion.author.id,
        fullName: discussion.author.fullName,
        avatar: discussion.author.avatar,
      } : undefined,
    };
  }
}
