# NESTORA – FINAL IMPLEMENTATION ROADMAP

## 1. Project Overview

### 1.1 Purpose

Nestora is a shared-living management platform composed of two specialized workspace modules:

- **Nestora Buildings:** Residential building administration.
- **Nestora Living:** Household coordination and shared finances.

The platform also provides common authentication, workspace management, memberships, roles, permissions, notifications, audit history, platform administration, and an AI assistant.

### 1.2 Functional Objectives

Nestora must enable users to:

- Create accounts and manage profiles.
- Create and switch between Building or Household workspaces.
- Invite users, assign roles and customize permissions.
- Transfer workspace ownership through confirmation.
- Manage building units, owners, residents, expenses, contributions and payments.
- Submit and process building maintenance requests.
- Assign and monitor interventions.
- Publish announcements and manage documents.
- Create and share household expenses.
- Calculate expense shares, balances and debts.
- Record settlements and household tasks.
- Manage shared shopping lists.
- Administer the platform and workspace data.

### 1.3 Target Architecture

```text
React Web + Tailwind
          |
          | REST API
          |
React Native + Expo
          |
          v
NestJS + TypeScript
          |
          v
Prisma ORM
          |
          v
PostgreSQL
```

Supporting services should include file storage for invoices and attachments, notifications, scheduled jobs, and the AI provider.

### 1.4 Architectural Principles

- One shared backend for web and mobile.
- One PostgreSQL database.
- Workspace membership is the tenant boundary.
- Permissions are evaluated by the backend for every protected operation.
- Building and Household workspaces use their corresponding specialization records.
- Financial operations must use transactions and precise decimal values.
- AI proposals are not executed without explicit approval.
- External providers may be considered, but payment transfer processing is not required for the MVP.

---

## 2. Existing Project Assessment

### 2.1 Repository Structure

| Area | Status | Assessment |
|---|---|---|
| NestJS backend | Partially implemented | NestJS 12 application with Observe integration, PrismaModule, AuthModule, and unit tests. |
| Prisma schema | Implemented | 40 models across Shared Core, Buildings, Living and AI; 7 enums. |
| Initial migration | Implemented | `20261103175910_init` (41 SQL tables including `_PermissionToRole`). Applied in database. |
| Prisma client generation | Implemented | Generated in `backend/generated/prisma`. |
| Prisma runtime integration | Implemented | `PrismaService` connects via `@prisma/adapter-pg` using PostgreSQL connection string from `.env`. |
| NestJS modules | Partially implemented | `AuthModule` and `PrismaModule` implemented. Workspace, Buildings, Living, and Admin modules pending. |
| React/Vite frontend | Not implemented | Directory on disk currently named `forntend` (empty, zero code references). Approved target name: `frontend`. |
| React Native/Expo | Not implemented | Planned as subsequent mobile stage. |
| Functional specification | Present | Functional Analysis & Conception v1.0 is the official authority (41 User Stories). |

### 2.2 Implemented Components

- NestJS TypeScript application scaffold with ES modules bridge.
- NestJS Observe instrumentation.
- Prisma PostgreSQL configuration and generated client (`backend/generated/prisma`).
- Initial database migration (`20261103175910_init`) covering 40 models and 1 implicit join table.
- `PrismaService` and `PrismaModule` integrated in NestJS.
- `AuthModule` with user registration, login, logout, bcrypt hashing (12 rounds), HTTP-only cookies (`nestora_session`), and audit logging.
- Global `ValidationPipe` (whitelist, forbidNonWhitelisted, transform), global `HttpExceptionFilter`, and Swagger UI setup at `/api/docs`.
- Vitest unit test suite (8 passing tests covering `AppController` and `AuthService`).

### 2.3 Partially Implemented Components

