import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';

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

import { RemindersController } from './reminders/reminders.controller.js';
import { RemindersService } from './reminders/reminders.service.js';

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

@Module({
  imports: [PrismaModule, AuthModule],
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
  ],
  providers: [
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
  ],
})
export class LivingModule {}

