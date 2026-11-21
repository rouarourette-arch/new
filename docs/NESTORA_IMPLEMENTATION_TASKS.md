NESTORA – PROJECT BACKLOG
Project execution order
1. Project setup & database validation
2. Backend – Shared Core
3. Backend – Nestora Living
4. Backend – Nestora Buildings
5. Backend – Notifications & Administration
6. Backend testing, security & API documentation
─── Backend Completion Milestone ───
7. Web application – React (Approved directory: frontend)
8. Mobile application – React Native (Expo)
9. AI Assistant integration
10. Final integration, deployment & PFE delivery

1. Project Setup & Database (Technical Foundation)
- [x] Inspect existing repository structure.
- [x] Verify NestJS backend configuration.
- [x] Verify Prisma 7 configuration.
- [x] Verify PostgreSQL connection.
- [x] Validate existing Prisma schema against the class diagram.
- [x] Verify all model relationships and enums.
- [x] Validate initial database migration.
- [x] Generate Prisma Client.
- [x] Integrate Prisma into NestJS.
- [x] Create Prisma service and module.
- [x] Configure environment variables.
- [x] Configure global validation pipes.
- [x] Configure exception handling.
- [x] Configure application logging.
- [x] Configure Swagger / OpenAPI.
- [x] Create health-check endpoint.
- [x] Prepare development seed data.
- [x] Configure unit and integration testing.

2. Backend – Shared Core
Authentication & Users (SC-US01, SC-US02, SC-US03)
- [x] Create Auth module.
- [x] Implement user registration.
- [x] Implement login.
- [x] Implement password hashing with bcrypt.
- [x] Implement secure authentication (dual cookie & Bearer JWT guard).
- [x] Configure HTTP-only authentication cookies.
- [x] Implement logout.
- [x] Implement session invalidation.
- [x] Implement current-user endpoint.
- [x] Implement profile management.
- [x] Implement account settings.
- [x] Implement password validation.
- [x] Implement authentication guards.
- [x] Test authentication endpoints.

Workspace Management (SC-US04, SC-US05, SC-US10)
- [x] Implement workspace creation.
- [x] Implement Building workspace creation.
- [x] Implement Household workspace creation.
- [x] Assign creator as Owner.
- [x] Implement workspace details.
- [x] Implement workspace selection.
- [x] Implement workspace switching.
- [x] Implement workspace update.
- [x] Implement workspace archiving.
- [x] Implement workspace status management.

Memberships & Invitations (SC-US06, SC-US07)
- [x] Implement membership management.
- [x] Implement invitation creation.
- [x] Generate invitation tokens.
- [x] Implement invitation expiration.
- [x] Implement invitation acceptance.
- [x] Implement invitation rejection.
- [x] Implement invitation revocation.
- [x] Implement member removal.
- [x] Implement membership status updates.
- [x] Implement workspace ownership transfer.

Roles & Permissions (SC-US08, SC-US09)
- [x] Create default roles.
- [x] Seed predefined permissions.
- [x] Implement role assignment.
- [x] Implement custom roles.
- [x] Implement permission management.
- [x] Implement permission guards.
- [x] Implement workspace-level authorization.
- [x] Prevent unauthorized permission escalation.
- [x] Test access restrictions.

3. Backend – Nestora Living
Household (L-US01, L-US02)
- [x] Implement household creation.
- [x] Implement household information management.
- [x] Implement household member management.
- [x] Implement household access control.

Shared Expenses (L-US03, L-US04)
- [x] Implement expense creation.
- [x] Implement expense modification.
- [x] Implement expense deletion according to permissions.
- [x] Implement expense categories.
- [x] Implement payer selection.
- [x] Implement participant selection.
- [x] Implement equal expense splitting.
- [x] Implement percentage-based splitting.
- [x] Implement custom expense splitting.
- [x] Calculate individual expense shares.
- [x] Validate expense-share totals.
- [x] Implement expense history.

