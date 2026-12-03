import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  CreateInterventionDto,
  CreateMaintenanceRequestDto,
  CreateServiceProviderDto,
  ReviewMaintenanceRequestDto,
  UpdateInterventionDto,
} from './dto/maintenance.dto.js';
import { MaintenanceStatus } from '../../../../generated/prisma/client.js';

@Injectable()
export class MaintenanceService {
  constructor(private readonly prisma: PrismaService) {}

  // -------------------------------------------------------------
  // Maintenance Requests
  // -------------------------------------------------------------

  async createRequest(
    buildingId: string,
    userId: string,
    dto: CreateMaintenanceRequestDto,
  ) {
    if (dto.apartmentId) {
      const apt = await this.prisma.apartment.findFirst({
        where: { id: dto.apartmentId, buildingId },
      });
      if (!apt) {
        throw new NotFoundException(`Apartment ${dto.apartmentId} not found in this building`);
      }
    }

    const request = await this.prisma.maintenanceRequest.create({
      data: {
        title: dto.title.trim(),
        description: dto.description.trim(),
        category: dto.category.trim().toUpperCase(),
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
    filters?: { status?: MaintenanceStatus; category?: string; priority?: string },
  ) {
    const where: any = { buildingId };

    if (filters?.status) where.status = filters.status;
    if (filters?.category) where.category = filters.category.toUpperCase();
    if (filters?.priority) where.priority = filters.priority.toUpperCase();

    return this.prisma.maintenanceRequest.findMany({
      where,
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        apartment: { select: { id: true, number: true, floor: true } },
        interventions: {
          include: {
            serviceProvider: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOneRequest(buildingId: string, requestId: string) {
    const request = await this.prisma.maintenanceRequest.findFirst({
      where: { id: requestId, buildingId },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true } },
        apartment: { select: { id: true, number: true, floor: true, area: true } },
        interventions: {
          include: {
            serviceProvider: true,
          },
        },
      },
    });

    if (!request) {
      throw new NotFoundException(`Maintenance request ${requestId} not found`);
    }

    return request;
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

    const updated = await this.prisma.maintenanceRequest.update({
      where: { id: requestId },
      data: {
        status: dto.status as MaintenanceStatus,
      },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        apartment: { select: { id: true, number: true, floor: true } },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'MAINTENANCE_REQUEST_REVIEWED',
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

  async createServiceProvider(buildingId: string, dto: CreateServiceProviderDto) {
    if (dto.userId) {
      const linkedProfile = await this.prisma.providerProfile.findFirst({
        where: { userId: dto.userId, isActive: true, user: { isActive: true } },
        select: { user: { select: { email: true } } },
      });
      if (!linkedProfile || linkedProfile.user.email.toLowerCase() !== dto.email.trim().toLowerCase()) {
        throw new BadRequestException('A linked provider must have an active provider profile and matching account email');
      }
      const approvedAssignment = await this.prisma.providerAssignment.findFirst({
        where: { workspaceId: buildingId, status: 'APPROVED', providerProfile: { userId: dto.userId, isActive: true } },
        select: { id: true },
      });
      if (!approvedAssignment) throw new BadRequestException('A linked provider must have an approved assignment to this building');
    }
    return this.prisma.serviceProvider.create({
      data: {
        companyName: dto.companyName.trim(),
        contactName: dto.contactName.trim(),
        phone: dto.phone.trim(),
        email: dto.email.trim().toLowerCase(),
        ...(dto.userId ? { userId: dto.userId } : {}),
      },
    });
  }

  async findAllServiceProviders() {
    return this.prisma.serviceProvider.findMany({
      include: {
        _count: {
          select: { interventions: true },
        },
      },
      orderBy: { companyName: 'asc' },
    });
  }

  async updateServiceProvider(providerId: string, dto: Partial<CreateServiceProviderDto>) {
    const existing = await this.prisma.serviceProvider.findUnique({
      where: { id: providerId },
    });
    if (!existing) {
      throw new NotFoundException(`Service provider ${providerId} not found`);
    }
    return this.prisma.serviceProvider.update({
      where: { id: providerId },
      data: {
        ...(dto.companyName ? { companyName: dto.companyName.trim() } : {}),
        ...(dto.contactName ? { contactName: dto.contactName.trim() } : {}),
        ...(dto.phone ? { phone: dto.phone.trim() } : {}),
        ...(dto.email ? { email: dto.email.trim().toLowerCase() } : {}),
      },
    });
  }

  async deleteServiceProvider(providerId: string) {
    const existing = await this.prisma.serviceProvider.findUnique({
      where: { id: providerId },
    });
    if (!existing) {
      throw new NotFoundException(`Service provider ${providerId} not found`);
    }
    await this.prisma.serviceProvider.delete({
      where: { id: providerId },
    });
    return { message: 'Service provider successfully deleted' };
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

    const provider = await this.prisma.serviceProvider.findUnique({
      where: { id: dto.serviceProviderId },
    });

    if (!provider) {
      throw new NotFoundException(`Service provider ${dto.serviceProviderId} not found`);
    }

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
    userEmail: string,
    userRoles: string[],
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

    // Role-based isolation: If caller is a PROVIDER, ensure their email matches the intervention's assigned provider
    const isProviderOnly =
      userRoles.includes('PROVIDER') &&
      !userRoles.includes('OWNER') &&
      !userRoles.includes('MANAGER');

    if (isProviderOnly) {
      if (
        intervention.serviceProvider.email.toLowerCase() !==
        userEmail.toLowerCase()
      ) {
        throw new ForbiddenException(
          'Service providers are strictly restricted to interventions assigned to them',
        );
      }
    }

    let isCompleted =
      dto.status === 'COMPLETED' ||
      (dto.progress !== undefined && dto.progress === 100);

    const updated = await this.prisma.$transaction(async (tx) => {
      const updatedItem = await tx.intervention.update({
        where: { id: interventionId },
        data: {
          ...(dto.status ? { status: isCompleted ? 'COMPLETED' : dto.status } : {}),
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

      // If completed, check if maintenance request should be completed
      if (isCompleted) {
        await tx.maintenanceRequest.update({
          where: { id: intervention.maintenanceRequestId },
          data: { status: MaintenanceStatus.COMPLETED },
        });
      } else if (dto.status === 'IN_PROGRESS' || (dto.progress && dto.progress > 0)) {
        await tx.maintenanceRequest.update({
          where: { id: intervention.maintenanceRequestId },
          data: { status: MaintenanceStatus.IN_PROGRESS },
        });
      }

      await tx.auditLog.create({
        data: {
          action: 'INTERVENTION_UPDATED',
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
    const where: any = {
      maintenanceRequest: { buildingId },
    };

    if (workspaceRole === 'PROVIDER') {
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

    return this.prisma.intervention.findMany({
      where,
      include: {
        serviceProvider: true,
        maintenanceRequest: {
          select: {
            id: true,
            title: true,
            priority: true,
            status: true,
            apartment: { select: { id: true, number: true, floor: true } },
          },
        },
      },
      orderBy: { plannedDate: 'desc' },
    });
  }
}