| Component | Current state | Remaining work |
|---|---|---|
| Prisma runtime integration | Connected via PrismaPg adapter | Verify migration from scratch and add development seed data. |
| Authentication | Register, login, logout, cookies and audit logs implemented | Add `JwtAuthGuard` (dual cookie/bearer), `@CurrentUser()` decorator, current-user endpoint (`GET /api/auth/me`), password complexity validation, session invalidation. |
| Backend tests | 8 unit tests passing in Vitest | Add domain unit tests, financial invariant tests, and security isolation e2e tests. |
| Observation | Basic Observe setup in AppModule | Environment key configuration for production telemetry. |

### 2.4 Not Implemented Components

- Dual-session `JwtAuthGuard` and current-user endpoint (`GET /api/auth/me`).
- User profile and account settings management.
- Workspace creation, selection, context guard (`WorkspaceGuard`), and ownership transfer.
- Invitations and membership lifecycle management.
- Dynamic role and permission administration (`PermissionsGuard`, RBAC).
- Platform Administration and Audit log query endpoints.
- Nestora Living domain services (Expenses, Split Engine, Debts, Settlements, Tasks, Shopping, Bills, Reminders, Calendar, Budgets, Reports).
- Nestora Buildings domain services (Buildings, Apartments, Occupancy, Expenses, Contribution Allocations, Payments, Maintenance, Interventions, Service Providers, Announcements, Documents, Meetings & Voting).
- Notifications dispatcher.
- React/Vite web application (`frontend`).
- React Native/Expo mobile application.
- AI Assistant integration (scoped LLM context & action approval state machine).
- Deployment and CI configuration.

### 2.5 Database and Schema Considerations

Existing models must be preserved. No redesign or simplification is recommended at this stage.

Important implementation decisions include:

1. **Permissions:** Stored permission definitions and role relationships need runtime seeding and authorization enforcement.
2. **Workspace specialization:** A workspace must resolve to either a Building or Household specialization.
3. **Ownership rules:** A workspace must have one active primary Owner.
4. **Money precision:** Use Prisma Decimal values and explicitly define currency precision and rounding.
5. **Contribution allocation:** Contributions must collectively equal the source expense.
6. **Payment validation:** Payments cannot create a negative outstanding balance without an explicitly defined credit mechanism.
7. **Living expenses:** Payer, participants, shares, debts and settlements must reconcile transactionally.
8. **Task assignment:** The functional analysis (L-UC07) requires assignment to one or more members. Resolved and approved via migration `20261105020000_task_multiple_assignees` establishing a Many-to-Many relation (`_TaskAssignees`), with full historical data preservation, atomic assignment updates, validation against active household memberships, and in-app notifications to all assignees.
9. **AI conversations:** The current household-only AI conversation relationship does not support Building Assistant workflows. This may be resolved with a workspace-scoped relationship while preserving existing models.
10. **Status strings:** Fields implemented as strings should use the centralized enums or a defined enum migration strategy.

---

## 3. Functional Scope and Execution Priorities

### 3.1 Immediate Implementation Scope: Backend First

The immediate implementation scope is **strictly the Backend REST API**. Client applications and AI integration are scheduled as subsequent implementation stages:

```
1. Backend Foundation & Shared Core
2. Backend Nestora Living
3. Backend Nestora Buildings
4. Backend Notifications, Administration & Shared Services
5. Backend Integration Testing, Security Validation & Swagger Documentation
   ─── Backend Completion Milestone ───
6. React Web Application (frontend)
7. React Native / Expo Mobile Application
8. AI Assistant Integration (Scoped LLM & Action Approval)
9. Final Deployment, Seed Demo & PFE Delivery
```

### 3.2 Full Project Scope & User Story Alignment

All 41 User Stories from the authoritative Functional Analysis & Conception (v1.0) and all 40 Prisma schema models are part of the complete Nestora project:

#### Shared Core (SC-US01 to SC-US12)
- User registration, secure login, sessions, profile management, and account settings.
- Workspace creation (Building and Household specialization) with creator as initial Owner.
- Workspace switching, details, updates, status management, and ownership transfer.
- Invitation lifecycle (crypto token, expiration, accept, reject, revoke) and membership management.
- Dynamic RBAC: Predefined roles (`OWNER`, `MANAGER`, `RESIDENT`, `ROOMMATE`, `PROVIDER`), custom roles, and permission guards.
- In-app notification management and platform administration.