Debts & Settlements (L-US05, L-US06)
- [x] Generate debts from shared expenses.
- [x] Implement debtor and creditor relationships.
- [x] Calculate remaining debt balances.
- [x] Implement debt status management.
- [x] Implement settlement creation.
- [x] Implement settlement history.
- [x] Recalculate balances after settlements.
- [x] Prevent invalid settlement amounts.
- [x] Ensure financial transactions are consistent.

Tasks (L-US07, L-US08)
- [x] Implement task creation.
- [x] Implement task modification.
- [x] Implement task deletion.
- [x] Implement task assignment.
- [x] Implement task priorities.
- [x] Implement task due dates.
- [x] Implement task status transitions.
- [x] Implement task completion history.

Shopping Lists (L-US09)
- [x] Implement shopping-list creation.
- [x] Implement shopping-list modification.
- [x] Implement shopping-list deletion.
- [x] Implement shopping-item creation.
- [x] Implement shopping-item modification.
- [x] Implement item quantity management.
- [x] Implement purchased/unpurchased status.
- [x] Implement shared-list access control.

Bills Management (L-US10)
- [x] Implement household bill creation.
- [x] Implement bill listing and due date tracking.
- [x] Implement recurring bill status management.

Reminders (L-US11)
- [x] Implement reminder creation.
- [x] Implement reminder listing and completion tracking.

Shared Calendar (L-US12)
- [x] Implement calendar event creation.
- [x] Implement calendar event listing and date range filtering.

Budgets & Financial Analytics (L-US13, L-US14)
- [x] Implement household budget creation and period definition.
- [x] Implement budget vs. actual spending calculation.
- [x] Implement household spending report aggregation.

4. Backend – Nestora Buildings
Building & Apartments (B-US01, B-US02, B-US03)
- [x] Implement building information management.
- [x] Implement apartment creation.
- [x] Implement apartment modification.
- [x] Implement apartment deletion according to constraints.
- [x] Implement apartment listing.
- [x] Implement apartment ownership management.
- [x] Implement ownership history.
- [x] Implement residency management.
- [x] Implement resident history.
- [x] Associate users with apartments.
Building Expenses (B-US04)
- [x] Implement building expense creation.
- [x] Implement expense modification.
- [x] Implement expense categories.
- [x] Implement expense allocation.

Contribution Allocation (B-US05, B-US06)
- [x] Calculate apartment contributions.
- [x] Validate total contribution amounts.
- [x] Generate contributions for apartments.
- [x] Implement contribution status management.
- [x] Calculate remaining amounts.
- [x] Implement property owner contribution inquiry.

Building Payments (B-US07)
- [x] Implement payment recording.
- [x] Associate payments with contributions.
- [x] Implement payment methods.
- [x] Store payment proof references where applicable.
- [x] Update paid and remaining amounts.
- [x] Update contribution status.
- [x] Implement payment history.
- [x] Validate financial consistency.
Payments are records of payments made externally. No payment gateway or actual money transfer is required for the MVP.

Maintenance & Interventions (B-US08, B-US09, B-US10)
- [x] Implement maintenance-request creation.
- [x] Implement maintenance-request listing.
- [x] Implement maintenance-request details.
- [x] Implement request categories.
- [x] Implement request priorities.
- [x] Implement request status management.
- [x] Implement request review.
- [x] Implement request acceptance/rejection.
- [x] Implement intervention creation.
- [x] Assign interventions to service providers.
- [x] Implement intervention progress updates.
- [x] Implement intervention completion.
- [x] Restrict providers to assigned interventions.

Announcements (B-US11)
- [x] Implement announcement creation.
- [x] Implement announcement modification.
- [x] Implement announcement publication.
- [x] Implement announcement listing.
- [x] Implement announcement access control.

Documents (B-US12)
- [x] Implement building document upload and metadata recording.
- [x] Implement document listing and category filtering.
- [x] Implement document access control.

