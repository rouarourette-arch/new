import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

// Buildings & Apartments
import { BuildingsController } from './buildings/buildings.controller.js';
import { BuildingsService } from './buildings/buildings.service.js';
import { ApartmentsController } from './apartments/apartments.controller.js';
import { ApartmentsService } from './apartments/apartments.service.js';
import { ApartmentsManagementGuard } from './apartments/apartments-management.guard.js';

// Expenses & Contributions
import { BuildingExpensesController } from './expenses/building-expenses.controller.js';
import { BuildingExpensesService } from './expenses/building-expenses.service.js';
import { ContributionsController } from './contributions/contributions.controller.js';
import { ContributionsService } from './contributions/contributions.service.js';

// Payments
import { BuildingPaymentsController } from './payments/building-payments.controller.js';
import { BuildingPaymentsService } from './payments/building-payments.service.js';

// Maintenance & Interventions
import { MaintenanceController } from './maintenance/maintenance.controller.js';
import { MaintenanceService } from './maintenance/maintenance.service.js';

// Announcements
import { AnnouncementsController } from './announcements/announcements.controller.js';
import { AnnouncementsService } from './announcements/announcements.service.js';

// Documents
import { BuildingDocumentsController } from './documents/building-documents.controller.js';
import { BuildingDocumentsService } from './documents/building-documents.service.js';
import { BuildingDocumentStorageService } from './documents/building-document-storage.service.js';

// Financial Reports
import { BuildingReportsController } from './reports/building-reports.controller.js';
import { BuildingReportsService } from './reports/building-reports.service.js';

// Meetings & GA Voting
import { MeetingsController } from './meetings/meetings.controller.js';
import { MeetingsService } from './meetings/meetings.service.js';
import { BuildingVoteLifecycleScheduler } from './meetings/building-vote-lifecycle.scheduler.js';

@Module({
  imports: [PrismaModule, AuthModule, NotificationsModule],
  controllers: [
    BuildingsController,
    ApartmentsController,
    BuildingExpensesController,
    ContributionsController,
    BuildingPaymentsController,
    MaintenanceController,
    AnnouncementsController,
    BuildingDocumentsController,
    BuildingReportsController,
    MeetingsController,
  ],
  providers: [
    BuildingsService,
    ApartmentsService,
    ApartmentsManagementGuard,
    BuildingExpensesService,
    ContributionsService,
    BuildingPaymentsService,
    MaintenanceService,
    AnnouncementsService,
    BuildingDocumentsService,
    BuildingDocumentStorageService,
    BuildingReportsService,
    MeetingsService,
    BuildingVoteLifecycleScheduler,
  ],
  exports: [
    BuildingsService,
    ApartmentsService,
    BuildingExpensesService,
    ContributionsService,
    BuildingPaymentsService,
    MaintenanceService,
    AnnouncementsService,
    BuildingDocumentsService,
    BuildingReportsService,
    MeetingsService,
  ],
})
export class BuildingsModule {}
