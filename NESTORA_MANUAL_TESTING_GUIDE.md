# NESTORA — MANUAL USER TESTING & LIVING GAP VALIDATION GUIDE

> **Audience:** Project Owner & Testing Team  
> **Status:** Local Demo Environment Prepared — Awaiting Manual Testing Feedback  
> **Initial Feature State:** All items below are marked `NOT TESTED`. Do not mark items as PASS until you have manually executed each step in the running application and verified the behavior.

---

## 1. Quick Start: Launching the Local Demo Environment

Follow these exact steps in separate terminal windows on your machine:

### Terminal 1 — Start the NestJS Backend API
```powershell
cd c:\Users\pc\Desktop\Pfe\backend\nestora
npm run start:dev
```
*Expected output:* `[NestApplication] Nest application successfully started` listening on `http://localhost:3000/api`.

### Terminal 2 — Start the React Frontend Application
```powershell
cd c:\Users\pc\Desktop\Pfe\frontend
npm run dev
```
*Expected output:* `VITE v8.3.7 ready in ... ms` listening on `http://localhost:5173`.

### Accessing the Application
Open your web browser (Chrome, Edge, or Firefox) and navigate to:
**`http://localhost:5173`**

---

## 2. Verified Demo Accounts & Credentials

All demo accounts share the same master password: **`NestoraDemo2026!`**

| Domain | Role | Email | Full Name | Primary Workspace |
| :--- | :--- | :--- | :--- | :--- |
| **Living** | **Living Owner** | `living.owner@nestora.demo` | Lina Ben Salem | **Demo Shared Home** |
| **Living** | **Roommate 1** | `roommate1@nestora.demo` | Yassine Trabelsi | **Demo Shared Home** |
| **Living** | **Roommate 2** | `roommate2@nestora.demo` | Mariam Gharbi | **Demo Shared Home** |
| **Living** | **Roommate 3** | `roommate3@nestora.demo` | Omar Khelifi | **Demo Shared Home** |
| **Buildings**| **Building Owner** | `building.owner@nestora.demo` | Amine Mansour | **Demo Residence** |
| **Buildings**| **Building Manager / Syndic** | `manager@nestora.demo` | Sarra Ben Amor | **Demo Residence** |
| **Buildings**| **Resident 1** | `resident1@nestora.demo` | Nour Haddad | **Demo Residence** |
| **Buildings**| **Resident 2** | `resident2@nestora.demo` | Karim Jaziri | **Demo Residence** |
| **Buildings**| **Service Provider** | `provider@nestora.demo` | Fares Maintenance | **Demo Residence** |
| **Platform** | **Platform Superadmin** | `admin@nestora.app` *(Password: `Admin1234!`)* | Nestora Super Administrator | Platform Monitoring |

---

## 3. Seeded Demo Workspaces & Initial Data

### Workspace 1: Demo Shared Home (Living)
- **ID:** `10000000-0000-4000-8000-000000000001`
- **Address:** 12 Rue des Jasmins, Tunis
- **Members:** Lina Ben Salem (Owner), Yassine Trabelsi, Mariam Gharbi, Omar Khelifi.
- **Initial Data:**
  - 2 Shared Expenses: Weekly groceries ($240.00), Internet subscription ($120.00) with generated debt shares.
  - 1 Internal Settlement: $15.00 cash settlement from Yassine to Lina.
  - 3 Chores: Clean the kitchen, Take out recycling, Buy household supplies.
  - 1 Shopping List: 4 items (Milk, Rice, Dish soap, Tomatoes).
  - 2 Household Bills: Electricity ($85.00 PENDING), Water ($32.00 PAID).
  - 3 House Rules: Quiet Hours (22:00–08:00), Clean Kitchen After Cooking, Overnight Guests Policy.
  - 3 Onboarding Checklist Items: Omar Khelifi key handover (COMPLETED), trash sorting guide (PENDING), Fall roommate coordination (PENDING).
  - 2 Guest Registry Records: Selim Gharbi (EXPECTED), Karim B. (CHECKED_OUT).
  - 2 Shared Facilities: Shared Gourmet Kitchen (ground floor), Laundry & Ironing Station (basement).
  - 1 Inspection Log: Kitchen passed inspection.
  - 1 Facility Reservation: Sunday Meal Prep (Mariam Gharbi).
  - 2 Household Maintenance Tickets: Bathroom exhaust fan rattling (SUBMITTED), Hallway bulb replacement (RESOLVED).
  - 2 Discussions & 2 Comments: Spring deep clean schedule (pinned), Internet upgrade proposal.
  - 1 Group Chat Channel: "The Green House - Main Chat" with 4 initial messages.
  - 2 Reminders & 1 Calendar Event: House meeting, trash bin reminder, electricity reminder.