Financial Reporting (B-US13)
- [x] Implement building financial report aggregation.
- [x] Calculate collection rates and outstanding unit dues.

Meetings & Voting (B-US14)
- [x] Implement general assembly meeting creation.
- [x] Implement vote creation for meetings.
- [x] Implement single vote response submission per user.
- [x] Implement vote results tabulation.

5. Backend – Notifications & Administration
Notifications (SC-US11)
- [x] Implement notification creation.
- [x] Implement notification listing.
- [x] Implement unread notifications.
- [x] Implement mark-as-read.
- [x] Implement notification history.
- [x] Implement notification access control.
- [x] Trigger notifications for important workspace events.

Audit Logs
- [x] Implement audit-log service.
- [x] Record authentication-related sensitive actions.
- [x] Record membership changes.
- [x] Record role and permission changes.
- [x] Record ownership transfers.
- [x] Record financial modifications.
- [x] Record maintenance status changes.

Platform Administration (SC-US12)
- [x] Implement platform-admin authorization.
- [x] Implement basic user management.
- [x] Implement workspace management.
- [x] Implement basic platform monitoring.
- [x] Protect administrative endpoints.
- [x] Audit administrative operations.

6. Backend – Finalization, Testing, Security & API Documentation
- [x] Review all API endpoints.
- [x] Validate request DTOs.
- [x] Validate response structures.
- [x] Validate error handling.
- [x] Test authentication and authorization.
- [x] Test workspace isolation.
- [x] Test role-based permissions.
- [x] Test financial calculations.
- [x] Test database transactions.
- [x] Test all Living endpoints.
- [x] Test all Buildings endpoints.
- [x] Test notifications.
- [x] Test audit logging.
- [x] Test invalid requests.
- [x] Test unauthorized requests.
- [x] Test edge cases.
- [x] Fix identified bugs.
- [x] Complete API documentation.
- [x] Validate backend build.
- [x] Validate database migration on a clean database.
Backend completion milestone
شرط الانتقال للـ Frontend: الـ API تخدم، الـ business logic مختبرة، والـ authentication والـ permissions والـ financial calculations مستقرّة.
7. Web Application – React (Approved directory: frontend)
Foundation
- [x] Create React + Vite + TypeScript project.
- [x] Configure Tailwind CSS.
- [x] Configure routing.
- [x] Configure API client.
- [x] Configure authentication state.
- [x] Create reusable UI components.
- [x] Create layout and navigation.
- [x] Implement protected routes.
- [x] Implement error and loading states.
Authentication & Shared Core (SC-US01 to SC-US10)
- [x] Registration page.
- [x] Login page.
- [x] User profile page.
- [x] Account settings page.
- [x] Workspace creation page.
- [x] Workspace selection.
- [x] Workspace switching.
- [x] Invitations page.
- [x] Members management page.
- [x] Roles and permissions page.
Nestora Living (L-US01 to L-US14)
- [x] Household dashboard.
- [x] Household members page.
- [x] Expenses page.
- [x] Add/edit expense forms.
- [x] Expense splitting interface.
- [x] Debt and balance dashboard.
- [x] Settlements page.
- [x] Tasks management page.
- [x] Shopping lists page.
- [x] Bills and recurring expenses page.
- [x] Reminders widget.
- [x] Shared household calendar.
- [x] Budget progress gauges.
- [x] Financial spending reports.
Nestora Buildings (B-US01 to B-US14)
- [x] Building dashboard.
- [x] Building information page.
- [x] Apartments page.
- [x] Owners and residents page.
- [x] Building expenses page.
- [x] Contributions page.
- [x] Payments page.
- [x] Maintenance requests page.
- [x] Maintenance processing page.
- [x] Service-provider intervention view.
- [x] Announcements page.
- [x] Document library.
- [x] General assembly meetings & active voting cards.
Shared Interface
- [x] Notifications interface.
- [x] Activity history interface.
- [x] Basic administration interface.
- [x] Responsive desktop/tablet/mobile layouts.
- [x] Form validation.
- [x] Empty states.
- [x] Error messages.
- [x] Confirmation dialogs.
- [x] Connect and test all API endpoints.