#### Nestora Living (L-US01 to L-US14)
- Household workspace management and roommate directory.
- Shared expenses, category management, payer and participant selection.
- Split calculation engine: Equal split, percentage-based split, and custom split with strict decimal penny reconciliation.
- Debts and net balances ("who owes whom") and debt status management.
- Settlement recording, overpayment prevention, and balance recalculation.
- Tasks/chores creation, assignment, priority, due date, status lifecycle (`TODO` -> `IN_PROGRESS` -> `COMPLETED`), and completion history.
- Shared shopping lists, items quantity tracking, and purchased status toggle.
- Recurring household bills management (`L-US10`, model `HouseholdBill`).
- Household member reminders (`L-US11`, model `Reminder`).
- Shared household calendar events (`L-US12`, model `CalendarEvent`).
- Household budget planning and progress tracking (`L-US13`, model `Budget`).
- Household financial spending analytics (`L-US14`).

#### Nestora Buildings (B-US01 to B-US14)
- Building workspace configuration (address, city, number of floors).
- Apartments/units directory with floor area and unique unit number constraint.
- Apartment ownership tracking, residency assignment, and primary resident flag.
- Building expenses, invoice references, and category classification.
- Contribution allocation engine: Equal, floor-area tantième, and custom split across apartments.
- Property owner contribution view and dues status (`UNPAID`, `PARTIALLY_PAID`, `PAID`).
- Building external payment recording with proof reference, balance deduction, and overpayment prevention.
- Maintenance requests, priority, review, and status workflow (`PENDING`, `UNDER_REVIEW`, `ACCEPTED`, `REJECTED`, `IN_PROGRESS`, `COMPLETED`, `CLOSED`).
- Interventions assignment to service providers, progress tracking (0–100%), and provider access restriction.
- Building announcements publisher and resident feed.
- Building documents repository with category filtering (`B-US12`, model `BuildingDocument`).
- Building financial reporting and collection rate aggregation (`B-US13`).
- General assembly meetings, vote creation, single-choice response per voter, and results tabulation (`B-US14`, models `Meeting`, `Vote`, `VoteResponse`).

#### Cross-Platform Clients & AI Integration (Subsequent Stages)
- **Web Application (`frontend`):** Responsive desktop and tablet management interface covering all 41 User Stories.
- **Mobile Application (Expo):** React Native cross-platform client covering essential on-the-go workflows (expenses, chore checklist, my dues, maintenance ticket submission with camera, announcements).
- **AI Assistant (`L-US15`, models `AIConversation`, `AIMessage`, `AIAction`):** Scoped LLM conversational assistant with human-in-the-loop action proposals requiring explicit approval and backend authorization before execution.

### 3.3 Scope Boundaries & Future Post-PFE Enhancements

The following advanced capabilities remain beyond the PFE scope and are not current tasks:
- Real money payment gateway integration (Stripe, Flouci, bank transfer execution).
- Predictive artificial intelligence models and automated financial forecasting.
- Barcode-scanning pantry and inventory management.
- Automated algorithmic chore rotation schedulers.
- Multi-language localization beyond English.

---

## 4. Implementation Principles

### 4.1 Recommended Development Approach

Use vertical feature slices:

1. Database model validated.
2. Backend service implemented.
3. Authorization covered.
4. API contract defined.
5. Web flow implemented.
6. Critical mobile flow implemented.
7. Tests added.
8. Notification or audit behavior added.

Do not build the complete frontend before backend vertical slices are stable.

### 4.2 Recommended First End-to-End Slices

1. User registration and login.
2. Workspace creation and Owner assignment.
3. Household expense split and debt creation.
4. Settlement and balance recalculation.
5. Building expense allocation and payment recording.
6. Maintenance request submission and processing.
7. Task creation and shopping list management.

