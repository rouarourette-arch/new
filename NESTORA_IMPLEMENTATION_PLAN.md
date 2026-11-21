# NESTORA — Comprehensive Implementation & Repair Plan

**Target Application:** NESTORA (Full-Stack Shared-Living & Building Administration Platform)  
**Backend:** NestJS + Prisma ORM + PostgreSQL  
**Frontend:** React 18 + Vite + Tailwind CSS + Lucide Icons  
**Reference Specification:** 41 Official User Stories & System Audit

---

## 1. Executive Implementation Strategy

This plan outlines the specific technical remediations required across **Nestora Living**, **User Profile & Shared Core**, **Nestora Buildings**, **Calendars (Living & Buildings)**, and **Chat Verification**.

```
[Phase 1] Audit & Traceability Matrix (Completed)
      │
      ├─► [Phase 2] Complete Nestora Living
      │     ├─ Expenses (Edit Expense, Multi-Split: Equal / Exact / Percentage)
      │     ├─ Debts & Balances (Relational PostgreSQL records, real net matrix)
      │     ├─ Debt Settlement (Link to relational debtId, balance reduction)
      │     ├─ Tasks & Chores (Edit Task, reassignment, priority, deadline)
      │     ├─ Shopping Lists (Multiple lists, rename, switch, item CRUD)
      │     ├─ Bills & Utilities (Edit Bill modal & persistence)
      │     ├─ Budgets (Dynamic PostgreSQL storage, spending vs limit gauges)
      │     └─ Living Calendar & Reminders (Month/Week/Day, edit event)
      │
      ├─► [Phase 3] Fix User Profile & Shared Core
      │     ├─ Backend Profile Controller & DTO (fullName, email, phone, avatar)
      │     ├─ Frontend Form Sync & Persistence across page refresh
      │     └─ RBAC & Workspace Isolation Guards
      │
      ├─► [Phase 4] Complete Nestora Buildings
      │     ├─ Dashboard metrics, Units, Residents, Providers
      │     ├─ Common Expenses & Prorata Contributions
      │     ├─ Payments & Payment Reversals
      │     ├─ Real File Upload / Download for Documents
      │     └─ Assemblies, Voting & Financial CSV Export
      │
      ├─► [Phase 5] Fix Buildings & Living Calendars
      │     ├─ Month / Week / Day view switcher
      │     ├─ Date navigation (Prev, Next, Today)
      │     ├─ Scheduled Events CRUD connected to backend
      │     └─ Unified operational timeline
      │
      └─► [Phase 6] Chat Verification & Full Regression Testing
```

---

## 2. Detailed Technical Breakdown by Module

### 2.1 User Profile & Shared Core (Phase 3)
- **Problem:** Profile updates in `UserProfilePage.tsx` were disconnected from persistent storage across page refreshes. Email updates and avatar updates were not fully reconciled in backend DTO.
- **Affected Files:**
  - `backend/nestora/src/users/dto/update-profile.dto.ts`
  - `backend/nestora/src/users/users.service.ts`
  - `frontend/src/contexts/DataContext.tsx`
  - `frontend/src/pages/shared-core/UserProfilePage.tsx`
- **Actions:**
  1. Add optional `email` validation and conflict checks to `UpdateProfileDto` and `UsersService.updateProfile`.
  2. In `DataContext.tsx`, make `updateCurrentUser` update internal state, call `PATCH /users/me`, update `currentUser`, and persist to `storage.set('current_user', updated)`.
  3. In `UserProfilePage.tsx`, sync form state via `useEffect` whenever `currentUser` changes, add visual feedback, avatar URL input, and first/last name handling.

### 2.2 Living Expenses & Multi-Split (Phase 2.1 & 2.2)
- **Problem:** Expense form only supported equal split hardcoded across all members. No Edit Expense functionality existed.
- **Affected Files:**
  - `frontend/src/services/livingService.ts`
  - `frontend/src/contexts/DataContext.tsx`
  - `frontend/src/pages/living/LivingExpensesPage.tsx`
- **Actions:**
  1. Add `updateExpense` in `DataContext.tsx` hooked to `livingService.updateExpense`.
  2. In `LivingExpensesPage.tsx`, implement participant selection checkboxes with share/percentage/exact inputs.
  3. Add an "Edit Expense" modal supporting all fields (title, amount, category, split method, participants, notes).
  4. Ensure backend debts and balances are automatically recalculated upon expense update or deletion.

