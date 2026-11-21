import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateOnboardingItemDto, UpdateOnboardingItemDto } from './dto/onboarding.dto.js';

@Injectable()
export class OnboardingService {
  constructor(private readonly prisma: PrismaService) {}

  async create(householdId: string, dto: CreateOnboardingItemDto) {
    const item = await this.prisma.onboardingItem.create({
      data: {
        householdId,
        roommateName: dto.roommateName.trim(),
        email: dto.email.trim().toLowerCase(),
        roomOrUnit: dto.roomOrUnit.trim(),
        moveInDate: dto.moveInDate ? new Date(dto.moveInDate) : null,
        assignedKeys: dto.assignedKeys?.trim() || null,
        notes: dto.notes?.trim() || null,
        assignedToId: dto.assignedToId || null,
      },
      include: {
        assignedTo: { select: { id: true, fullName: true, avatar: true } },
        completedBy: { select: { id: true, fullName: true, avatar: true } },
      },
    });

    return item;
  }

  async findAll(householdId: string) {
    return this.prisma.onboardingItem.findMany({
      where: { householdId },
      orderBy: { createdAt: 'desc' },
      include: {
        assignedTo: { select: { id: true, fullName: true, avatar: true } },
        completedBy: { select: { id: true, fullName: true, avatar: true } },
      },
    });
  }

  async findOne(householdId: string, id: string) {
    const item = await this.prisma.onboardingItem.findFirst({
      where: { id, householdId },
      include: {
        assignedTo: { select: { id: true, fullName: true, avatar: true } },
        completedBy: { select: { id: true, fullName: true, avatar: true } },
      },
    });

    if (!item) {
      throw new NotFoundException(`Onboarding item ${id} not found in this household`);
    }

    return item;
  }

  async update(householdId: string, id: string, dto: UpdateOnboardingItemDto, currentUserId?: string) {
    const existing = await this.findOne(householdId, id);

    let completedAt = existing.completedAt;
    let completedById = existing.completedById;

    if (dto.checklistStatus === 'COMPLETED' && existing.checklistStatus !== 'COMPLETED') {
      completedAt = new Date();
      completedById = currentUserId || null;
    } else if (dto.checklistStatus === 'IN_PROGRESS') {
      completedAt = null;
      completedById = null;
    }

    return this.prisma.onboardingItem.update({
      where: { id },
      data: {
        ...(dto.roommateName !== undefined && { roommateName: dto.roommateName.trim() }),
        ...(dto.email !== undefined && { email: dto.email.trim().toLowerCase() }),
        ...(dto.roomOrUnit !== undefined && { roomOrUnit: dto.roomOrUnit.trim() }),
        ...(dto.moveInDate !== undefined && {
          moveInDate: dto.moveInDate ? new Date(dto.moveInDate) : null,
        }),
        ...(dto.assignedKeys !== undefined && { assignedKeys: dto.assignedKeys.trim() }),
        ...(dto.notes !== undefined && { notes: dto.notes.trim() }),
        ...(dto.checklistStatus !== undefined && { checklistStatus: dto.checklistStatus }),
        ...(dto.assignedToId !== undefined && { assignedToId: dto.assignedToId }),
        completedAt,
        completedById,
      },
      include: {
        assignedTo: { select: { id: true, fullName: true, avatar: true } },
        completedBy: { select: { id: true, fullName: true, avatar: true } },
      },
    });
  }

  async toggleStatus(householdId: string, id: string, currentUserId?: string) {
    const existing = await this.findOne(householdId, id);
    const newStatus = existing.checklistStatus === 'COMPLETED' ? 'IN_PROGRESS' : 'COMPLETED';

    return this.update(
      householdId,
      id,
      { checklistStatus: newStatus },
      currentUserId,
    );
  }

  async delete(householdId: string, id: string) {
    await this.findOne(householdId, id);
    await this.prisma.onboardingItem.delete({ where: { id } });
    return { success: true, message: `Onboarding item ${id} removed` };
  }
}