### 4.3 Financial Invariant Principle

The frontend must never be responsible for producing authoritative balances. NestJS services and PostgreSQL transactions must calculate and persist final amounts.

---

## 5. Implementation Phases

## Phase 1: Foundation and Architecture

### Objectives

Establish a reproducible backend, database, API and development environment.

### Tasks

- Validate the NestJS project and dependency versions.
- Integrate Prisma with NestJS.
- Configure strict TypeScript compilation.
- Configure environment validation.
- Configure global validation pipes, exception handling and logging.
- Add the standard API error format and pagination conventions.
- Configure Swagger/OpenAPI.
- Add health and readiness endpoints.
- Validate the initial Prisma migration against PostgreSQL.
- Create development seed data for acceptance testing.
- Establish unit, integration and e2e test commands.

### Deliverables

- NestJS starts and connects to PostgreSQL.
- Prisma client generates successfully.
- Clean database migration succeeds.
- API documentation is available.
- Environment variables are defined without committed secrets.
- Health endpoint works.

### Dependencies

- PostgreSQL.
- Prisma configuration.
- Compatible NestJS and Prisma package versions.

### Acceptance Criteria

- `build`, `lint` and starter tests pass.
- Migration succeeds on a clean database.
- Application health endpoint returns success.
- No password or production secret is committed.
- NestJS uses generated Prisma types correctly.

---

## Phase 2: Authentication, Users and Sessions

### Objectives

Provide secure authentication and profile management.

### Tasks

- Implement registration and login.
- Use secure password hashing.
- Implement the session mechanism specified by the official analysis.
- Set secure HTTP-only cookies for browser authentication.
- Define refresh or session rotation behavior.
- Implement logout and session invalidation.
- Implement profile management.
- Implement account settings.
- Add email uniqueness validation.
- Add password-reset preparation if delivery is feasible.
- Add authentication audit entries.

### Required Backend Components

- Auth module.
- Users module.
- Account-settings module.
- Session guard/strategy.
- Password hashing utility.
- Current-user decorator.
- Authentication exception handling.

### API Services

- `POST /auth/register`.
- `POST /auth/login`.
- `POST /auth/logout`.
- `GET /users/me`.
- `PATCH /users/me`.
- `GET/PATCH /users/me/settings`.
- Password reset endpoints where email delivery is implemented.

### Acceptance Criteria

- Unique email addresses are enforced.
- Invalid and duplicate credentials are handled correctly.
- Password hashes are never returned.
- Authentication cookies are secure according to environment.
- Unauthorized requests are rejected.
- Profile updates preserve immutable identity fields.

---

## Phase 3: Workspace and Shared Core Foundation

### Objectives

Implement the central workspace, membership, role and permission model.

### Tasks

- Create and initialize a Building or Household workspace.
- Assign the creator to the initial Owner role.
- Create default workspace roles and permissions.
- Implement workspace selection.
- Implement active memberships.
- Implement invitations, expiration and revocation.
- Implement invitation acceptance and rejection.
- Implement membership removal and status changes.
- Implement role assignment.
- Customize eligible permissions.
- Protect eligible permissions from unauthorized self-grants.
- Implement workspace ownership transfer.
- Implement ownership-transfer confirmation.
- Implement notification and activity models.
- Verify every operation against workspace membership and permission.

### Required Models

Existing models must be retained:

- Workspace.
- Membership.
- Role.
- Permission.
- Invitation.
- Notification.
- AuditLog.

### Backend Components

- Workspace authorization guard.
- Permission guard.
- Workspace context decorator.
- Invitation service.
- Role service.
- Ownership-transfer service.
- Activity-log service.

### Acceptance Criteria

- Creator becomes the initial Owner.
- Workspace creation uses a database transaction.
- A workspace has one active primary Owner.
- A user cannot access private workspace data without active membership.
- Pending invitations grant no workspace access.
- Role changes are audited.
- Ownership can only be transferred to an eligible active member.
- Users cannot grant prohibited permissions to themselves.