### Workspace 2: Demo Residence (Buildings)
- **ID:** `10000000-0000-4000-8000-000000000002`
- **Address:** 24 Avenue de la République, Tunis (4 floors)
- **Members:** Amine Mansour (Owner), Sarra Ben Amor (Manager), Nour Haddad (Resident A1), Karim Jaziri (Resident B2), Fares Maintenance (Provider).
- **Initial Data:** 2 Apartments (A1, B2), 2 Building Expenses (Elevator, Staircase cleaning) with unit contributions, 2 Maintenance Tickets with contractor intervention, 1 Document, 1 Announcement, 1 General Assembly Meeting with active ballot.

---

# MODULE 1: NESTORA LIVING (PRIORITY AUDIT)

---

### LV-01: Household Dashboard
- **Route:** `/living`
- **Account:** `living.owner@nestora.demo` (Owner) or `roommate1@nestora.demo` (Roommate)
- **Initial Data:** Active chores count, pending shopping items, upcoming bills, monthly expense total.
- **Testing Steps:**
  1. Log in and navigate to `/living`.
  2. Verify the welcome banner displays your first name, workspace name ("Demo Shared Home"), and role badge ("Owner" or "Roommate").
  3. Verify stat cards show non-zero real data (Chores, Shopping items, Upcoming bills).
  4. Click "Log Expense" button. Verify it redirects to `/living/expenses`.
  5. As a roommate (`roommate1@nestora.demo`), verify personal debt indicators appear instead of manager-only stats.
- **Expected Result:** Dashboard renders without errors or NaN values. Role-appropriate indicators appear.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-02: Roommates & Members Profile Roster
- **Route:** `/living/members`
- **Account:** `living.owner@nestora.demo`
- **Initial Data:** 4 roommates: Lina Ben Salem, Yassine Trabelsi, Mariam Gharbi, Omar Khelifi.
- **Testing Steps:**
  1. Navigate to `/living/members`.
  2. Verify all 4 roommates appear with their avatars, room designations, and roles.
  3. Click "Add Roommate". Enter Name: "Test Roommate", Email: "test.roommate@example.com", Room: "Bedroom E".
  4. Submit the modal form.
  5. Refresh the browser page (`F5`).
- **Expected Result:** New member card appears in the roster and persists after page refresh.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-03: Shared Expenses & Split Ledger
- **Route:** `/living/expenses`
- **Account:** `living.owner@nestora.demo`
- **Initial Data:** "Weekly groceries" ($240.00), "Internet subscription" ($120.00). Total spent = $360.00.
- **Testing Steps:**
  1. Navigate to `/living/expenses`.
  2. Verify the 2 demo expenses appear with correct amounts, payers, and categories.
  3. Filter by category "Utilities" — verify only "Internet subscription" shows.
  4. Filter back to "All".
  5. Click "Add Shared Expense".
  6. Fill in: Title: "Living room cleaning spray", Amount: "16.00", Category: "Supplies", Split: Equal.
  7. Submit. Verify new expense appears and total updates to $376.00.
  8. Delete the newly created expense using the trash icon.
  9. Refresh the page. Verify the deleted expense does not return.