### 2.3 Debts, Balances & Settlements (Phase 2.3 & 2.4)
- **Problem:** `LivingDebtsPage.tsx` computed balances on client-side state without querying the backend debt summary endpoint, and settlement recording passed memberId instead of debtId.
- **Affected Files:**
  - `frontend/src/services/livingService.ts`
  - `frontend/src/contexts/DataContext.tsx`
  - `frontend/src/pages/living/LivingDebtsPage.tsx`
- **Actions:**
  1. Add `getDebtsSummary` to `livingService.ts`.
  2. In `LivingDebtsPage.tsx`, load relational debts and balance summary from backend.
  3. Update settlement modal to select an active relational debt and record the payment via `POST /households/:workspaceId/debts/:debtId/settlements`.
  4. Display real settlement history from `livingService.getSettlements`.

### 2.4 Tasks & Chores (Phase 2.5)
- **Problem:** No edit chore functionality existed.
- **Affected Files:**
  - `frontend/src/contexts/DataContext.tsx`
  - `frontend/src/pages/living/LivingTasksPage.tsx`
- **Actions:**
  1. Add `updateTask` in `DataContext.tsx` calling `livingService.updateTask`.
  2. Add an Edit Task modal in `LivingTasksPage.tsx` allowing modifications to title, description, area, priority, due date, and assignee.

### 2.5 Shopping Lists (Phase 2.6)
- **Problem:** Only a single flat item list was supported in UI. Multiple shopping lists, renaming, and deleting lists were not available in UI.
- **Affected Files:**
  - `backend/nestora/src/living/shopping/shopping.controller.ts`
  - `backend/nestora/src/living/shopping/shopping.service.ts`
  - `frontend/src/services/livingService.ts`
  - `frontend/src/contexts/DataContext.tsx`
  - `frontend/src/pages/living/LivingShoppingPage.tsx`
- **Actions:**
  1. Add `PATCH /households/:workspaceId/shopping-lists/:id` to backend for list renaming.
  2. In `livingService.ts`, add shopping list CRUD methods.
  3. In `LivingShoppingPage.tsx`, add multi-list selector/tabs, list creation modal, list rename/delete buttons, and item management within active list.

### 2.6 Bills & Utilities (Phase 2.7)
- **Problem:** No Edit Bill functionality existed in UI.
- **Affected Files:**
  - `frontend/src/services/livingService.ts`
  - `frontend/src/contexts/DataContext.tsx`
  - `frontend/src/pages/living/LivingBillsPage.tsx`
- **Actions:**
  1. Add `updateBill` to `livingService.ts` and `DataContext.tsx`.
  2. Add Edit Bill modal in `LivingBillsPage.tsx`.

### 2.7 Budgets (Phase 2.8)
- **Problem:** Budget limits were hardcoded in `LivingBudgetsPage.tsx` despite Prisma `Budget` model and backend endpoints existing.
- **Affected Files:**
  - `frontend/src/services/livingService.ts`
  - `frontend/src/contexts/DataContext.tsx`
  - `frontend/src/pages/living/LivingBudgetsPage.tsx`
- **Actions:**
  1. Add `getBudgets`, `createBudget`, `updateBudget`, `deleteBudget` to `livingService.ts`.
  2. In `LivingBudgetsPage.tsx`, load budgets from backend, allow creating/editing/deleting budgets, and dynamically calculate actual spending vs cap from the expenses ledger.

### 2.8 Calendars (Living & Buildings) (Phase 5)
- **Problem:** Both calendars lacked month/week/day views and date navigation. Buildings calendar was not hooked to backend meetings/interventions.
- **Affected Files:**
  - `frontend/src/pages/living/LivingCalendarPage.tsx`
  - `frontend/src/pages/buildings/BuildingsCalendarPage.tsx`
- **Actions:**
  1. Implement Month, Week, and Day view layouts with date navigation (Prev, Next, Today).
  2. Implement event creation, editing, and deletion modals.
  3. In `BuildingsCalendarPage.tsx`, connect to real backend meetings and interventions.

---

## 3. Verification & Acceptance Criteria
- 100% of Vitest backend and frontend unit tests pass.
- Both frontend and backend build cleanly with zero TypeScript errors.
- All 41 User Stories verified against acceptance criteria.
