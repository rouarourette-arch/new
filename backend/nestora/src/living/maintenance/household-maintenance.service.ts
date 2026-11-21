import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  CreateHouseholdMaintenanceDto,
  UpdateHouseholdMaintenanceDto,
} from './dto/household-maintenance.dto.js';

@Injectable()
export class HouseholdMaintenanceService {
  constructor(private readonly prisma: PrismaService) {}

  async create(householdId: string, requestedById: string, dto: CreateHouseholdMaintenanceDto) {
    return this.prisma.householdMaintenance.create({
      data: {
        householdId,
        requestedById,
        title: dto.title.trim(),
        category: dto.category.trim(),
        urgency: dto.urgency.trim(),
        room: dto.room.trim(),
        description: dto.description.trim(),
        status: 'SUBMITTED',
      },
      include: {
        requestedBy: { select: { id: true, fullName: true, avatar: true } },
      },
    });
  }

  async findAll(householdId: string) {
    return this.prisma.householdMaintenance.findMany({
      where: { householdId },
      orderBy: { createdAt: 'desc' },
      include: {
        requestedBy: { select: { id: true, fullName: true, avatar: true } },
      },
    });
  }

  async findOne(householdId: string, id: string) {
    const item = await this.prisma.householdMaintenance.findFirst({
      where: { id, householdId },
      include: {
        requestedBy: { select: { id: true, fullName: true, avatar: true } },
      },
    });

    if (!item) {
      throw new NotFoundException(`Maintenance request ${id} not found in this household`);
    }

    return item;
  }

  async update(householdId: string, id: string, dto: UpdateHouseholdMaintenanceDto) {
    const existing = await this.findOne(householdId, id);

    let resolvedAt = existing.resolvedAt;
    if (dto.status === 'RESOLVED' && existing.status !== 'RESOLVED') {
      resolvedAt = new Date();
    } else if (dto.status && dto.status !== 'RESOLVED') {
      resolvedAt = null;
    }

    return this.prisma.householdMaintenance.update({
      where: { id },
      data: {
        ...(dto.title !== undefined && { title: dto.title.trim() }),
        ...(dto.category !== undefined && { category: dto.category.trim() }),
        ...(dto.urgency !== undefined && { urgency: dto.urgency.trim() }),
        ...(dto.room !== undefined && { room: dto.room.trim() }),
        ...(dto.description !== undefined && { description: dto.description.trim() }),
        ...(dto.status !== undefined && { status: dto.status.trim() }),
        resolvedAt,
      },
      include: {
        requestedBy: { select: { id: true, fullName: true, avatar: true } },
      },
    });
  }

  async delete(householdId: string, id: string) {
    await this.findOne(householdId, id);
    await this.prisma.householdMaintenance.delete({ where: { id } });
    return { success: true, message: `Maintenance request ${id} deleted` };
  }
}