- **Expected Result:** Expense creation, category filtering, split share calculation, and deletion work cleanly.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-04: Debts, Balances & Internal Settlement Hub
- **Route:** `/living/debts`
- **Account:** `living.owner@nestora.demo` or `roommate1@nestora.demo`
- **Initial Data:** Yassine partial settlement ($15.00 cash). Debt balances for roommates.
- **Testing Steps:**
  1. Navigate to `/living/debts`.
  2. Verify the net balance summary cards show each roommate's net standing ("Owed" or "Owes").
  3. Verify the settlement history card lists the $15.00 demo settlement.
  4. Click "Record Settlement".
  5. Select From: "Mariam Gharbi", To: "Lina Ben Salem", Amount: "30.00", Note: "Half grocery debt settlement".
  6. Submit the modal.
  7. Verify new settlement entry appears in the list and balances update.
  8. Refresh the page (`F5`) to confirm persistence.
- **Expected Result:** Settlement is recorded, appears in the feed, updates net balances, and persists.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-05: Tasks, Chores & Rotation Rules
- **Route:** `/living/tasks`
- **Account:** `living.owner@nestora.demo`
- **Initial Data:** 3 tasks: "Clean the kitchen" (TODO), "Take out recycling" (IN_PROGRESS), "Buy household supplies" (COMPLETED).
- **Testing Steps:**
  1. Navigate to `/living/tasks`.
  2. Verify the 3 demo tasks appear with their area badges and assigned roommates.
  3. Toggle "Clean the kitchen" to mark it completed. Verify points award badge and completion strike-through.
  4. Click "Assign New Chore".
  5. Enter Title: "Water balcony plants", Area: "Living Room", Frequency: "Weekly", Assignee: "Mariam Gharbi", Due Date: upcoming date.
  6. Submit. Verify task card appears.
  7. Delete the new task using the trash icon.
  8. Refresh page to confirm persistence.
- **Expected Result:** Task completion toggling, creation, assignment, and deletion function properly.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-06: Shared Shopping Lists & Pantry Restocking
- **Route:** `/living/shopping`
- **Account:** `roommate1@nestora.demo`
- **Initial Data:** 4 items: Milk, Rice (purchased), Dish soap, Tomatoes.
- **Testing Steps:**
  1. Navigate to `/living/shopping`.
  2. Verify items appear in "Needed Items" and "Recently Purchased" sections.
  3. Click the checkbox next to "Milk" to mark it as purchased. Verify it moves to "Recently Purchased".
  4. Click "Add Item".
  5. Fill in: Name: "Olive Oil 1L", Category: "Pantry", Quantity: "1 bottle", Urgent: Checked.
  6. Submit. Verify "Olive Oil 1L" appears with an "Urgent" warning badge.
  7. Delete "Olive Oil 1L".
  8. Refresh the page to verify persistence.
- **Expected Result:** Item purchase toggling, urgent highlighting, creation, and deletion work.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-07: Bills & Recurring Calendar Reminders
- **Route:** `/living/bills`
- **Account:** `living.owner@nestora.demo`
- **Initial Data:** Electricity ($85.00 PENDING), Water ($32.00 PAID).
- **Testing Steps:**
  1. Navigate to `/living/bills`.
  2. Verify the 2 bills appear with correct status badges and amounts.
  3. Click "Mark as Paid" on the Electricity bill. Verify status changes to "PAID".
  4. Click "Add Bill Reminder".
  5. Enter Title: "Natural Gas Bill", Provider: "STEG", Amount: "45.00", Category: "Gas", Due Date: upcoming date.
  6. Submit. Verify new bill appears.
  7. Delete the new bill using the trash icon.
  8. Refresh the page.
- **Expected Result:** Bill payment toggling, creation, and deletion work and persist.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-08: Household Budgets & Financial Analytics
- **Route:** `/living/budgets`
- **Account:** `living.owner@nestora.demo`
- **Initial Data:** Expenses calculated from real expense ledger ($360.00 spent).
- **Testing Steps:**
  1. Navigate to `/living/budgets`.
  2. Verify the donut chart and progress bars render showing category distributions (Groceries, Utilities).
  3. Verify monthly spending comparison bar chart renders.
  4. Inspect whether budget ceilings can be edited or created via the UI.