---

## Phase 4: Platform Administration

### Objectives

Deliver the official MVP Platform Administration scope.

### Tasks

- Implement platform-admin authorization separately from workspace roles.
- Create the admin dashboard.
- Implement user listing and status management.
- Implement workspace listing and basic status management.
- Implement basic platform monitoring.
- Implement protected platform configuration.
- Audit all administrator changes.

### API Services

- Platform users.
- Platform workspaces.
- Platform statistics.
- Basic moderation controls required by MVP.

### Acceptance Criteria

- Platform Administrator permissions are distinct from workspace permissions.
- Workspace Owners cannot perform platform administration.
- Administrative actions are audited.
- Platform user and workspace views respect privacy and scope.

---

## Phase 5: Nestora Buildings Core

### Objectives

Implement the official Buildings MVP end to end.

### Tasks

- Create and configure Building workspaces.
- Manage buildings and apartments.
- Register apartment owners.
- Associate residents with apartments.
- Create building expenses.
- Select an allocation method.
- Generate apartment contributions.
- Validate that contributions match expense totals.
- Record external payments.
- Update contribution balances and statuses.
- Submit maintenance requests.
- Review, accept, reject or request further information on requests.
- Assign priority and process maintenance requests.
- Assign basic interventions to service providers.
- Allow providers to update their assigned intervention.
- Publish announcements.
- Record financial modifications in audit history.

### Backend Components

- Building service.
- Apartment service.
- Ownership and residency services.
- Expense-allocation service.
- Contribution service.
- Payment service.
- Maintenance service.
- Intervention service.
- Service-provider service.
- Announcement service.

### Database Interactions

- Building.
- Apartment.
- ApartmentOwnership.
- Residency.
- BuildingExpense.
- Contribution.
- BuildingPayment.
- MaintenanceRequest.
- Intervention.
- ServiceProvider.
- Announcement.

### Acceptance Criteria

- A building contains valid basic information.
- Apartments belong to exactly one Building.
- Contribution totals exactly match the expense allocation.
- Payments cannot exceed allowed outstanding balance.
- Building payment status updates correctly.
- Residents can submit maintenance requests.
- Managers can process requests according to status rules.
- Providers only access their assigned interventions.
- Completed interventions preserve completion information.
- All financial mutations are auditable.
- Payment processing records external payment only; it does not process money.

---

## Phase 6: Nestora Living Core

### Objectives

Implement the official Living MVP end to end.

### Tasks

- Create and configure Household workspaces.
- Invite and manage household members.
- Create expenses with payer, amount, date and category.
- Select equal, percentage or custom splitting.
- Validate participant membership.
- Calculate and persist individual shares.
- Display owed and receivable balances.
- Record settlements.
- Prevent settlements from exceeding an outstanding amount without an explicit credit mechanism.
- Create, assign and complete tasks.
- Preserve task completion history.
- Manage shared shopping lists and items.

### Backend Components

- Household service.
- Member service.
- Household-expense service.
- Expense-split service.
- Debt and balance service.
- Settlement service.
- Task service.
- Shopping-list and item services.

### Database Interactions

- Household.
- HouseholdExpense.
- ExpenseShare.
- Debt.
- Settlement.
- Task.
- ShoppingList.
- ShoppingItem.

### Acceptance Criteria

- Household has one primary Owner.
- Expense has payer, amount and date.
- Participants belong to the household.
- Expense shares equal the total with defined rounding precision.
- Balances reflect expenses and settlements.
- Settlements cannot exceed outstanding debt.
- Assigned users must have active household membership.
- Completed tasks retain history.
- Task status transitions follow the configured TaskStatus lifecycle.
- Shopping list changes are visible only to authorized household members.

---

## Phase 7: Notifications and Activity History

### Objectives

Provide shared collaboration awareness and accountability.

### Tasks

