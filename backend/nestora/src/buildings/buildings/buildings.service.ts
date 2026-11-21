import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { UpdateBuildingDto } from './dto/update-building.dto.js';

@Injectable()
export class BuildingsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Get building operational overview, apartment stats, and component counts
   */
  async getBuilding(buildingId: string) {
    const building = await this.prisma.building.findUnique({
      where: { workspaceId: buildingId },
      include: {
        workspace: {
          select: {
            id: true,
            name: true,
            description: true,
            status: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            apartments: true,
            expenses: true,
            maintenanceRequests: true,
            announcements: true,
            documents: true,
            meetings: true,
          },
        },
      },
    });

    if (!building) {
      throw new NotFoundException(`Building ${buildingId} not found`);
    }

    const memberCount = await this.prisma.membership.count({
      where: {
        workspaceId: buildingId,
        status: 'ACTIVE',
      },
    });

    return {
      id: building.workspaceId,
      name: building.workspace.name,
      description: building.workspace.description,
      status: building.workspace.status,
      address: building.address,
      city: building.city,
      numberOfFloors: building.numberOfFloors,
      createdAt: building.createdAt,
      memberCount,
      counts: building._count,
    };
  }

  /**
   * Update building details
   */
  async updateBuilding(
    buildingId: string,
    userId: string,
    dto: UpdateBuildingDto,
  ) {
    const building = await this.prisma.building.findUnique({
      where: { workspaceId: buildingId },
    });

    if (!building) {
      throw new NotFoundException(`Building ${buildingId} not found`);
    }

    const updated = await this.prisma.building.update({
      where: { workspaceId: buildingId },
      data: {
        ...(dto.address ? { address: dto.address.trim() } : {}),
        ...(dto.city ? { city: dto.city.trim() } : {}),
        ...(dto.numberOfFloors ? { numberOfFloors: dto.numberOfFloors } : {}),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'BUILDING_UPDATED',
        entityType: 'BUILDING',
        entityId: buildingId,
        userId,
        workspaceId: buildingId,
      },
    });

    return updated;
  }
}