- **Expected Result:** Budget visualization renders real database expense amounts. Note any gaps regarding editing limits.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-09: House Rules & Roommate Agreements
- **Route:** `/living/rules`
- **Account:** First test with `living.owner@nestora.demo`, then with `roommate3@nestora.demo`
- **Initial Data:** 3 rules: "Quiet Hours (22:00 – 08:00)", "Clean Kitchen After Cooking", "Overnight Guests Policy".
- **Testing Steps:**
  1. Log in as `living.owner@nestora.demo` and navigate to `/living/rules`.
  2. Verify all 3 rules appear with category tags and consensus agreement counts.
  3. Click "Propose New Rule".
  4. Enter Title: "Sort Compost & Organic Waste", Category: "Cleaning & Common Areas", Description: "Place vegetable scraps in green bin".
  5. Submit. Verify the rule appears in the list.
  6. Click "I Agree to this Rule" button on a rule you haven't agreed to yet. Verify agreement count increments and button changes to "You Agreed".
  7. Log out and log in as `roommate3@nestora.demo`. Navigate to `/living/rules`.
  8. Verify the same rules appear with shared agreement counts.
  9. Click "Agree" as roommate 3. Verify agreement updates.
- **Expected Result:** Shared rules persist, consensus updates across different accounts, and acknowledgments are recorded.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-10: Roommate Onboarding Checklist
- **Route:** `/living/guests` -> Click **"Onboarding Checklist"** Tab
- **Account:** `living.owner@nestora.demo`
- **Initial Data:** 3 onboarding items (Omar Khelifi key handover COMPLETED, trash sorting PENDING, Fall roommate coordination PENDING).
- **Testing Steps:**
  1. Navigate to `/living/guests` and click the "Onboarding Checklist" tab.
  2. Verify progress bar displays percentage completed (e.g. 33%).
  3. Toggle the pending task "Show trash sorting..." by clicking its circle icon.
  4. Verify it marks completed and progress bar updates.
  5. Click "Add Onboarding Task".
  6. Enter Roommate: "Mariam Gharbi", Email: "roommate2@nestora.demo", Unit: "Bedroom B", Notes: "Sign shared lease addendum".
  7. Submit. Verify new item appears.
  8. Refresh the page to confirm persistence.
- **Expected Result:** Checklist items toggle, progress bar recalculates, new items persist in PostgreSQL.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-11: Guest Registry & Visitor Log
- **Route:** `/living/guests` -> Click **"Guest Registry"** Tab
- **Account:** `living.owner@nestora.demo` or `roommate1@nestora.demo`
- **Initial Data:** Selim Gharbi (EXPECTED), Karim B. (CHECKED_OUT).
- **Testing Steps:**
  1. Navigate to `/living/guests` on the "Guest Registry" tab.
  2. Verify the 2 visitor cards appear with expected/departure dates and host names.
  3. Click "Check In" button on the EXPECTED guest. Verify status changes to "CHECKED_IN".
  4. Click "Register New Guest".
  5. Enter Guest Name: "Sophie Martin", Arrival: tomorrow, Departure: in 3 days, Notes: "Visiting from Paris".
  6. Submit. Verify Sophie Martin appears with "Expected" badge.
  7. Delete Sophie Martin using the trash button.
  8. Refresh page to verify persistence.
- **Expected Result:** Visitor lifecycle transitions correctly and persists to database.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-12: Shared Facilities & Amenities
- **Route:** `/living/amenities` -> Click **"Facilities & Equipment"** Tab
- **Account:** `living.owner@nestora.demo`
- **Initial Data:** "Shared Gourmet Kitchen", "Laundry & Ironing Station".
- **Testing Steps:**
  1. Navigate to `/living/amenities`.
  2. Verify both facility cards appear with their operating hours, equipment list, and etiquette guidelines.
  3. Click "Add Facility".
  4. Fill in: Name: "Rooftop Terrace & BBQ", Location: "Roof Deck", Hours: "08:00 – 23:00", Equipment: "Charcoal Grill, Outdoor Dining Table".
  5. Submit. Verify the Rooftop card appears.
  6. Click "Edit" on the Rooftop card. Change hours to "08:00 – 22:00". Save and verify update.
  7. Delete the Rooftop card. Refresh page to confirm persistence.
