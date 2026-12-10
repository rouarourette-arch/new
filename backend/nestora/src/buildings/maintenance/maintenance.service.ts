import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  CreateInterventionDto,
  CreateMaintenanceRequestDto,
  CreateProviderReviewDto,
  ReviewMaintenanceRequestDto,
  UpdateInterventionDto,
} from './dto/maintenance.dto.js';
import { MaintenanceStatus, Prisma } from '../../../../generated/prisma/client.js';

@Injectable()
export class MaintenanceService {
  constructor(private readonly prisma: PrismaService) {}

  private async providerReviewsAvailable(): Promise<boolean> {
    const result = await this.prisma.$queryRaw<Array<{ available: boolean }>>`
      SELECT to_regclass('public.provider_reviews') IS NOT NULL AS available
    `;
    return result[0]?.available === true;
  }

  // -------------------------------------------------------------
  // Maintenance Requests
  // -------------------------------------------------------------

  async createRequest(
    buildingId: string,
    userId: string,
    workspaceRole: string,
    dto: CreateMaintenanceRequestDto,
  ) {
    const role = workspaceRole.toUpperCase();
    if (!['OWNER', 'MANAGER', 'RESIDENT'].includes(role)) {
      throw new ForbiddenException('This workspace role cannot submit maintenance requests');
    }
    if (dto.apartmentId) {
      const apt = await this.prisma.apartment.findFirst({
        where: { id: dto.apartmentId, buildingId },
      });
      if (!apt) {
        throw new NotFoundException(`Apartment ${dto.apartmentId} not found in this building`);
      }
      if (role === 'RESIDENT') {
        const residency = await this.prisma.residency.findFirst({
          where: { apartmentId: apt.id, userId, endDate: null },
          select: { id: true },
        });
        if (!residency) throw new ForbiddenException('Residents can report issues only for their active apartment');
      }
    } else if (!dto.locationLabel?.trim()) {
      throw new BadRequestException('Select a shared building area when the issue is not inside an apartment');
    }

    const request = await this.prisma.maintenanceRequest.create({
      data: {
        title: dto.title.trim(),
        description: dto.description.trim(),
        category: dto.category.trim().toUpperCase(),
        locationLabel: dto.apartmentId ? null : dto.locationLabel!.trim(),
        priority: dto.priority.trim().toUpperCase(),
        status: MaintenanceStatus.PENDING,
        buildingId,
        userId,
        apartmentId: dto.apartmentId || null,
      },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        apartment: { select: { id: true, number: true, floor: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'MAINTENANCE_REQUEST_CREATED',
        entityType: 'MAINTENANCE_REQUEST',
        entityId: request.id,
        userId,
        workspaceId: buildingId,
      },
    });

    return request;
  }

  async findAllRequests(
    buildingId: string,
    userId: string,
    workspaceRole: string,
    filters?: { status?: MaintenanceStatus; category?: string; priority?: string },
  ) {
    const role = workspaceRole.toUpperCase();
    if (!['OWNER', 'MANAGER', 'RESIDENT'].includes(role)) {
      throw new ForbiddenException('Maintenance requests are unavailable to this workspace role');
    }
    const where: any = { buildingId };

    if (role === 'RESIDENT') {
      where.OR = [
        { apartmentId: null },
        { userId },
        { apartment: { residencies: { some: { userId, endDate: null } } } },
      ];
    }

    if (filters?.status) where.status = filters.status;
    if (filters?.category) where.category = filters.category.toUpperCase();
    if (filters?.priority) where.priority = filters.priority.toUpperCase();

    const providerReviewsAvailable = await this.providerReviewsAvailable();

    const requests = await this.prisma.maintenanceRequest.findMany({
      where,
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        apartment: { select: { id: true, number: true, floor: true } },
        interventions: {
          include: {
            serviceProvider: true,
            ...(providerReviewsAvailable ? { providerReview: true } : {}),
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    const ids = requests.map((request) => request.id);
    const interventionIds = requests.flatMap((request) => (request.interventions ?? []).map((intervention) => intervention.id));
    const historyIds = [...ids, ...interventionIds];
    const history = historyIds.length ? await this.prisma.auditLog.findMany({
      where: { entityType: { in: ['MAINTENANCE_REQUEST', 'INTERVENTION'] }, entityId: { in: historyIds }, workspaceId: buildingId },
      select: { id: true, entityId: true, action: true, createdAt: true, user: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'asc' },
    }) : [];
    return requests.map((request) => ({
      ...request,
      providerReviewsAvailable,
      history: [
        ...history.filter((entry) => entry.entityId === request.id),
        ...history.filter((entry) => (request.interventions ?? []).some((intervention) => intervention.id === entry.entityId)),
      ].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
    }));
  }

  async findOneRequest(buildingId: string, requestId: string, userId: string, workspaceRole: string) {
    const role = workspaceRole.toUpperCase();
    if (!['OWNER', 'MANAGER', 'RESIDENT'].includes(role)) {
      throw new ForbiddenException('Maintenance requests are unavailable to this workspace role');
    }
    const providerReviewsAvailable = await this.providerReviewsAvailable();
    const request = await this.prisma.maintenanceRequest.findFirst({
      where: {
        id: requestId,
        buildingId,
        ...(role === 'RESIDENT' ? { OR: [
          { apartmentId: null },
          { userId },
          { apartment: { residencies: { some: { userId, endDate: null } } } },
        ] } : {}),
      },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true } },
        apartment: { select: { id: true, number: true, floor: true, area: true } },
        interventions: {
          include: {
            serviceProvider: true,
            ...(providerReviewsAvailable ? { providerReview: true } : {}),
          },
        },
      },
    });

    if (!request) {
      throw new NotFoundException(`Maintenance request ${requestId} not found`);
    }

    const historyEntityIds = [requestId, ...(request.interventions ?? []).map((intervention) => intervention.id)];
    const history = await this.prisma.auditLog.findMany({
      where: { entityType: { in: ['MAINTENANCE_REQUEST', 'INTERVENTION'] }, entityId: { in: historyEntityIds }, workspaceId: buildingId },
      select: { id: true, entityId: true, action: true, createdAt: true, user: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return { ...request, providerReviewsAvailable, history };
  }

  async reviewRequest(
    buildingId: string,
    requestId: string,
    userId: string,
    dto: ReviewMaintenanceRequestDto,
  ) {
    const request = await this.prisma.maintenanceRequest.findFirst({
      where: { id: requestId, buildingId },
    });

    if (!request) {
      throw new NotFoundException(`Maintenance request ${requestId} not found`);
    }

    const nextStatus = dto.status as MaintenanceStatus;
    const allowedTransitions: Record<string, MaintenanceStatus[]> = {
      PENDING: [MaintenanceStatus.UNDER_REVIEW, MaintenanceStatus.ACCEPTED, MaintenanceStatus.REJECTED],
      UNDER_REVIEW: [MaintenanceStatus.ACCEPTED, MaintenanceStatus.REJECTED],
      ACCEPTED: [MaintenanceStatus.IN_PROGRESS, MaintenanceStatus.CLOSED],
      IN_PROGRESS: [MaintenanceStatus.CLOSED],
    };
    if (nextStatus === MaintenanceStatus.COMPLETED) {
      const completedWork = await this.prisma.intervention.findFirst({
        where: { maintenanceRequestId: requestId, status: 'COMPLETED', progress: 100 },
        select: { id: true },
      });
      if (!completedWork) throw new BadRequestException('A provider must mark assigned work completed before management confirms the request');
    } else if (!(allowedTransitions[request.status] ?? []).includes(nextStatus)) {
      throw new BadRequestException(`Cannot change maintenance request from ${request.status} to ${nextStatus}`);
    }

    const updated = await this.prisma.maintenanceRequest.update({
      where: { id: requestId },
      data: {
        status: nextStatus,
      },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        apartment: { select: { id: true, number: true, floor: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: `MAINTENANCE_STATUS_${request.status}_TO_${nextStatus}`,
        entityType: 'MAINTENANCE_REQUEST',
        entityId: requestId,
        userId,
        workspaceId: buildingId,
      },
    });

    return updated;
  }

  // -------------------------------------------------------------
  // Service Providers
  // -------------------------------------------------------------

  async findAllServiceProviders(buildingId: string, workspaceRole: string) {
    if (!['OWNER', 'MANAGER'].includes(workspaceRole.toUpperCase())) {
      throw new ForbiddenException('Only building owners and managers can view the provider directory');
    }
    const assignments = await this.prisma.providerAssignment.findMany({
      where: {
        workspaceId: buildingId,
        status: 'APPROVED',
        workspace: { status: 'ACTIVE' },
        providerProfile: { isActive: true, user: { isActive: true } },
      },
      select: { id: true, providerProfile: { select: { userId: true } } },
    });
    const approvedAssignmentByUserId = new Map(assignments.map((assignment) => [assignment.providerProfile.userId, assignment.id]));
    const approvedProviderUserIds = [...approvedAssignmentByUserId.keys()];
    if (approvedProviderUserIds.length === 0) return [];

    const providerReviewsAvailable = await this.providerReviewsAvailable();

    const providers = await this.prisma.serviceProvider.findMany({
      where: { userId: { in: approvedProviderUserIds } },
      include: {
        user: { select: { isActive: true, providerProfile: { select: { serviceCategories: true, isActive: true } } } },
        interventions: {
          where: { maintenanceRequest: { buildingId, status: MaintenanceStatus.COMPLETED } },
          select: { id: true, completedAt: true, maintenanceRequest: { select: { id: true, title: true } } },
          orderBy: { completedAt: 'desc' },
        },
        ...(providerReviewsAvailable ? { reviews: {
          where: { buildingId },
          include: { author: { select: { id: true, fullName: true } }, intervention: { select: { id: true, maintenanceRequest: { select: { title: true } } } } },
          orderBy: { createdAt: 'desc' },
        } } : {}),
      },
      orderBy: { companyName: 'asc' },
    });
    return providers.map((provider) => {
      const reviews = provider.reviews ?? [];
      const completedInterventions = provider.interventions ?? [];
      const reviewCount = reviews.length;
      const averageRating = reviewCount ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviewCount : null;
      return {
        ...provider,
        providerReviewsAvailable,
        isApprovedForBuilding: true,
        buildingAssignmentId: approvedAssignmentByUserId.get(provider.userId!),
        serviceCategories: provider.user?.providerProfile?.serviceCategories ?? [],
        accountActive: provider.user?.isActive === true,
        profileActive: provider.user?.providerProfile?.isActive === true,
        completedInterventions,
        completedInterventionsCount: completedInterventions.length,
        averageRating,
        reviewCount,
      };
    });
  }

  async rateCompletedIntervention(buildingId: string, interventionId: string, authorId: string, workspaceRole: string, dto: CreateProviderReviewDto) {
    if (!['OWNER', 'MANAGER'].includes(workspaceRole.toUpperCase())) throw new ForbiddenException('Only building owners and managers can rate providers');
    const intervention = await this.prisma.intervention.findFirst({
      where: { id: interventionId, status: 'COMPLETED', progress: 100, maintenanceRequest: { buildingId, status: MaintenanceStatus.COMPLETED } },
      select: { id: true, serviceProviderId: true, serviceProvider: { select: { userId: true } } },
    });
    if (!intervention) throw new BadRequestException('Only provider work confirmed as completed by building management can be rated');
    if (intervention.serviceProvider.userId === authorId) throw new ForbiddenException('Providers cannot rate themselves');
    try {
      return await this.prisma.$transaction(async (tx) => {
        const existing = await tx.providerReview.findUnique({ where: { interventionId } });
        if (existing) throw new ConflictException('This completed intervention has already been rated');
        const review = await tx.providerReview.create({
          data: { interventionId, serviceProviderId: intervention.serviceProviderId, buildingId, authorId, rating: dto.rating, review: dto.review?.trim() || null },
          include: { author: { select: { id: true, fullName: true } }, intervention: { select: { id: true, maintenanceRequest: { select: { title: true } } } } },
        });
        await tx.auditLog.create({ data: { action: 'PROVIDER_REVIEW_CREATED', entityType: 'PROVIDER_REVIEW', entityId: review.id, userId: authorId, workspaceId: buildingId } });
        return review;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('This completed intervention has already been rated');
      throw error;
    }
  }

  // -------------------------------------------------------------
  // Interventions
  // -------------------------------------------------------------

  async createIntervention(
    buildingId: string,
    userId: string,
    dto: CreateInterventionDto,
  ) {
    const request = await this.prisma.maintenanceRequest.findFirst({
      where: { id: dto.maintenanceRequestId, buildingId },
    });

    if (!request) {
      throw new NotFoundException(`Maintenance request ${dto.maintenanceRequestId} not found`);
    }
    if (request.status !== MaintenanceStatus.ACCEPTED) {
      throw new BadRequestException('A maintenance request must be accepted before a provider can be assigned');
    }
    const existingWorkOrder = await this.prisma.intervention.findFirst({
      where: { maintenanceRequestId: dto.maintenanceRequestId, status: { notIn: ['COMPLETED', 'CANCELLED'] } },
      select: { id: true },
    });
    if (existingWorkOrder) throw new BadRequestException('This maintenance request already has an active provider assignment');

    const provider = await this.prisma.serviceProvider.findUnique({
      where: { id: dto.serviceProviderId },
    });

    if (!provider) {
      throw new NotFoundException(`Service provider ${dto.serviceProviderId} not found`);
    }
    if (!provider.userId) throw new BadRequestException('Only a linked provider with an approved assignment can receive building interventions');
    const approvedAssignment = await this.prisma.providerAssignment.findFirst({
      where: { workspaceId: buildingId, status: 'APPROVED', workspace: { status: 'ACTIVE' }, providerProfile: { userId: provider.userId, isActive: true, user: { isActive: true } } },
      select: { id: true },
    });
    if (!approvedAssignment) throw new ForbiddenException('The selected provider does not have an active approved assignment to this building');

    const intervention = await this.prisma.$transaction(async (tx) => {
      const item = await tx.intervention.create({
        data: {
          maintenanceRequestId: dto.maintenanceRequestId,
          serviceProviderId: dto.serviceProviderId,
          instructions: dto.instructions.trim(),
          plannedDate: dto.plannedDate ? new Date(dto.plannedDate) : null,
          status: 'SCHEDULED',
          progress: 0,
        },
        include: {
          serviceProvider: true,
          maintenanceRequest: {
            select: { id: true, title: true, status: true, priority: true },
          },
        },
      });

      // Advance maintenance request status to ACCEPTED if it was still PENDING
      if (
        request.status === MaintenanceStatus.PENDING ||
        request.status === MaintenanceStatus.UNDER_REVIEW
      ) {
        await tx.maintenanceRequest.update({
          where: { id: request.id },
          data: { status: MaintenanceStatus.ACCEPTED },
        });
      }

      await tx.auditLog.create({
        data: {
          action: 'INTERVENTION_CREATED',
          entityType: 'INTERVENTION',
          entityId: item.id,
          userId,
          workspaceId: buildingId,
        },
      });

      return item;
    });

    return intervention;
  }

  async updateIntervention(
    buildingId: string,
    interventionId: string,
    userId: string,
    workspaceRole: string,
    dto: UpdateInterventionDto,
  ) {
    const intervention = await this.prisma.intervention.findFirst({
      where: {
        id: interventionId,
        maintenanceRequest: { buildingId },
      },
      include: {
        serviceProvider: true,
        maintenanceRequest: true,
      },
    });

    if (!intervention) {
      throw new NotFoundException(`Intervention ${interventionId} not found`);
    }

    const role = workspaceRole.toUpperCase();
    if (role === 'PROVIDER') {
      if (intervention.serviceProvider.userId !== userId) throw new ForbiddenException('Providers can only update interventions assigned to their linked account');
      const assignment = await this.prisma.providerAssignment.findFirst({
        where: { workspaceId: buildingId, status: 'APPROVED', workspace: { status: 'ACTIVE' }, providerProfile: { userId, isActive: true, user: { isActive: true } } },
        select: { id: true },
      });
      if (!assignment) throw new ForbiddenException('An active approved provider assignment is required');
      if (dto.status === 'CANCELLED') throw new ForbiddenException('Providers cannot cancel assigned interventions');
      if (intervention.status === 'COMPLETED' || intervention.status === 'CANCELLED') throw new BadRequestException('This intervention is already closed');
      if (dto.status === 'SCHEDULED') throw new BadRequestException('Provider progress cannot return an intervention to scheduled');
    } else if (!['OWNER', 'MANAGER'].includes(role)) {
      throw new ForbiddenException('Only the assigned provider or building management can update an intervention');
    }

    if (role !== 'PROVIDER' && (dto.status === 'COMPLETED' || dto.progress === 100)) {
      throw new ForbiddenException('Providers must report work completion before management confirms the request');
    }
    let isCompleted =
      dto.status === 'COMPLETED' ||
      (dto.progress !== undefined && dto.progress === 100);
    if (role === 'PROVIDER' && isCompleted && intervention.status !== 'IN_PROGRESS') {
      throw new BadRequestException('Start the intervention before marking the work completed');
    }
    const nextInterventionStatus = isCompleted
      ? 'COMPLETED'
      : dto.status ?? (role === 'PROVIDER' && (dto.progress ?? 0) > 0 ? 'IN_PROGRESS' : undefined);

    const updated = await this.prisma.$transaction(async (tx) => {
      const updatedItem = await tx.intervention.update({
        where: { id: interventionId },
        data: {
          ...(nextInterventionStatus ? { status: nextInterventionStatus } : {}),
          ...(dto.progress !== undefined
            ? { progress: isCompleted ? 100 : dto.progress }
            : {}),
          ...(dto.instructions ? { instructions: dto.instructions.trim() } : {}),
          ...(isCompleted ? { completedAt: new Date() } : {}),
        },
        include: {
          serviceProvider: true,
          maintenanceRequest: true,
        },
      });

      // Provider completion is a proposal; management confirms the request separately.
      if (isCompleted) {
        await tx.maintenanceRequest.update({
          where: { id: intervention.maintenanceRequestId },
          data: { status: MaintenanceStatus.IN_PROGRESS },
        });
      } else if (dto.status === 'IN_PROGRESS' || (dto.progress && dto.progress > 0)) {
        await tx.maintenanceRequest.update({
          where: { id: intervention.maintenanceRequestId },
          data: { status: MaintenanceStatus.IN_PROGRESS },
        });
      }

      await tx.auditLog.create({
        data: {
          action: `INTERVENTION_STATUS_${intervention.status}_TO_${updatedItem.status}`,
          entityType: 'INTERVENTION',
          entityId: interventionId,
          userId,
          workspaceId: buildingId,
        },
      });

      return updatedItem;
    });

    return updated;
  }

  async findAllInterventions(
    buildingId: string,
    userId: string,
    workspaceRole: string,
  ) {
    const role = workspaceRole.toUpperCase();
    if (!['OWNER', 'MANAGER', 'RESIDENT', 'PROVIDER'].includes(role)) {
      throw new ForbiddenException('Interventions are unavailable to this workspace role');
    }
    const where: any = {
      maintenanceRequest: { buildingId },
    };

    if (role === 'RESIDENT') {
      where.maintenanceRequest.OR = [
        { apartmentId: null },
        { userId },
        { apartment: { residencies: { some: { userId, endDate: null } } } },
      ];
    } else if (role === 'PROVIDER') {
      const assignment = await this.prisma.providerAssignment.findFirst({
        where: {
          workspaceId: buildingId,
          status: 'APPROVED',
          workspace: { status: 'ACTIVE' },
          providerProfile: {
            userId,
            isActive: true,
            user: { isActive: true },
          },
        },
        select: { id: true },
      });
      if (!assignment) {
        throw new ForbiddenException('An active approved provider assignment is required');
      }
      where.serviceProvider = { userId };
    }

    const interventions = await this.prisma.intervention.findMany({
      where,
      include: {
        serviceProvider: true,
        maintenanceRequest: {
          select: {
            id: true,
            title: true,
            priority: true,
            status: true,
            createdAt: true,
            locationLabel: true,
            apartment: { select: { id: true, number: true, floor: true } },
          },
        },
      },
      orderBy: { plannedDate: 'desc' },
    });
    const ids = interventions.map((intervention) => intervention.id);
    const history = ids.length ? await this.prisma.auditLog.findMany({
      where: { entityType: 'INTERVENTION', entityId: { in: ids }, workspaceId: buildingId },
      select: { id: true, entityId: true, action: true, createdAt: true, user: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'asc' },
    }) : [];
    return interventions.map((intervention) => ({
      ...intervention,
      history: history.filter((entry) => entry.entityId === intervention.id),
    }));
  }
}

