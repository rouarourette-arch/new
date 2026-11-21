# NESTORA — Shared Living & Building Management Frontend

> **One platform. Better shared living.**

Nestora unites co-living households, multi-family condominium communities, supervised operational intelligence, and platform administration into a cohesive, responsive web application.

---

## 1. Architectural Architecture & Stack

- **Framework**: React 19 + Vite 8 + TypeScript
- **Styling**: Tailwind CSS v4 + Plus Jakarta Sans typography + Custom Design Tokens
- **Routing**: React Router (`createBrowserRouter`) with persistent layouts
- **Icons**: Lucide React
- **Data & Demo Persistence**: Centralized typed state repository with local session persistence (`storage.ts` + `DataContext.tsx`)
- **Theme Engine**: Centralized under `Profile → Settings → Appearance` strictly supporting `Light`, `Dark`, and `System Default` (syncing with `prefers-color-scheme`)
- **Intelligence Approval Lifecycle**: Strict 3-state human supervision (`PROPOSED` → `APPROVED` → `EXECUTED`, with alternative `REJECTED` and `FAILED` states)

---

## 2. Final Screen Inventory

The application contains **exactly 36 application screens + 1 separate Appearance settings screen** (37 total routes):

### A. Shared Core (8 Application Screens)
1. `/auth/login` — Authentication: Sign In
2. `/auth/register` — Tenant Registration & Onboarding Flow
3. `/auth/forgot-password` — Password Reset & Security Recovery
4. `/workspaces` — Workspace Selection & Fleet Hub Management
5. `/workspace/members` — Workspace Members, Roles & Permissions
6. `/notifications` — Notifications Center & Activity Stream
7. `/audit-logs` — Global Audit Logs & Compliance Forensic Inspector
8. `/profile` — User Profile & Account Settings

### B. Nestora Living (12 Application Screens)
9. `/living` — Shared Household Living Dashboard
10. `/living/members` — Roommates & Members Profile Roster
11. `/living/rules` — Household Rules & Community Agreement
12. `/living/expenses` — Shared Expenses & Splits Ledger (Equal, Percentage, Exact Splits)
13. `/living/debts` — Debts, Balances & Internal Settlement Hub
14. `/living/tasks` — Tasks, Chores & Rotation Rules
15. `/living/shopping` — Shared Shopping Lists & Pantry Restocking
16. `/living/bills` — Bills & Recurring Calendar Reminders
17. `/living/budgets` — Household Budgets & Financial Analytics
18. `/living/maintenance` — Household Maintenance & Landlord Dispatch Flow
19. `/living/amenities` — Shared Facilities & Common House Spaces
20. `/living/guests` — Roommate Onboarding & Member Invitations

### C. Nestora Buildings (11 Application Screens)
21. `/buildings` — Buildings Management Master Dashboard
22. `/buildings/units` — Buildings & Units Management
23. `/buildings/residents` — Residents, Owners & Occupancy Directory
24. `/buildings/contributions` — Common Contributions & Assessment Dues
25. `/buildings/maintenance` — Maintenance Dispatch Center
26. `/buildings/providers` — Service Providers & Certified Vendor Directory
27. `/buildings/calendar` — Master Calendar & Event Hub
28. `/buildings/documents` — Documents & Legal Repository
29. `/buildings/announcements` — Announcements & Community Notices
30. `/buildings/meetings` — Owners Assembly & Digital Voting Hub
31. `/buildings/reports` — Financial Reports & Capital Budget Forecasting

### D. Platform Administration (3 Application Screens)
32. `/admin/monitoring` — Platform System Monitoring Console
33. `/admin/tenants` — Platform Tenant Fleet Management
34. `/admin/users` — Global User Directory & IAM Console

### E. Nestora Intelligence (2 Application Screens)
35. `/intelligence` — AI Assistant Copilot Command Center
36. `/intelligence/actions` — Proposed Action Preview & 2-Step Approval Hub

### F. Separate Appearance Screen (1 Screen, excluded from 36 count)
+1. `/settings/appearance` — Centralized Global Appearance Settings (`Light` / `Dark` / `System Default`)

---

## 3. 41 User Story Traceability Matrix