- **Expected Result:** Facilities CRUD operations succeed and update the catalog in PostgreSQL.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-13: Equipment Inspections & Defect Reporting
- **Route:** `/living/amenities` -> Click **"Facilities & Equipment"** Tab
- **Account:** `living.owner@nestora.demo`
- **Initial Data:** 1 Inspection log on Shared Kitchen (PASSED - descaled kettle).
- **Testing Steps:**
  1. Navigate to `/living/amenities`.
  2. Click "Log Inspection" on the "Laundry & Ironing Station" card.
  3. Select Status: "PASSED", Notes: "Cleaned washer rubber seal and lint filter".
  4. Submit. Verify inspection count/badge increments.
  5. Click "Report Problem" on the "Shared Gourmet Kitchen" card.
  6. Enter Title: "Oven door hinge loose", Description: "Left hinge squeaks and does not seal completely".
  7. Submit. Verify issue is registered.
- **Expected Result:** Inspections and reported issues are saved to the backend without errors.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-14: Facility Reservations & Overlap Prevention
- **Route:** `/living/amenities` -> Click **"Reservations & Calendar"** Tab
- **Account:** `roommate1@nestora.demo`
- **Initial Data:** 1 reservation on Shared Kitchen: "Sunday Meal Prep" (Mariam Gharbi, 14:00 – 17:00).
- **Testing Steps:**
  1. Navigate to `/living/amenities` and switch to "Reservations & Calendar" tab.
  2. Verify Mariam's "Sunday Meal Prep" reservation appears in the upcoming list.
  3. Click "Reserve Facility Slot".
  4. Select Facility: "Shared Gourmet Kitchen", Title: "Study Dinner (Conflict Test)".
  5. Choose an overlapping time: same Sunday, Start: 15:00, End: 18:00.
  6. Submit. **Verify conflict error appears:** "This facility is already reserved during the requested time window."
  7. Change time to a non-overlapping slot: 18:00 – 20:00.
  8. Submit. Verify reservation is accepted and appears in the list.
  9. Click "Cancel" on your newly booked reservation. Verify it is removed.
- **Expected Result:** Overlapping reservation conflicts are blocked with clear feedback; valid bookings persist.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-15: Household Calendar & Aggregated Schedule
- **Route:** `/living/calendar`
- **Account:** `living.owner@nestora.demo`
- **Initial Data:** Aggregated calendar items (Chore tasks due dates, bill due dates, facility reservations, house meeting).
- **Testing Steps:**
  1. Navigate to `/living/calendar` (or click "Household Calendar" in sidebar).
  2. Verify calendar shows aggregated events: tasks, bills, reservations, and meetings.
  3. Switch filter tabs: "All", "Events", "Tasks", "Bills", "Reservations".
  4. Click "Add Event".
  5. Fill in: Title: "Board Game Night", Start: upcoming Saturday 20:00, End: Saturday 23:30, Location: "Living Room", Description: "Snacks and Catan".
  6. Submit. Verify event appears on the calendar.
  7. Delete the event using the trash button.
  8. Refresh the page to confirm deletion.
- **Expected Result:** Unified schedule aggregates all domain deadlines; custom event CRUD persists with location.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-16: Household Reminders & Alerts
- **Route:** `/living/reminders`
- **Account:** `living.owner@nestora.demo`
- **Initial Data:** 2 Reminders: "Pay electricity bill" (BILL), "Buy cleaning supplies" (GENERAL).
- **Testing Steps:**
  1. Navigate to `/living/reminders` (or click "Reminders" in sidebar).
  2. Verify KPI cards display Total, Pending, and Overdue counts.
  3. Filter by category pills: "General", "Bill", "Task", "Event", "Maintenance".
  4. Click the check circle icon on a reminder to mark it completed. Verify line-through and "Done" badge.
  5. Click "Add Reminder".
  6. Fill in: Title: "Check smoke detector batteries", Category: "Maintenance", Date: tomorrow at 10:00, Message: "Test alarm beep in hallway".
  7. Submit. Verify new reminder card appears with the "Maintenance" category badge.
  8. Delete the newly created reminder.
  9. Refresh the page to confirm persistence.
