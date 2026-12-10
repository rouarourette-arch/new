import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { ContributionPointsModule } from './contribution-points/contribution-points.module.js';

import { HouseholdsController } from './households/households.controller.js';
import { HouseholdsService } from './households/households.service.js';

import { ExpensesController } from './expenses/expenses.controller.js';
import { ExpensesService } from './expenses/expenses.service.js';

import { DebtsController } from './debts/debts.controller.js';
import { DebtsService } from './debts/debts.service.js';

import { TasksController } from './tasks/tasks.controller.js';
import { TasksService } from './tasks/tasks.service.js';

import { ShoppingController } from './shopping/shopping.controller.js';
import { ShoppingService } from './shopping/shopping.service.js';

import { BillsController } from './bills/bills.controller.js';
import { BillsService } from './bills/bills.service.js';
import { BillsFinanceGuard } from './bills/bills-finance.guard.js';

import { RemindersController } from './reminders/reminders.controller.js';
import { RemindersService } from './reminders/reminders.service.js';
import { RemindersAccessGuard } from './reminders/reminders-access.guard.js';

import { CalendarController } from './calendar/calendar.controller.js';
import { CalendarService } from './calendar/calendar.service.js';

import { BudgetsController } from './budgets/budgets.controller.js';
import { BudgetsService } from './budgets/budgets.service.js';

import { ReportsController } from './reports/reports.controller.js';
import { ReportsService } from './reports/reports.service.js';

import { DiscussionsController } from './discussions/discussions.controller.js';
import { DiscussionsService } from './discussions/discussions.service.js';

import { ChatController } from './chat/chat.controller.js';
import { ChatService } from './chat/chat.service.js';

import { RulesController } from './rules/rules.controller.js';
import { RulesService } from './rules/rules.service.js';

import { OnboardingController } from './onboarding/onboarding.controller.js';
import { OnboardingService } from './onboarding/onboarding.service.js';

import { GuestsController } from './guests/guests.controller.js';
import { GuestsService } from './guests/guests.service.js';

import { FacilitiesController } from './facilities/facilities.controller.js';
import { FacilitiesService } from './facilities/facilities.service.js';

import { HouseholdMaintenanceController } from './maintenance/household-maintenance.controller.js';
import { HouseholdMaintenanceService } from './maintenance/household-maintenance.service.js';
import { ChoreTemplatesController } from './chore-templates/chore-templates.controller.js';
import { ChoreTemplatesService } from './chore-templates/chore-templates.service.js';
import { ChoreOccurrenceGenerationService } from './chore-templates/chore-occurrence-generation.service.js';
import { ChoreOccurrenceGenerationScheduler } from './chore-templates/chore-occurrence-generation.scheduler.js';
import { ChoreOccurrencesController } from './chore-templates/chore-occurrences.controller.js';
import { ChoreOccurrencesService } from './chore-templates/chore-occurrences.service.js';
import { ChoreProposalsController } from './chore-templates/chore-proposals.controller.js';
import { ChoreProposalsService } from './chore-templates/chore-proposals.service.js';
import { LivingRealtimePublisher } from './realtime/living-realtime.publisher.js';
import { LivingRealtimeGateway } from './realtime/living-realtime.gateway.js';

@Module({
  imports: [PrismaModule, AuthModule, ContributionPointsModule],
  controllers: [
    HouseholdsController,
    ExpensesController,
    DebtsController,
    TasksController,
    ShoppingController,
    BillsController,
    RemindersController,
    CalendarController,
    BudgetsController,
    ReportsController,
    DiscussionsController,
    ChatController,
    RulesController,
    OnboardingController,
    GuestsController,
    FacilitiesController,
    HouseholdMaintenanceController,
    ChoreTemplatesController,
    ChoreOccurrencesController,
    ChoreProposalsController,
  ],
  providers: [
    HouseholdsService,
    ExpensesService,
    DebtsService,
    TasksService,
    ShoppingService,
    BillsService,
    BillsFinanceGuard,
    RemindersService,
    RemindersAccessGuard,
    CalendarService,
    BudgetsService,
    ReportsService,
    DiscussionsService,
    ChatService,
    RulesService,
    OnboardingService,
    GuestsService,
    FacilitiesService,
    HouseholdMaintenanceService,
    ChoreTemplatesService,
    ChoreOccurrenceGenerationService,
    ChoreOccurrenceGenerationScheduler,
    ChoreOccurrencesService,
    ChoreProposalsService,
    LivingRealtimePublisher,
    LivingRealtimeGateway,
  ],
  exports: [
    HouseholdsService,
    ExpensesService,
    DebtsService,
    TasksService,
    ShoppingService,
    BillsService,
    RemindersService,
    CalendarService,
    BudgetsService,
    ReportsService,
    DiscussionsService,
    ChatService,
    RulesService,
    OnboardingService,
    GuestsService,
    FacilitiesService,
    HouseholdMaintenanceService,
    ChoreTemplatesService,
    ChoreOccurrenceGenerationService,
    ContributionPointsModule,
  ],
})
export class LivingModule {}