- Create persisted notifications for invitations, maintenance, expenses, settlements, assignments and critical workspace changes.
- Implement unread state and notification deletion/read operations.
- Add activity-history entries for sensitive domain mutations.
- Add permission-change auditing.
- Add ownership-transfer auditing.
- Add financial audit records.
- Add deep links for each supported notification type.

### Acceptance Criteria

- Users receive only workspace notifications they are authorized to view.
- Sensitive permission changes are audited.
- Financial changes preserve actor, entity and workspace context.
- Notification delivery does not alter the underlying business transaction.
- Activity history supports common filtering and pagination.

---

## Phase 8: Web Application MVP

### Objectives

Deliver the responsive web interface.

### Tasks

- Initialize React, Vite and TypeScript.
- Configure Tailwind CSS.
- Implement secure authentication forms.
- Implement profile and account settings.
- Implement workspace creation and switching.
- Implement invitation inbox and acceptance.
- Implement member and role management.
- Implement Platform Administration.
- Implement Buildings screens:
  - Dashboard.
  - Apartments and residents.
  - Owners.
  - Expenses and contributions.
  - Payments.
  - Maintenance requests.
  - Maintenance processing.
  - Announcements.
- Implement Living screens:
  - Household dashboard.
  - Expenses and split preview.
  - Debt and balance views.
  - Settlements.
  - Tasks.
  - Shopping lists.
- Implement notification and activity views.
- Add loading, empty, validation and authorization states.

### Acceptance Criteria

- Registration and login work in web.
- Workspace switching works.
- MVP users can complete both module vertical slices.
- Unauthorized actions are hidden or rejected.
- Loading, error and validation states are visible.
- Web builds successfully for desktop and responsive layouts.

---

## Phase 9: Mobile Application MVP

### Objectives

Deliver essential mobile workflows through React Native and Expo.

### Tasks

- Initialize Expo TypeScript application.
- Configure navigation.
- Configure API client and secure storage.
- Implement login and profile.
- Implement workspace switching.
- Implement core Buildings maintenance and payment views.
- Implement core Living expense, debt, settlement, task and shopping flows.
- Implement notification viewing.
- Reuse backend API contracts.

### Scope Boundary

The mobile MVP should cover essential workflows, not the entire desktop feature set.

### Acceptance Criteria

- The application starts in Expo Go or an equivalent Android test build.
- Authentication persists securely.
- Backend authorization applies identically on web and mobile.
- Core Living and Buildings flows are usable from mobile.
- No business balance is calculated as authoritative on mobile without backend validation.

---

## Phase 10: Post-MVP Controlled AI Assistant

### Objectives

Implement the AI assistant after core domain services are stable.

### Workflow

```text
User request
    -> Authentication and workspace authorization
    -> Context retrieval limited to permissions
    -> AI response or proposal
    -> Proposal validation
    -> User approval or rejection
    -> Permission revalidation
    -> Approved operation execution
    -> Activity history
```

### Tasks

- Persist AI conversations and messages.
- Restrict context by workspace permission.
- Define typed AI proposal schemas.
- Implement proposed, approved, rejected, executed and failed states.
- Require explicit confirmation for consequential operations.
- Revalidate permissions before execution.
- Record every approved AI execution.
- Add idempotency to approval execution.
- Add provider timeout, invalid-response and failure handling.

### Sensitive Actions

The following require explicit confirmation:

- Expense creation or modification.
- Debt or settlement operations.
- Payment recording.
- Task assignment.
- Role changes.
- Maintenance status transitions.
- Document publication.

### Acceptance Criteria

- AI cannot access unauthorized workspace data.
- AI cannot execute approved and consequential operations without confirmation.
- Backend rechecks permissions after approval.
- Rejected proposals create no domain mutation.
- Invalid proposals produce no partial operation.
- All executed actions are recorded in activity history.

---

## Phase 11: Hardening, Testing and Security

### Objectives

Validate requirements and release readiness.

### Test Strategy