- **Expected Result:** Category filtering, completion toggling, creation, and deletion work and persist.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-17: Household Maintenance Tickets
- **Route:** `/living/maintenance`
- **Account:** `living.owner@nestora.demo` or `roommate2@nestora.demo`
- **Initial Data:** "Bathroom exhaust fan rattling" (SUBMITTED), "Replace burnt hall ceiling bulb" (RESOLVED).
- **Testing Steps:**
  1. Navigate to `/living/maintenance`.
  2. Verify the 2 tickets appear with room tags, urgency badges, and reporter names.
  3. On the SUBMITTED ticket, click "Mark Dispatched". Verify status badge updates.
  4. Click "Mark Resolved". Verify resolved timestamp is recorded and status turns green.
  5. Click "Report Issue / Repair".
  6. Fill in: Title: "Leaking shower head", Category: "Plumbing", Urgency: "Medium", Room: "Main Bathroom", Description: "Constant drip from hose connection".
  7. Submit. Verify new ticket appears.
  8. Delete the ticket using the trash icon.
  9. Refresh the page to confirm persistence.
- **Expected Result:** Dedicated living maintenance tickets transition through the resolution lifecycle.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-18: Discussions & Roommate Forum
- **Route:** `/living/discussions`
- **Account:** `living.owner@nestora.demo`
- **Initial Data:** "Spring Deep Cleaning Weekend Schedule" (Pinned with 2 comments), "Internet Speed Upgrade options".
- **Testing Steps:**
  1. Navigate to `/living/discussions`.
  2. Verify the 2 topics appear. Notice the pinned badge on the Deep Cleaning topic.
  3. Click on "Spring Deep Cleaning Weekend Schedule" to expand/view its thread.
  4. Verify the 2 comments from Yassine and Mariam appear.
  5. Type a reply in the comment input: "Sounds great, I will buy heavy-duty trash bags!" and click Send.
  6. Verify comment appears in the thread.
  7. Click "New Discussion". Title: "Movie Night Suggestions", Category: "SOCIAL", Content: "Post your movie picks for Friday".
  8. Submit. Verify new topic appears.
  9. Delete the new topic.
- **Expected Result:** Threaded discussions, pinned topics, comment posting, and deletion work in PostgreSQL.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### LV-19: Real-time Household Chat
- **Route:** `/living/chat`
- **Account:** `living.owner@nestora.demo` in Window 1, `roommate1@nestora.demo` in Window 2 (Incognito)
- **Initial Data:** "The Green House - Main Chat" group channel with 4 initial messages.
- **Testing Steps:**
  1. In Window 1 (`living.owner`), open `/living/chat`.
  2. Select "The Green House - Main Chat". Verify message history appears.
  3. Type a message: "Testing real-time roommate chat!" and click Send.
  4. Verify the message appears instantly in your chat bubble.
  5. In Window 2 (`roommate1`), open `/living/chat`.
  6. Verify the message sent by Lina appears in Yassine's chat view.
  7. Click "New Chat" button to test creating a direct 1-on-1 conversation with Mariam Gharbi.
- **Expected Result:** Group and direct messaging persist and sync across roommate accounts.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

# MODULE 2: SHARED CORE & PLATFORM ADMINISTRATION

---

### SC-01: User Sign In & Sign Out
- **Route:** `/auth/login`
- **Account:** `living.owner@nestora.demo` (Password: `NestoraDemo2026!`)
- **Testing Steps:**
  1. Navigate to `/auth/login`.
  2. Enter valid email and password. Click "Sign In". Verify redirection to `/living`.
  3. Click User Profile in sidebar/header -> click "Sign Out".
  4. Verify session ends and redirection to `/auth/login`.
  5. Try logging in with wrong password. Verify red error alert.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### SC-02: Workspace Selection & Switching