8. Mobile Application – React Native (Expo)
Foundation
- [ ] Create Expo TypeScript project.
- [ ] Configure navigation.
- [ ] Configure API client.
- [ ] Configure secure token/session storage.
- [ ] Create reusable mobile components.
- [ ] Configure authentication persistence.
Shared Core
- [ ] Login screen.
- [ ] User profile screen.
- [ ] Workspace selection.
- [ ] Workspace switching.
- [ ] Invitations and memberships.
- [ ] Notifications screen.
Nestora Living
- [ ] Household dashboard.
- [ ] Expenses screen.
- [ ] Add expense screen.
- [ ] Expense splitting.
- [ ] Debts and balances.
- [ ] Settlements.
- [ ] Tasks.
- [ ] Shopping lists.
- [ ] Bills tracker & reminders.
Nestora Buildings
- [ ] Building dashboard.
- [ ] Apartments and residents.
- [ ] Expenses and contributions.
- [ ] Payment recording.
- [ ] Maintenance requests (with camera photo attachment).
- [ ] Maintenance request details.
- [ ] Announcements feed.
Mobile Testing
- [ ] Test authentication.
- [ ] Test workspace switching.
- [ ] Test API integration.
- [ ] Test financial operations.
- [ ] Test navigation.
- [ ] Test Android layout.
- [ ] Test error and offline states.

9. AI Assistant Integration (L-US15)
- [ ] Implement scoped LLM context retriever (restricted to household context and user permissions).
- [ ] Implement AI conversation and message persistence (AIConversation, AIMessage).
- [ ] Implement typed action proposal generator (AIAction, status: PROPOSED).
- [ ] Implement human approval & execution controller (POST /api/ai/actions/:id/approve and reject).
- [ ] Implement audit logging for executed AI actions.

10. Final Integration & Deployment
- [x] Integrate Web with the final Backend.
- [ ] Integrate Mobile with the final Backend.
- [x] Verify shared data consistency.
- [x] Verify workspace isolation across platforms.
- [x] Test complete user journeys.
- [x] Fix integration bugs.
- [ ] Configure production environment variables.
- [ ] Configure PostgreSQL deployment.
- [ ] Deploy NestJS backend.
- [ ] Deploy Web application.
- [ ] Prepare Android demonstration build.
- [ ] Configure HTTPS.
- [ ] Configure database backups.
- [ ] Test database restoration.
- [x] Prepare demonstration accounts.
- [x] Prepare sample Building workspace.
- [x] Prepare sample Household workspace.
- [x] Perform final acceptance testing.

11. PFE Documentation & Presentation
- [ ] Finalize project requirements.
- [ ] Finalize use-case diagrams.
- [ ] Finalize class diagram.
- [ ] Finalize database schema documentation.
- [ ] Prepare backend architecture diagram.
- [ ] Prepare application architecture diagram.
- [ ] Document API endpoints.
- [ ] Document authentication and authorization.
- [ ] Document important business rules.
- [ ] Prepare test cases and results.
- [ ] Capture application screenshots.
- [ ] Prepare technical documentation.
- [ ] Prepare final PFE report.
- [ ] Prepare presentation slides.
- [ ] Prepare project demonstration scenario.

12. Future Extensions & Advanced Capabilities (Post-PFE Scope)
These capabilities remain outside the current academic project scope:
- [ ] Real money payment gateway integration (Stripe, Flouci).
- [ ] AI predictive analytics and automated forecasting.
- [ ] Automated debt settlement optimization algorithms.
- [ ] Pantry and barcode inventory management.
- [ ] Automated algorithmic chore rotation.
- [ ] Advanced predictive maintenance planning.
- [ ] Multi-language and localization support.