| Level | Scope |
|---|---|
| Unit | Expense splits, rounding, debts, settlements, allocation and status transitions |
| Integration | Prisma transactions, constraints and workspace isolation |
| API/e2e | Authentication, invitations, permissions, CRUD and financial workflows |
| Web | Critical form, route and workspace flows |
| Mobile | Authentication and essential mutations |
| Manual | Maintenance, provider and document workflows |

### Security Tasks

- Workspace and resource authorization tests.
- IDOR/tenant-isolation tests.
- Secure session and cookie validation.
- File MIME, extension and size validation.
- Protected permission-change validation.
- Rate limiting on authentication and invitations.
- Audit sensitive operations.
- Dependency vulnerability review.
- Secret review.
- Structured logs without passwords, tokens or sensitive financial documents.
- Backup and restore rehearsal.

### Acceptance Criteria

- All MVP acceptance criteria pass.
- Critical IDOR and authorization tests pass.
- Financial invariants pass under concurrent and duplicate requests.
- Test database can be recreated from migrations.
- No critical unresolved dependency vulnerabilities.
- Production configuration contains no committed credentials.

---

## Phase 12: Deployment and Final Delivery

### Objectives

Deliver a demonstrable academic product.

### Tasks

- Configure development and staging environments.
- Deploy PostgreSQL.
- Deploy migration and seed strategy.
- Deploy backend with health monitoring.
- Deploy responsive web application.
- Configure HTTPS and approved frontend origins.
- Create an Expo development or demonstration build.
- Configure the existing observability integration.
- Create smoke-test scripts.
- Prepare demo data for both modules.
- Document known scope boundaries.

### Acceptance Criteria

- Backend and web are deployable from a clean environment.
- Database migrations and rollback/restore are documented.
- Health and critical e2e flows pass in staging.
- Mobile demo build starts and authenticates successfully.
- MVP features are demonstrated without manual database changes.

---

## 6. Dependencies and Implementation Order

```text
1. Backend Foundation & Shared Core
2. Backend Nestora Living
3. Backend Nestora Buildings
4. Backend Notifications & Platform Administration
5. Backend Testing, Security, Database Validation & Swagger Documentation
─── Backend Completion Milestone ───
6. Web Application – React (frontend)
7. Mobile Application – React Native (Expo)
8. AI Assistant Integration
9. Final Integration, Deployment & PFE Delivery
```

Implementation critical path:

```text
Backend Authentication
    -> Workspace ownership / Memberships / RBAC
        -> Living vertical slice (expenses, split engine, debts, settlements)
        -> Buildings vertical slice (units, allocation, payments, maintenance)
            -> Notifications & Administration
                -> Backend Testing & API documentation freeze
                    -> Web Application (frontend)
                        -> Mobile Application (Expo)
                            -> AI Assistant Integration
                                -> Final Release & PFE Delivery
```

---

## 7. Technical Risks and Recommendations

| Risk | Impact | Mitigation |
|---|---|---|
| Broad scope | Incomplete delivery | Follow strict Backend-first vertical execution order. |
| Cross-workspace authorization failure | Critical privacy breach | Centralize workspace and permission checks and test every protected endpoint. |
| Incorrect money handling | Financial inconsistency | Use Prisma Decimal precision, transactions and exact rounding rules. |
| Insufficient database constraints | Invalid allocations and states | Add validated state transitions and database constraints where practical. |
| Schema/UI mismatch | Rework and inconsistent workflows | Derive DTOs directly from existing 40 Prisma models. |
| AI unsafe execution | Unauthorized consequential action | Typed proposals (`AIAction`), approval confirmation and backend permission revalidation. |
| Prisma/NestJS dependency mismatch | Startup/build failure | Validate framework compatibility before feature development. |
| Mobile scope growth | Timeline overrun | Focus on essential on-the-go workflows (expenses, chore checks, maintenance tickets). |
| Solo-developer maintenance burden | Quality reduction | Complete vertical slices and avoid parallel incomplete modules. |

### Architectural Decisions Confirmed