- **Route:** `/workspaces`
- **Account:** `building.owner@nestora.demo`
- **Testing Steps:**
  1. Log in. Click the workspace switcher dropdown in the sidebar.
  2. Select "Demo Residence". Verify navigation to `/buildings`.
  3. Switch back to any living workspace. Verify navigation changes to `/living`.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### SC-03: Platform Administration & Metrics
- **Route:** `/admin/monitoring`
- **Account:** `admin@nestora.app` (Password: `Admin1234!`)
- **Testing Steps:**
  1. Log in as platform superadmin.
  2. Navigate to `/admin/monitoring`.
  3. Verify system health cards, user counts, workspace counts, and recent audit logs render.
  4. Try accessing `/admin/monitoring` while logged in as a normal roommate (`roommate1@nestora.demo`).
  5. Verify access is denied (403 or redirect).
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

# MODULE 3: NESTORA BUILDINGS (RESIDENTIAL CO-OWNERSHIP)

---

### BL-01: Buildings Dashboard & Units
- **Route:** `/buildings` and `/buildings/units`
- **Account:** `manager@nestora.demo` (Sarra Ben Amor)
- **Initial Data:** 2 Units (A1 - 85m², B2 - 105m²), elevator maintenance, staircase cleaning.
- **Testing Steps:**
  1. Log in and switch to "Demo Residence".
  2. Navigate to `/buildings`. Verify financial and operational overview cards render.
  3. Navigate to `/buildings/units`. Verify Units A1 and B2 appear with deed shares and resident names.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### BL-02: Building Expenses & Contributions Allocation
- **Route:** `/buildings/contributions`
- **Account:** `manager@nestora.demo`
- **Initial Data:** Elevator maintenance ($400.00), Staircase cleaning ($160.00). Unit contributions generated.
- **Testing Steps:**
  1. Navigate to `/buildings/contributions`.
  2. Verify contribution cards for Apartment A1 and B2 appear with paid/unpaid status.
  3. Record a payment on an unpaid contribution. Verify status updates to "PAID".
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### BL-03: Co-Ownership Documents Management
- **Route:** `/buildings/documents`
- **Account:** `manager@nestora.demo`
- **Initial Data:** 1 Document record: "Building internal rules (demo)".
- **Testing Steps:**
  1. Navigate to `/buildings/documents`.
  2. Click "Upload Document".
  3. Select a small PDF or text file from your computer. Enter Name: "Co-Ownership Budget 2026", Category: "Financial".
  4. Click Upload. Verify upload progress and new document appearing in the list.
  5. Click Download on the document. Verify file downloads to your machine.
  6. Delete the document. Verify it is removed.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### BL-04: Assemblies & Voting Resolutions
- **Route:** `/buildings/meetings`
- **Account:** First `resident1@nestora.demo`, then `resident2@nestora.demo`
- **Initial Data:** Meeting: "November residents meeting", Active Poll: "Approve elevator maintenance budget" (Nour already voted APPROVE).
- **Testing Steps:**
  1. Log in as `resident1@nestora.demo`. Navigate to `/buildings/meetings`.
  2. Verify vote resolution appears. Notice that Nour's vote has already been cast.
  3. Try casting another vote. Verify system prevents duplicate voting.
  4. Log in as `resident2@nestora.demo`.
  5. Cast ballot ("APPROVE" or "REJECT"). Verify vote tally updates.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```

---

### BL-05: Financial Reports & CSV Export
- **Route:** `/buildings/reports`
- **Account:** `manager@nestora.demo` or `building.owner@nestora.demo`
- **Testing Steps:**
  1. Navigate to `/buildings/reports`.
  2. Verify financial aggregations (Total Billed, Total Collected, Unpaid Balances) display real amounts without `NaN`.
  3. Click "Export CSV".
  4. Open the downloaded CSV file in Excel or a text editor. Verify columns and data format.
- **Status:** `NOT TESTED`
- **Owner Observations:**
  ```text
  [ ] Pass   [ ] Fail   [ ] Incomplete
  Notes:
  ```
