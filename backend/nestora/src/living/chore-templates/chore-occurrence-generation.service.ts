import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import {
  ChoreOccurrenceEventType,
  ChoreTemplateState,
  TaskStatus,
} from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  addCalendarDays,
  calendarDateFromDatabase,
  databaseDateFromCalendar,
  endOfLocalCalendarDateUtc,
  localCalendarDateAt,
  recurrenceCalendarDates,
} from './chore-calendar.js';

const DEFAULT_HORIZON_DAYS = 30;
const MAX_HORIZON_DAYS = 365;

@Injectable()
export class ChoreOccurrenceGenerationService {
  private readonly logger = new Logger(ChoreOccurrenceGenerationService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Safe for the scheduler and controlled internal callers; no HTTP trigger is exposed. */
  async runOnce(now = new Date()) {
    const horizonDays = this.readGenerationHorizonDays();
    const templates = await this.prisma.choreTemplate.findMany({
      where: { state: ChoreTemplateState.ACTIVE },
      select: {
        id: true,
        householdId: true,
        household: {
          select: {
            workspace: { select: { status: true } },
          },
        },
      },
      orderBy: [{ householdId: 'asc' }, { id: 'asc' }],
    });

    let occurrencesCreated = 0;
    let templatesFailed = 0;

    for (const candidate of templates) {
      if (candidate.household.workspace.status !== 'ACTIVE') continue;
      try {
        const result = await this.generateForTemplate(
          candidate.householdId,
          candidate.id,
          now,
          horizonDays,
        );
        occurrencesCreated += result.created;
      } catch (error) {
        templatesFailed += 1;
        this.logger.error(
          `Occurrence generation failed for template ${candidate.id} in workspace ${candidate.householdId}: ${this.safeErrorMessage(error)}`,
        );
      }
    }

    return {
      templatesScanned: templates.length,
      templatesFailed,
      occurrencesCreated,
    };
  }

  /**
   * Generate a bounded set of current/future occurrences for one template.
   * The template row lock is shared with roster replacement and lifecycle changes.
   */
  async generateForTemplate(
    workspaceId: string,
    templateId: string,
    now = new Date(),
    horizonDays = this.readGenerationHorizonDays(),
  ): Promise<{ created: number; skipped: string }> {
    if (!Number.isInteger(horizonDays) || horizonDays < 0 || horizonDays > MAX_HORIZON_DAYS) {
      throw new Error(`Generation horizon must be an integer between 0 and ${MAX_HORIZON_DAYS} days`);
    }

    return this.prisma.$transaction(async (tx) => {
      await this.lockTemplate(tx, workspaceId, templateId);

      const template = await tx.choreTemplate.findFirst({
        where: { id: templateId, householdId: workspaceId },
        include: {
          household: {
            select: {
              workspace: { select: { status: true, timezone: true } },
            },
          },
          rotationMembers: {
            orderBy: { position: 'asc' },
            include: { user: { select: { id: true, fullName: true, isActive: true } } },
          },
        },
      });
      if (!template) throw new NotFoundException('Chore template not found');
      if (template.state !== ChoreTemplateState.ACTIVE) return { created: 0, skipped: 'inactive_template' };
      if (template.household.workspace.status !== 'ACTIVE') return { created: 0, skipped: 'inactive_workspace' };
      if (template.rotationMembers.length === 0) return { created: 0, skipped: 'empty_roster' };

      const eligibleRoster = await this.getEligibleRotationMembers(
        tx,
        workspaceId,
        template.rotationMembers,
      );
      if (eligibleRoster.length === 0) return { created: 0, skipped: 'no_eligible_members' };

      const timezone = template.household.workspace.timezone;
      const today = localCalendarDateAt(now, timezone);
      const horizonEnd = addCalendarDays(today, horizonDays);
      const startDate = calendarDateFromDatabase(template.startDate);
      const endDate = template.endDate ? calendarDateFromDatabase(template.endDate) : null;
      const scheduledDates = recurrenceCalendarDates(
        template.frequency,
        template.customIntervalDays,
        startDate,
        today,
        horizonEnd,
        endDate,
      );
      if (scheduledDates.length === 0) return { created: 0, skipped: 'outside_generation_window' };

      const existingOccurrences = await tx.choreOccurrence.findMany({
        where: {
          templateId,
          scheduledDate: {
            gte: databaseDateFromCalendar(scheduledDates[0]),
            lte: databaseDateFromCalendar(scheduledDates[scheduledDates.length - 1]),
          },
        },
        select: { scheduledDate: true },
      });
      const existingDates = new Set(
        existingOccurrences.map((occurrence) => calendarDateFromDatabase(occurrence.scheduledDate)),
      );

      const latestSequence = await tx.choreOccurrence.aggregate({
        where: { templateId },
        _max: { sequence: true },
      });
      let nextSequence = Math.max(template.nextSequence, (latestSequence._max.sequence ?? 0) + 1);
      let nextRotationIndex = eligibleRoster.findIndex(
        (member) => member.userId === template.nextRotationUserId,
      );
      // Preserve the next user across roster revisions when possible. If that
      // user is no longer eligible, restart at the first current roster member.
      if (nextRotationIndex < 0) nextRotationIndex = 0;
      let created = 0;

      for (const scheduledDate of scheduledDates) {
        if (existingDates.has(scheduledDate)) continue;

        const assignedMember = eligibleRoster[nextRotationIndex];
        const dueDate = addCalendarDays(scheduledDate, template.dueOffsetDays);
        const dueAt = endOfLocalCalendarDateUtc(dueDate, timezone);
        const insertion = await tx.choreOccurrence.createMany({
          data: {
            householdId: workspaceId,
            templateId,
            sequence: nextSequence,
            scheduledDate: databaseDateFromCalendar(scheduledDate),
            dueDate: databaseDateFromCalendar(dueDate),
            dueAt,
            status: TaskStatus.TODO,
            assignedUserId: assignedMember.userId,
            assignedUserNameSnapshot: assignedMember.user.fullName,
            rotationVersion: template.rotationVersion,
          },
          skipDuplicates: true,
        });

        // A duplicate from an independent writer does not consume a rotation turn.
        if (insertion.count === 0) continue;

        const occurrence = await tx.choreOccurrence.findUnique({
          where: { templateId_scheduledDate: { templateId, scheduledDate: databaseDateFromCalendar(scheduledDate) } },
          select: { id: true },
        });
        if (!occurrence) throw new Error('Inserted occurrence could not be read back');

        await tx.choreOccurrenceEvent.create({
          data: {
            occurrenceId: occurrence.id,
            actorNameSnapshot: 'Recurring chore scheduler',
            eventType: ChoreOccurrenceEventType.CREATED,
            newStatus: TaskStatus.TODO,
            newAssigneeId: assignedMember.userId,
            newAssigneeName: assignedMember.user.fullName,
            idempotencyKey: `generated:${scheduledDate}`,
          },
        });

        existingDates.add(scheduledDate);
        nextSequence += 1;
        nextRotationIndex = (nextRotationIndex + 1) % eligibleRoster.length;
        created += 1;
      }

      if (created > 0) {
        await tx.choreTemplate.update({
          where: { id: templateId },
          data: {
            nextSequence,
            nextRotationUserId: eligibleRoster[nextRotationIndex].userId,
          },
        });
      }

      return { created, skipped: created === 0 ? 'already_generated' : '' };
    });
  }

  private async lockTemplate(tx: Prisma.TransactionClient, workspaceId: string, templateId: string) {
    await tx.$queryRaw`
      SELECT "id"
      FROM "chore_templates"
      WHERE "id" = ${templateId}::uuid AND "householdId" = ${workspaceId}::uuid
      FOR UPDATE
    `;
  }

  private async getEligibleRotationMembers<T extends { userId: string; user: { isActive: boolean } }>(
    tx: Prisma.TransactionClient,
    workspaceId: string,
    rotationMembers: T[],
  ) {
    if (rotationMembers.length === 0) return [];
    const activeMemberships = await tx.membership.findMany({
      where: {
        workspaceId,
        userId: { in: rotationMembers.map((member) => member.userId) },
        status: 'ACTIVE',
        user: { isActive: true },
        role: { name: { in: ['OWNER', 'ROOMMATE'] } },
      },
      select: { userId: true },
    });
    const activeMemberIds = new Set(activeMemberships.map((membership) => membership.userId));
    return rotationMembers.filter(
      (member) => member.user.isActive && activeMemberIds.has(member.userId),
    );
  }

  private readGenerationHorizonDays() {
    const configured = Number(process.env.CHORE_GENERATION_HORIZON_DAYS ?? DEFAULT_HORIZON_DAYS);
    if (Number.isInteger(configured) && configured >= 0 && configured <= MAX_HORIZON_DAYS) {
      return configured;
    }
    this.logger.warn(`Invalid CHORE_GENERATION_HORIZON_DAYS; using ${DEFAULT_HORIZON_DAYS}`);
    return DEFAULT_HORIZON_DAYS;
  }

  private safeErrorMessage(error: unknown) {
    if (!(error instanceof Error)) return 'Unknown error';
    return error.message.slice(0, 300);
  }
}
