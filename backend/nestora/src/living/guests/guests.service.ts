import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateGuestEntryDto, UpdateGuestEntryDto } from './dto/guests.dto.js';

@Injectable()
export class GuestsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(householdId: string, hostId: string, dto: CreateGuestEntryDto) {
    const entry = await this.prisma.guestEntry.create({
      data: {
        householdId,
        hostId,
        guestName: dto.guestName.trim(),
        arrivalDate: new Date(dto.arrivalDate),
        departureDate: new Date(dto.departureDate),
        notes: dto.notes?.trim() || null,
        status: dto.status?.trim() || 'EXPECTED',
      },
      include: {
        host: { select: { id: true, fullName: true, avatar: true } },
      },
    });

    return entry;
  }

  async findAll(householdId: string) {
    return this.prisma.guestEntry.findMany({
      where: { householdId },
      orderBy: { arrivalDate: 'desc' },
      include: {
        host: { select: { id: true, fullName: true, avatar: true } },
      },
    });
  }

  async findOne(householdId: string, id: string) {
    const entry = await this.prisma.guestEntry.findFirst({
      where: { id, householdId },
      include: {
        host: { select: { id: true, fullName: true, avatar: true } },
      },
    });

    if (!entry) {
      throw new NotFoundException(`Guest record ${id} not found in this household`);
    }

    return entry;
  }

  async update(householdId: string, id: string, dto: UpdateGuestEntryDto) {
    await this.findOne(householdId, id);

    return this.prisma.guestEntry.update({
      where: { id },
      data: {
        ...(dto.guestName !== undefined && { guestName: dto.guestName.trim() }),
        ...(dto.arrivalDate !== undefined && { arrivalDate: new Date(dto.arrivalDate) }),
        ...(dto.departureDate !== undefined && { departureDate: new Date(dto.departureDate) }),
        ...(dto.notes !== undefined && { notes: dto.notes.trim() }),
        ...(dto.status !== undefined && { status: dto.status.trim() }),
      },
      include: {
        host: { select: { id: true, fullName: true, avatar: true } },
      },
    });
  }

  async delete(householdId: string, id: string) {
    await this.findOne(householdId, id);
    await this.prisma.guestEntry.delete({ where: { id } });
    return { success: true, message: `Guest record ${id} deleted` };
  }
}