| # | User Story Description | Implemented Screen / Flow | User Action | Expected Result | Implementation Status |
|---|---|---|---|---|---|
| US-01 | User can log in with demo credentials | `/auth/login` | Fill email/password and click "Enter Workspace" | Validates inputs, initializes demo session, routes to household dashboard | Verified |
| US-02 | New tenant can register household & workspace | `/auth/register` | Enter name, email, household type, workspace name, click submit | Validates inputs, provisions demo workspace, routes to workspaces hub | Verified |
| US-03 | User can request password reset link | `/auth/forgot-password` | Enter registered email address and submit | Dispatches demo security token link and renders confirmation state | Verified |
| US-04 | User can switch active workspaces | `/workspaces`, Header Switcher | Click "Enter Workspace" or select from dropdown | Active context updates across all navigation and data feeds | Verified |
| US-05 | Manager can create new living or building workspace | `/workspaces` modal | Fill workspace creation modal and submit | Appends new workspace to fleet, persists in storage, switches context | Verified |
| US-06 | Manager can invite new members with specific roles | `/workspace/members` modal | Enter member name, email, role, room assignment | Appends invited member with pending badge and logs audit entry | Verified |
| US-07 | Manager can reassign roles across members | `/workspace/members` role select | Change role dropdown on member card | Member permission tier updates immediately and persists | Verified |
| US-08 | User can view global notification stream & filter categories | `/notifications` | Select category filter tabs (All, System, Financial, Chores) | Notification feed filters in real time | Verified |
| US-09 | User can mark individual or all notifications read | `/notifications` action | Click "Mark All Read" or individual notification action | Unread counters decrement to zero across header and feed | Verified |
| US-10 | Auditor can search and filter compliance audit logs | `/audit-logs` | Type query in search bar or filter by category tag | Log table filters instantaneously | Verified |
| US-11 | User can export audit logs in JSON format | `/audit-logs` export action | Click "Export Log Audit" button | Dispatches browser file download with complete forensic JSON payload | Verified |
| US-12 | User can edit personal profile and emergency contact | `/profile` | Modify name, phone, emergency contact, click save | Profile state updates, audit entry logged, saved banner appears | Verified |
| US-13 | User can toggle notification delivery preferences | `/profile` checkboxes | Check/uncheck push, email, and digest alerts and save | Preferences persist in local storage | Verified |
| US-14 | User can switch theme between Light, Dark, System | `/settings/appearance` | Select theme card (Light, Dark, or System) | Global CSS variables update, `.dark` class toggles, choice persists | Verified |
| US-15 | User can inspect design token color swatches | `/settings/appearance` | View Color Tokens & Typography section | Displays hex codes, preview cards, and active theme mode | Verified |
| US-16 | Roommate can view household chore summary & stats | `/living` | View Household Living dashboard | Displays today's chore roster, points leaderboard, and completion KPI | Verified |
| US-17 | Roommate can see active pantry shortage items | `/living` | View pantry alerts widget on living dashboard | Lists out-of-stock essentials needing restock | Verified |
| US-18 | Roommate can browse room assignments and points | `/living/members` | View Roommates & Roster page | Displays room assignments, chore points, and member contact info | Verified |
| US-19 | Roommate can view house rules and sign agreement | `/living/rules` | Click "I Agree & Comply" on any house guideline | Agreed member count increments and logs compliance confirmation | Verified |
| US-20 | Roommate can propose new co-living house rule | `/living/rules` modal | Open proposal modal, enter category, rule text, click submit | New rule appears in household agreement list | Verified |
| US-21 | Roommate can log shared grocery/utility expense | `/living/expenses` modal | Enter title, total cost, payer, split participants | Expense added to ledger, internal debts recalculated, audit entry created | Verified |
| US-22 | System calculates equal/percentage splits per person | `/living/expenses` calculation | Select split type (Equal or Custom) in modal | System calculates per-person share amounts deterministically | Verified |
| US-23 | Roommate can inspect net owes/owed balances | `/living/debts` | View Debts & Settlements page | Visualizes net balances between all roommates | Verified |
| US-24 | Roommate can record mutual offline settlement | `/living/debts` modal | Select payer, recipient, amount, note, and submit | Settlement recorded with "RECORDED" status pending confirmation | Verified |
| US-25 | Recipient can confirm settlement receipt | `/living/debts` confirmation | Click "Confirm Received" on recorded settlement | Settlement status moves to "CONFIRMED" and debts balance updates | Verified |
| US-26 | Roommate can mark completed chores & claim points | `/living/tasks` | Click checkmark toggle on assigned task | Status updates to "COMPLETED", date recorded, chore points awarded | Verified |
| US-27 | Roommate can schedule new chore with rotation frequency | `/living/tasks` modal | Enter task title, room, assignee, rotation cadence | New task scheduled into household rotation roster | Verified |
| US-28 | Roommate can check off restocked shopping items | `/living/shopping` | Click checkbox next to shopping list item | Item marked purchased, strikes through, and updates pantry state | Verified |
| US-29 | Roommate can add urgent grocery pantry items | `/living/shopping` modal | Enter item name, category, quantity, urgency toggle | Item added to shared list with urgent badge | Verified |
| US-30 | Roommate can track upcoming recurring bills & due dates | `/living/bills` | View Bills & Reminders page | Displays calendar cards, due dates, provider logos, and payment status | Verified |
| US-31 | Roommate can mark recurring bills paid | `/living/bills` action | Click "Record Paid" on pending bill | Bill status changes to "PAID" and logs audit entry | Verified |
| US-32 | Roommates can review category budget caps & trajectory | `/living/budgets` | View Household Budgets page | Renders spending donut chart and category budget progress bars | Verified |
| US-33 | Roommate can submit maintenance dispatch to landlord | `/living/maintenance` modal | Fill repair description, urgency, location, submit | Maintenance ticket created and dispatched to property queue | Verified |
| US-34 | Roommate can view shared facilities guidelines & hours | `/living/amenities` | View Shared Facilities & Common Spaces page | Shows hours, quiet protocols, cleaning supply status, and etiquette | Verified |
| US-35 | Roommate can onboard new member and verify room keys | `/living/guests` modal | Open onboarding modal, enter name, unit, key assignment | Creates onboarding checklist record with pending milestones | Verified |
| US-36 | Building manager can inspect occupancy & capital KPIs | `/buildings` | View Buildings Dashboard | Displays occupancy rate, capital fund balance, active tickets, dues | Verified |
| US-37 | Manager can register and view condominium units | `/buildings/units` modal | Fill unit number, floor, square meters, millesimal share | Unit registered in property roll with calculated assessment quota | Verified |
| US-38 | Manager can manage owner deed roster & parking stalls | `/buildings/residents` | View Residents & Owners directory | Lists title deed holders, tenant leases, and emergency contacts | Verified |
| US-39 | Manager can record monthly common contribution payment | `/buildings/contributions` action | Click "Record Payment" on unit assessment row | Status changes to "RECORDED_PAID" and updates building financial totals | Verified |
| US-40 | Manager can dispatch building repairs to vendors | `/buildings/maintenance` modal | Enter repair title, priority, select approved vendor | Creates work order TKT ticket assigned to selected trade provider | Verified |
| US-41 | Owners can cast digital assembly ballots (FOR/AGAINST) | `/buildings/meetings` ballot | Click "FOR", "AGAINST", or "ABSTAIN" on agenda item | Vote counted, quorum updated, ballot decision recorded in ledger | Verified |

---

## 4. Features Intentionally Left Unconnected (Frontend Demo Mode)

Per strict specification:
- **No external financial integrations**: No Stripe, Stripe Connect, Plaid, Chase Treasury, ACH payment links, or automatic bank debits. All financial adjustments are recorded in the internal ledger as `RECORDED` or `CONFIRMED`.
- **No physical access hardware**: No IoT smart locks, RFID badges, or Brivo/Schlage hardware connections.
- **No autonomous AI execution**: All AI proposals strictly follow the supervised 2-step approval workflow (`PROPOSED` → `APPROVED` → `EXECUTED`).

---

## 5. Development & Verification Commands

```bash
# Start development server
npm run dev

# Run automated test suites (Vitest)
npm run test

# TypeScript type check (zero errors)
npm run lint

# Production bundle build
npm run build
```