- All financial calculations execute exclusively within backend transactions using exact Decimal precision.
- Building allocation methods supported: Equal, Floor-area (tantième), and Custom.
- Living split methods supported: Equal, Percentage, and Custom.
- Living tasks enforce single assignee per task matching `assignedUserId` in the schema.
- AI Assistant conversations are scoped to households (`householdId` in `AIConversation`).
- Frontend approved directory name is `frontend`.

---

## 8. MVP & Backend Completion Criteria

The Backend is complete and ready for frontend integration when:

1. Users can register, authenticate (cookies & Bearer tokens), and manage profiles.
2. Users can create, select and switch Building/Household workspaces.
3. Workspace creators become Owners.
4. Owners can invite members, track invitations, and manage memberships.
5. Roles and eligible permissions can be customized with RBAC guards.
6. Ownership can be transferred safely.
7. Platform Administrators can manage users, workspaces and basic monitoring.
8. Building expenses generate valid contributions matching expense totals.
9. Building payments correctly update contribution balances.
10. Residents can submit maintenance requests and managers can process them.
11. Authorized providers can update assigned interventions.
12. Building announcements, documents, and general assembly voting function properly.
13. Household expenses support equal, percentage and custom splits.
14. Household debts, balances, and settlements reconcile without drift.
15. Household tasks, shopping lists, bills, reminders, calendar, and budgets operate reliably.
16. In-app notifications inform authorized users.
17. Activity history records sensitive mutations.
18. Multi-tenant workspace isolation is verified by automated security tests.
19. OpenAPI / Swagger documentation is complete at `/api/docs`.

---

## 9. Future Extensions (Post-PFE Scope)

The following advanced capabilities remain beyond the scope of the core project:
- Payment gateway integration (Stripe, Flouci, direct bank transfers).
- Predictive artificial intelligence models and automated financial forecasting.
- Automated algorithmic chore rotation schedulers.
- Barcode-scanning pantry and inventory management.
- Multi-language localization beyond English.
- Offline-first synchronized mobile database storage.

---

## 10. Technical Effort & Milestones

Technical effort is categorized by module complexity and dependency progression:

| Stage | Module | Technical Complexity | Key Deliverable |
|---|---|:---:|---|
| Stage 1 | Foundation & Shared Core | High | Auth guards, workspaces, invitations, RBAC guards |
| Stage 2 | Nestora Living | High | Split engine, debts, settlements, chores, shopping, bills, calendar, budgets |
| Stage 3 | Nestora Buildings | High | Units, occupancy, expense allocation, payments, maintenance, GA voting |
| Stage 4 | Notifications & Administration | Medium | In-app notification dispatcher, audit query service, platform admin |
| Stage 5 | Testing & Documentation | High | Financial e2e tests, security isolation tests, clean DB migration, Swagger freeze |
| Stage 6 | Web Application | High | Responsive React application (`frontend`) covering all 41 User Stories |
| Stage 7 | Mobile Application | High | React Native / Expo application for essential mobile workflows |
| Stage 8 | AI Assistant Integration | Medium | Scoped LLM context retriever, action proposal state machine |
| Stage 9 | Final Deployment & Delivery | Medium | Clean DB deployment, master demo seed data, PFE documentation package |

### Technical Milestones

| Milestone | Deliverable |
|---|---|
| **M1** | Database and backend foundation verified |
| **M2** | Secure dual-client authentication & RBAC guards |
| **M3** | Workspace specialization and invitation lifecycle |
| **M4** | Living expense/debt vertical slice & extended living modules |
| **M5** | Buildings allocation/payment vertical slice & maintenance workflow |
| **M6** | Notifications, audit logging & Platform Administration |
| **M7** | Backend Release Candidate (Tests passing, Swagger frozen) |
| **M8** | Web Application MVP (`frontend`) |
| **M9** | Mobile Application MVP (Expo) |
| **M10** | AI Assistant prototype & approval engine |
| **M11** | Full project demonstration & PFE delivery package |