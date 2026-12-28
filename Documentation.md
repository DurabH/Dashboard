# Administration Department Dashboard: Project Documentation
Riphah International University, Pakistan. Version 0.4, 28 December 2026.

This is the single source of truth for the project. Labels used:
- `[Confirmed]`: stated by the project owner.
- `[Proposed]`: a recommendation that needs the owner's approval.
- `[Open]`: not yet known. Do not guess.

A section or heading label applies to everything under it unless a line says otherwise.

## 1. Instructions for AI Coding Agents
Read this whole file before doing anything.
1. Core requirements and owner approval to build the basic foundation are complete. Follow Section 16 in small steps, and do not invent unconfirmed module fields or extra approval flows.
2. Do not create extra documentation files (no multi-doc dumps or `docs/` sprawl). Keep everything in this single file unless the owner explicitly instructs otherwise.
3. Do not invent requirements, fields, roles, or approval steps. Ask.
4. Do not change the approved architecture, database design, or folder structure without approval. Record approved changes in this file.
5. Design each module around the employee's real work. Never use one generic "task with title and description" table for everything.
6. Existing Excel files show how records are kept today, not the complete process. Do not copy them into web forms.
7. Work in small steps. Before each step, say which files you will create or change.
8. Answer or do what was asked. No large unrequested features or proposals.
9. When the owner corrects something, the correction replaces the old information.
10. Never put real records, secrets, API keys, or local `.claude/settings.local.json` configs in code, tests, commits, or prompts. Use made-up sample data.
11. Update this file whenever a module or step finishes (or when asked), keeping Section 17 accurate with no repetition so any future AI or developer can continue immediately.

**Next task:** See Section 17 for current status. Migration `0017_store_demand_import_cancellation.sql` was applied by the owner on 28 December 2026; do not rerun it. Re-extract the existing draft with the updated parser, verify Cloudinary PDF delivery settings, then smoke-test upload, review, cancellation, and permissions.

## 2. Purpose and Scope [Confirmed]
One modular, web-based dashboard that brings the Administration Department's work, records, documents, and reports into one place, replacing scattered Excel sheets and manual record keeping.

Goals:
- Make daily work and record keeping easier.
- Give managers a clear view of completed, pending, and delayed work.
- Make old records easy to find (at least two years, subject to university policy).
- Keep the system expandable.

Outside the scope:
- SAP remains a separate external system. Store SAP reference numbers only. No direct SAP integration is assumed.
- Cross-department workload comparison / inference is **not** part of the current dashboard. That belongs to the future room-booking phase when other departments (such as Coordination) request slots from the Deputy Manager's booking queue.
- This is not a payroll system and not a generic task manager.

## 3. People and Access
| Person | Role in the System | Access |
| :--- | :--- | :--- |
| Project owner | Developer and administrator | Full overall authority across the entire system `[Confirmed]` |
| Manager | Management | Same access as Deputy Manager: views all employees' modules/data, downloads filtered per-employee exports, adds new employees `[Confirmed]` |
| Deputy Manager | Management, main user of oversight reports | Same access as Manager: views all employees' modules/data, downloads filtered per-employee exports, adds new employees `[Confirmed]` |
| Six operational employees | Staff (Section 4) | Read-only view of their own module's dashboard/records from the start; write access added later with self-entry `[Confirmed]` |

- `[Confirmed]` Manager and Deputy Manager share the same access. Both can view everyone's work, export separate per-employee data, and add a new employee to the dashboard.
- `[Confirmed]` Account deletion by management requires **dual approval**: neither Manager nor Deputy Manager can delete an employee alone; both must approve the deletion on the dashboard.
- `[Confirmed]` The `developer` (Project Owner) profile is permanently protected and cannot be deleted, deactivated, or demoted.
- `[Confirmed]` The owner enters data first. Employees can still log in and **view** their own module's dashboard and records (read-only) before self-entry is enabled.
- `[Confirmed]` Employees only see their own module's dashboard. If an item links to another employee's module, do not expose that module's data—display a message directing the user to go to that employee.
- `[Confirmed]` Sensitive records (salaries, visiting payments, restricted files) are visible only to the administrator and authorised managers.
- `[Proposed]` Deactivate/archive accounts instead of hard-deleting historical records to preserve audit attribution.
- `[Proposed]` Attendants and workers are records in a list, not system users, unless decided otherwise.

## 4. Employee Modules
Each module has its own records, statuses, and screens.

### 4.1 Shakeel Ahmed: Store Officer
Current register workflow `[Implemented]`:
1. Record a department request with its date, item, quantity, and unit.
2. Track physical issue manually as Not issued, Partially issued, or Issued.
3. Record PR details in the PR Initiating register.
4. Record GRN details in the GRN register and optionally link the GRN to its PR.
5. Keep existing inventory data, but do not use this workflow to change stock quantities.
6. Upload a demand PDF to Cloudinary, review/edit its extracted fields, manually select approval progress from 0–5, and confirm the draft before it becomes a department request. The source PDF is visible only to its uploader, Manager, Deputy Manager, and Developer/owner through the dashboard.

Current records (`Daily SAP Processing.xlsx`):
- Department request: request date, department, item, quantity, unit, and physical issue status.
- PR: demand received date, department, cost center, GL, items, amount, PR number, date sent back to Procurement, remarks.
- GRN: invoice received date, department, GRN type, items, GRN number, amount, PO number, date sent back to Procurement, remarks, and optional linked PR.

Future scope `[Proposed]`: Complete the Store workflow with inventory balances, stock checks, receipts, partial deliveries, and stock issue transactions, linking requests, PRs, POs, GRNs, inventory, and issues.
`[Open]`: Formal approval actions, stock transaction rules, meaning of "reconciled", and which values come from SAP. The demand form's 0–5 approval value is progress tracking only.

### 4.2 Abdul Rehman: Dispatch Assistant
Work `[Confirmed]`: Records outgoing and incoming letters, envelopes, and parcels, tracking numbers, sender, recipient, department, destination, receiver, and delivery details.

Current records:
- Outgoing: tracking number, date sent, to, city, from, department, pending/received status, and courier-payment details. Once delivered, the actual recipient and receipt date are recorded; plus a department summary.
- Incoming: tracking number, date received, from, to, and department. At handoff confirmation, the dispatcher records the actual recipient and date, with an optional signature/received mark; the signature is not requested during initial entry.

Dispatch implementation: incoming and outgoing have separate registers. Tracking numbers may be blank or recorded as “By Hand”; those values may repeat. Real tracking numbers must be unique across both registers.
Outgoing records start as pending receipt. The assigned dispatcher confirms who received the item and the actual receipt date after delivery.
`[Open]`: Courier payment rules, delivery method, additional delivery statuses, proof of delivery.

### 4.3 Adnan Majeed: FICO, Direct Invoices, Utilities, and Salaries
Work `[Confirmed]`: Direct invoices, FICO and SAP references, utility bills, salaries. He also receives cash and vendor handoffs from Khalil.

Current FICO records: month, type, detail, supplier or payee, invoice received date, sent to department, department sent to Audit/FMSD, cost center, department, document number, amount, sent to Audit, sent to Finance, payment date. Types include visiting salaries, utilities, exam costs, and travel.

Design notes `[Proposed]`: Store currency separately from amount (some entries are in US dollars); restrict salary and payee details; record processing status and only the salary data management really needs.
`[Open]`: Salary workflow and required fields, utility bill workflow, who marks an item paid and on what evidence, related cash-flow duties.

### 4.4 Khalil Ahmed: Petty Cash and Refreshments
Work `[Confirmed]`: Receives internal requests, issues petty cash, arranges refreshments, coordinates workers, hands cash and vendor records to Adnan. Completed or billed items must be kept apart from unbilled or pending ones, with explicit `Given`, `To`, and `Returned` tracking.

Design notes `[Proposed]`: Record every cash movement separately. An advance is settled when cash given equals approved bills plus cash returned; show any shortage or excess.
`[Confirmed]`: There is no existing register layout for Khalil; design a clean, purpose-built Petty Cash structure suited to his workflow. Extra formal approval gates are not required unless explicitly requested.
`[Open]`: Limits, partial returns, and lost-receipt handling rules (defaults can be proposed when building the module).

### 4.5 Farooq ur Rasheed: Technical and Auditorium Supervisor
Work `[Confirmed]`: CCTV, projectors, remotes, sound systems, fiber, other equipment, electrical repair attempts, event support, budget requests when needed.

Current records: date, work category, work performed, work type, status, priority, event name, location, remarks.

Design notes `[Proposed]`: Clear open and done statuses, priority rules, equipment list, link to room bookings and events later.
`[Open]`: Complaint intake, equipment inventory, repair history, budget approval.

### 4.6 Ehsan ul Haq Qureshi: Maintenance and Cash Purchase Supervisor
Work `[Confirmed]`:
- Carpentry, plumbing, civil and masonry, electrical, and other trades, including facility problems such as paint, lights, coolers, air conditioners, and pumps.
- Assigns and coordinates attendants and workers (for example Zubair, Ammar Sultan, Ansar Mehmood).
- Requests petty cash through Khalil.
- Keeps repair consumables separate from third-party and asset purchases.

Current records (`Routine_Maintenance_Cash_Purchase_Summary.xlsx`): bill date, bill number, supplier, description, category, location, quantity, unit, rate, amount, tax or other charges, total, payment mode, purchased by, remarks.

Required rules `[Confirmed]`:
- One bill header with child line items (avoiding blank continuation-row bugs).
- Statuses: `Paid`, `Pending`, `Partially Paid`, `Cancelled`.
- Daily, monthly, and trade totals are calculated on the server.
`[Confirmed]` Completed free-of-cost maintenance work (for example, fixing a pipe or chair) is recorded separately from cash-purchase bills and does not require bill number, supplier, or cost fields. The initial work log is completed work only, with date, trade, work details, optional location, optional worker/attendant names, and optional remarks. Operational employees remain read-only until self-entry is enabled in Phase 3.
`[Proposed]`: Derive `Paid` and `Partially Paid` from payment entries; keep cancellation as a separate action.
`[Open]`: Complaint tracking, work assignment steps, approvals.

## 5. How Modules Connect
- Money chain: Ehsan (need and purchase) -> Khalil (cash given and returned) -> Adnan (invoice, FICO, and SAP reference).
- Purchase chain (current register phase): department request -> PR -> linked GRN -> manual physical issue status. Stock checks, inventory updates, and formal Finance/Procurement approvals are future scope.
- `[Proposed]` One real expense is one record with linked events. It must never be counted twice in totals.
- `[Confirmed]` When viewing their own module, operational employees do not see other employees' module data; any cross-module link shows a message directing them to go to the relevant employee.
- Shared lists for all modules: staff, departments, cost centers, vendors, locations, attachments, audit history.

## 6. Management Dashboard
`[Confirmed]` requirements (within the Administration Department):
- Department overview; employee activity and workload; completed, pending, in-progress, and overdue work.
- Daily, weekly, and monthly summaries, trends, and category breakdowns.
- Per-employee reports.
- Search and filters by date (including presets like Today, Yesterday, Last Month, and custom ranges), employee, department, module, status, and reference number.
- Attachments and exports, including separate per-employee filtered downloads for Manager and Deputy Manager `[Confirmed]`.

Performance must not be judged by task counts alone. Consider work type, complexity, time taken, volume, and pending work. Indicators for each employee are `[Open]`.

`[Proposed]`:
- Four KPI cards: spend this month, pending items, work completed, overdue items.
- Do not rank staff with different jobs against each other.
- Label which date each money report uses (bill, payment, or SAP posting) and show "data entered up to".

UI direction `[Confirmed]`:
Clean SaaS-style admin interface: left sidebar; top bar with title, search, date filter, main action, and profile; neutral background; restrained university colors; four KPI cards; a trend chart and a breakdown chart; clean tables. Mobile responsive and accessible. No heavy animation or map libraries.

## 7. Future Features [Confirmed as future]
### Employee self-entry
`[Confirmed]`: Operational employees have read-only access to their own module's dashboard from the start; self-entry adds write access later.
`[Proposed]`: Store "performed by" and "entered by" separately from the start; staff see only their own section; corrections keep history; pilot with one employee.

### Room booking calendar (where cross-department slot requests live)
- `[Confirmed]` Separate from the Deputy Manager's personal calendar. Coordination checks availability; the Deputy Manager has an approval queue.
- `[Proposed]` First come, first served (FCFS) baseline, with manager override and a written reason. Approved bookings can never overlap. Pending requests show as tentative. Shortest-job-first (SJF) scheduling is not recommended. Minimal error logging.

### Others, not committed
Excel import, OCR for image-only PDFs, automated reports, notifications, advanced analytics, new modules.

## 8. Technology
Preferred, to be checked during architecture `[Proposed]`:
- Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui.
- Supabase: PostgreSQL, Auth, Row Level Security.
- Recharts, React Hook Form, Zod, TanStack Table.
- Later if needed: ExcelJS or SheetJS, PDF.js, Tesseract OCR.

Architecture `[Confirmed preference]`: One modular monolithic application, no microservices.
Document storage `[Confirmed, 28 December 2026]`: Use Cloudinary for dashboard file uploads. Demand PDFs are stored as authenticated assets in the Cloudinary `Demands` Asset Folder, with stable public IDs under `demands/`. Supabase stores the Cloudinary asset ID and record metadata, not a public URL. Files are served through a dashboard endpoint that checks the uploader, Manager (the owner's “Admin”), Deputy Manager, or Developer/project owner on every view. Cloudinary credentials are server-only; staff do not receive direct Cloudinary access. The previously created Google Drive `Demands` folder is not used by this integration.

Cloudinary credentials have been added locally; never send or commit these values. Verify that PDF delivery is enabled in the product environment's Security settings. Cloudinary's free plan blocks PDF delivery by default, so delivery must be enabled or the account must use a plan that permits it.

## 9. Code Structure and Quality
`[Confirmed]`: Files and folders must be clean, clearly separated, and understandable to any future programmer. One repository.

`[Proposed]` structure:
```text
admin-dashboard/
├── documentation.md
├── README.md
├── .env.example            # variable names only
├── .gitignore
├── public/
├── supabase/
│   ├── migrations/         # ordered database changes
│   └── seed.sql            # made-up data only
├── src/
│   ├── app/                # routes and pages only
│   │   ├── (auth)/
│   │   └── (dashboard)/
│   ├── modules/
│   │   ├── store/
│   │   ├── dispatch/
│   │   ├── finance/
│   │   ├── petty-cash/
│   │   ├── technical/
│   │   ├── maintenance/
│   │   ├── management/     # dashboard and reports
│   │   └── booking/        # future
│   ├── shared/
│   │   ├── components/
│   │   ├── lib/
│   │   └── types/
│   └── server/             # auth, permissions, database, storage, audit
└── tests/
```

Inside a module, as needed: `components/`, `actions.ts` (writes), `queries.ts` (reads), `schema.ts` (validation), `types.ts`.

Rules `[Proposed]`:
- Modules are named after the work, not the person, because staff change.
- Pages stay thin. Business rules live in modules.
- One clear purpose per file. No `final2` or `new-copy` files.
- Folders and files in `kebab-case`; components in `PascalCase` inside the code.
- A module does not reach into another module's internals.
- Create folders only when they are needed.
- Test permissions and money calculations.

## 10. Data Rules [Proposed]
- Money as exact decimals with a currency. Never floating point.
- Dates stored as real dates, shown as `DD-MMM-YYYY`, using Pakistan time.
- Controlled lists for departments, cost centers, categories, and statuses.
- No hard deletion of business records. Cancel or void with a reason.
- Every important change records who, when, old value, and new value.
- Every record has a creator and a last-updated time.

## 11. Security [Confirmed requirements]
- Login, logout, password reset, email verification, individual accounts, simple onboarding.
- Role-based access, enforced on the server and by Row Level Security. Hiding a button is not security.
- No secrets or service-role key in frontend code. `.env*` is ignored by Git, except `.env.example`.
- Input validation, rate limiting, secure uploads, private documents, security headers, audit logs.
- `[Proposed]` Normal requests use the signed-in user's identity so that Row Level Security applies. The service-role key is only for limited administrative tasks.
- `[Confirmed]` Store demand PDFs are uploaded as authenticated Cloudinary assets and served through a backend route after checking uploader/management access. No direct Cloudinary URL is exposed to staff.
- `[Confirmed]` Uploader or Developer can cancel an unconfirmed demand draft; its original PDF and audit history are retained. Confirmed requests are outside this cancellation action.
- `[Confirmed]` The Cloudinary API secret remains server-side; eligible staff view demand PDFs only through the dashboard.

## 12. Quality Requirements [Confirmed]
Loading, skeleton, and empty states; clear errors; form validation; custom 404; Privacy Policy and Terms pages; analytics, error tracking, and monitoring without sensitive data; pagination; indexes; no N+1 queries; sensible caching; lazy loading; optimistic updates only with error recovery. Private pages are not indexed by search engines.

## 13. Backup and Ownership [Confirmed]
- Records belong to the university and must be transferable to an authorised person.
- Export by employee, date range, and report; complete archive packages.
- Backups cover both the database and the documents. Restore must be tested.
- A deployment rollback plan is required.
- Free tiers are acceptable for development, not automatically for production.

## 14. Development Environment [Confirmed]
- **OS & Hardware:** Windows, PowerShell, 8 GB DDR3 RAM, HDD, no dedicated GPU. Prefer free and lightweight tools; let only one coding agent edit at a time.
- **Primary Editor:** Antigravity IDE (continuing from initial CLI setup).
- **Node / npm Note:** Node `v26.15.0` and npm `11.21.3` are installed (`R:\nodejs\`). PowerShell blocks `npm.ps1`, so run `npm.cmd` / `npx.cmd` instead (`npm.cmd run dev`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build`).
- **Git & GitHub:** Git `2.56.1` is installed (`C:\Program Files\Git\cmd\git.exe`). Remote Private repository: `https://github.com/DurabH/Dashboard.git` using **SHA-256** object format (`git init --object-format=sha256` required when initializing locally). Do not commit or push unless the owner explicitly asks, and never commit `.env.local`.
- `[Proposed]`: Use the hosted Supabase free-tier development database instead of running the Supabase stack locally.

## 15. Open Questions
Answered / resolved so far:
- **Q1 & Q4 (Detailed workflows & approvals):** Extra formal approval workflows are not required inside modules `[Confirmed]`; only employee deletion requires dual Manager + Deputy Manager approval `[Confirmed]`.
- **Q2 (Khalil's register):** No existing register layout; build a clean structure suited to his workflow `[Confirmed]`.
- **Q5 (Manager vs. Deputy Manager access):** Same access for both (view all, filtered per-employee exports, add employees, dual-approval delete) `[Confirmed]`.
- **Q6 (Administrator permissions):** Full overall authority as developer and administrator `[Confirmed]`.
- **Q8 (Where to start):** Start with the basic foundation so the system works in flow `[Confirmed]`.

Still open (to confirm when reaching the relevant step):
1. What are the exact fields/steps needed for salary and utility records when building Finance? (Q3)
2. Which KPI numbers do managers want to see first on the overview? (Q7)
3. Will old Excel data be imported, or will records start from a cut-off date? (Q9)
4. What hosting, Cloudinary plan, and document-retention rules does the university require? (Q10)
5. Which system is the official record when this dashboard and SAP or Excel disagree? (Q11)

## 16. Order of Work
1. `[Confirmed]` Skip formal senior-management design/diagram review deliverables; the agent handles technical and UI design directly in small, verifiable steps.
2. Build in phases `[Confirmed]`:
   - Phase 1: Basic foundation (project setup, clean SaaS app shell, navigation, login/roles/Supabase connection, shared lists, employee management with add + Manager/DM dual-approval delete).
   - Phase 2: Owner data entry, per-employee read-only dashboard views, Manager/DM oversight + filtered exports (`Today`, `Yesterday`, `Last Month`, etc.), and one operational module at a time.
   - Phase 3: Employee self-entry (write access).
   - Phase 4: Room booking calendar.

## 17. Current Build Status (Phase 1 Complete — Live in Supabase)
- **Step 1 — App Shell (`typecheck`, `lint`, `build` passed):**
  - Configs: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `.gitignore`, `.env.example`, `README.md`.
  - Shared foundation: `src/shared/types/roles.ts` (roles, 6 module definitions, cross-module notices), `src/shared/lib/format.ts` (`DD-MMM-YYYY` PKT & date presets), `src/shared/components/AppShell.tsx`, `src/shared/components/ModulePlaceholder.tsx`.
  - Static routes: `not-found.tsx`, `privacy/page.tsx`, `terms/page.tsx`.
- **Step 2 — Auth, Database & Staff Management (`typecheck`, `lint`, `build` passed):**
  - Supabase project `riphah-admin-dashboard` connected via git-ignored `.env.local` using new `sb_publishable_...` / `sb_secret_...` keys (auto-grant disabled; RLS auto-enabled).
  - Migration `supabase/migrations/0001_foundation_auth_and_staff.sql` **applied**: `modules` (seeded), `profiles`, `deletion_requests`, `departments`, `cost_centers`, `locations`, `vendors`, `audit_logs`, security-definer helpers, explicit grants, RLS policies, and no `DELETE` grants.
  - Migration `supabase/migrations/0002_protect_developer_profile.sql` **applied**: DB triggers blocking delete, deactivation, role demotion, and deletion requests for `developer` profiles (paired with checks in `actions.ts` and a `Protected` badge in `StaffManager.tsx`).
  - Owner `developer` account created in Supabase Auth and linked as `active` in `public.profiles`.
  - Server/auth layer: `src/server/supabase/` (`client.ts`, `server.ts`, `admin.ts`), `src/server/auth/guards.ts`, `src/server/audit/log.ts`, `src/proxy.ts` (Next.js 16 session refresh + `/login` redirect).
  - Staff module & live wiring: `src/modules/management/staff/` (`schema.ts`, `queries.ts`, `actions.ts`, `components/StaffManager.tsx`), `src/shared/components/DashboardContext.tsx` (replaced temporary `RolePreviewContext.tsx`), and live auth wired into `/login`, `/`, `/employees`, and `/[module]`.
- **Phase 2 — Shared Controlled Lists (`typecheck`, `lint`, `build` passed):**
  - `src/modules/management/lists/` (`schema.ts`, `queries.ts`, `actions.ts`, `components/ControlledListsManager.tsx`) and `/lists` route (`src/app/(dashboard)/lists/page.tsx`) linked in `AppShell.tsx`.
  - Management can add and deactivate/reactivate `departments`, `cost_centers` (optionally linked to a department), `locations`, and `vendors` under RLS with audit logging and search-bar filtering.
- **Phase 2 — Petty Cash & Refreshments Module (`typecheck`, `lint`, `build` passed):**
  - Migration `supabase/migrations/0003_petty_cash.sql` **confirmed applied in Supabase** (`petty_cash_entries`, `petty_cash_movements`, sequential `PC-YYYY-NNNN` refs, `numeric(14,2)` money columns, no `DELETE` grants, RLS restricting read to management/Khalil and write to developer or enabled self-entry).
  - `src/modules/petty-cash/` wires Khalil's revolving fund into `/petty-cash`. Each expense is entered once; the database automatically groups entries under an open report. Management records external Finance review and replenishment.
  - The fund overview presents total non-cancelled expenses and total Finance reimbursements in separate summary cards.
  - The Overview date-range PDF includes petty-cash expense details for the selected dates. Per-report Excel downloads are available before submission; marking a report sent only records its status, and the file must be sent to Finance separately.
  - This workflow is separate from Adnan's utility/SAP/Excel expenditure logbook; Adnan does not pay or replenish Khalil's float from a personal wallet.
  - Migration `supabase/migrations/0007_khalil_revolving_fund.sql` was applied by the owner, and the owner has now applied `supabase/migrations/0008_single_petty_cash_entry.sql` and confirmed that `record_petty_cash_expense(date,text,text,text,text,numeric)` exists in Supabase.
  - Owner-run read-only checks confirmed one PKR 300,000 fund setting and opening allocation, PKR 300,000 calculated available balance, PKR 22,500 in non-cancelled expenses, and PKR 5,180 in a cancelled report. Reimbursement reconciliation and duplicate-candidate checks returned no rows; legacy Petty Cash tables have zero entries. These checks do not replace end-to-end app testing.
- **Phase 2 — Maintenance Cash Purchases (`typecheck`, `lint`, `build` passed):**
  - Migration `supabase/migrations/0004_maintenance.sql` **applied in Supabase (owner confirmed)**. It creates bill headers and required child items, uses exact numeric values, calculates line amounts in PostgreSQL, limits bill creation to an authorized atomic RPC, and applies RLS with no business-record `DELETE` grants.
  - `src/modules/maintenance/` is wired into `/maintenance`. It captures the documented bill and line-item fields, separates repair consumables, third-party purchases, and asset purchases, and calculates daily, monthly, and entered category/trade totals on the server. Bill-item quantity fields start blank and require an explicit entry.
  - Payment status is currently entered/updated directly from the confirmed statuses; the proposed payment-entry ledger was not added because its fields are not confirmed. Item categories are free text; no trade list was invented.
  - A separate completed-work log is implemented for no-bill work. It records date, trade, work details, optional location, optional worker/attendant names, and remarks, with no supplier, bill, or cost fields. Employee write access remains read-only until Phase 3.
  - Migration `supabase/migrations/0005_maintenance_work_logs.sql` was run and tested by the owner; it creates the work-log table and RLS policies.
  - Complaint tracking and work assignments remain open and are not implemented.
  - The owner confirms the local dashboard is running. Maintenance has not yet been smoke-tested in the live app during this session.
- **Phase 2 — Store Procurement Registers (`typecheck`, changed-file lint, and production build passed locally; live smoke test pending):**
  - Migration `supabase/migrations/0006_store.sql` was run successfully in the Supabase SQL Editor. Live smoke testing is pending.
  - `/store` now focuses on Department Requests, PR Initiating, and GRN registers modeled on `Daily SAP Processing.xlsx`. Requests record the department, items, dashboard reference, and manual physical issue status. PRs and GRNs retain their own dashboard references and official numbers; a GRN can link to its PR.
  - The Inventory and stock-issue screens are hidden, but their existing tables and records are retained. The new GRN register records paperwork only and does not change stock; physical issue status is a manual register status.
  - Request, PR, and GRN transaction dates default to today's Pakistan date and remain editable. Optional sent-back dates remain blank unless that event occurred.
  - PR cost center and GL values are recorded as spreadsheet-style codes/text. GRN and PR item descriptions and amounts are stored directly on their register records; old child-item records remain available for historical display.
  - Migrations `0009_store_initial_departments.sql` and `0010_store_procurement_registers.sql` are applied in Supabase and their effects were verified. Migration 0009 seeds FC, Islamic, and DELL in the shared department list; further departments can be added under Management > Lists. Migration 0010 adds the register fields and manual physical-issue status.
  - Formal approval stages remain open for later implementation.
- **Phase 2 — Dispatch and Mail (`typecheck`, changed-file lint, and production build passed; migrations 0011–0015 applied and verified; live workflow smoke test completed):**
  - Incoming and outgoing registers capture the documented letter, envelope, parcel, and other-item fields. Tracking numbers are optional; blank values and “By Hand” may repeat, but real tracking numbers are globally unique.
  - Incoming records start as pending handoff. On confirmation, the assigned Dispatch employee records the actual recipient and date plus an optional signature/received mark; the update is audited.
  - Outgoing records start as pending receipt. The assigned Dispatch employee later records who received the mail and the actual receipt date; this confirmation is audited.
  - Dispatch is the first operational module enabled for employee self-entry. Other employee modules remain read-only until separately enabled.
  - Courier payment details are free text; detailed payment rules, delivery statuses beyond handoff, and proof-of-delivery documents remain open.
  - Migration `supabase/migrations/0011_dispatch_mail.sql` creates the register and access policies. Migration `supabase/migrations/0012_dispatch_register_refinements.sql` adds Envelope and makes the unused legacy subject column optional while preserving existing values. Migration `0013_dispatch_incoming_tracking_required.sql` originally required incoming tracking numbers; migration 0014 supersedes that requirement.
  - Migration `0014_dispatch_tracking_unique.sql` allows missing tracking numbers and repeated “By Hand” values while enforcing global uniqueness for real tracking numbers. It refuses to apply if existing real tracking numbers are duplicated and normalizes blank values to `NULL`.
  - Migration `0015_dispatch_outgoing_receipt.sql` validates paired outgoing receipt fields and grants Dispatch writers permission to confirm outgoing receipt and update an incoming handoff signature. It stops if existing outgoing records have incomplete receipt details.
  - Subject is not part of the Dispatch application workflow; its legacy database column is retained only to preserve any existing values.
- **Phase 2 — Store Demand PDF Intake (code implemented; migrations 0016 and 0017 applied; live smoke tests pending):**
  - Migration `supabase/migrations/0016_store_demand_documents.sql` stages demand PDFs separately from PR/GRN and adds the PDF form fields to department requests and item rows. Confirmation is an atomic PostgreSQL operation and never adjusts inventory.
  - Demand PDFs are uploaded as authenticated Cloudinary assets in the `Demands` Asset Folder, with public IDs under `demands/`. Supabase stores their Cloudinary asset IDs; the dashboard proxies each view after checking that the viewer is the uploader, Manager, Deputy Manager, or Developer/owner.
  - Text-based demand PDFs are parsed from their page layout so item descriptions and table columns are kept separate. Missing values stay blank, and incomplete rows receive a review warning. Approval progress is intentionally left unselected and must be explicitly chosen from 0–5 before confirmation. The review form keeps the source Location/Department field and does not map a separate department.
  - Reviewers can re-extract from the stored original at any time; unsaved edits are replaced. Confirmed records keep the original PDF link in the dashboard.
  - Upload, retry, cancellation, confirmation, and validation messages appear as dismissible popups that auto-dismiss after 3.5 seconds.
  - Image-only/scanned PDFs are not OCR-processed yet and require manual completion. Uploads are limited to 10 MB and automated extraction to 20 pages.
  - Cloudinary credentials are configured locally; never share them. Free accounts must enable PDF delivery in Cloudinary Security settings before testing.
  - Full-repository lint still reports existing `require()` errors in `scripts/generate_project_report.js`; that unrelated script was not changed.
- **Remaining (see Section 16 for phase scope):**
  - Owner: Smoke-test single-entry recording, date-range PDF, Excel export, Finance review, and fund replenishment in the live app. Migration 0008 and the read-only database checks are complete; use a real expense or a controlled test environment.
  - Owner: Smoke-test Department Requests, manual issue statuses, PR entries, GRN entries, and PR-to-GRN linking in a controlled test environment.
  - Owner: Re-extract the existing draft with the updated parser, enable PDF delivery if on the free plan, and test upload/review/confirmation/cancellation/view access for the uploader, Manager, Deputy Manager, Developer, and an unauthorized employee. Migration `0017_store_demand_import_cancellation.sql` is already applied.
  - Shared date filtering now supports Today, Yesterday, This Month, Last Month, and a custom from/to range. Overview employee-module buttons generate per-employee PDF reports for the active range; modules not yet implemented produce a PDF stating that no records are available.
  - Future Store scope: implement full inventory and stock workflows, including stock checks, receipt/partial-delivery transactions, and stock issue updates; current Store registers deliberately do not change inventory.
  - Confirm the open Maintenance complaint-tracking and work-assignment requirements and any formal Store approval workflow; build the remaining operational modules (`finance`, `technical`) and complete Manager/DM filtered exports. The Finance module should focus on Adnan's separate utility-bill logbook and SAP/Excel expenditure records.
  - Pre-production hardening: password reset / change-password flow, login rate limiting, security headers in `next.config.ts`, tested DB & Cloudinary document backups, production Supabase/Cloudinary plans, and key rotation. Add free local OCR for image-only PDFs if required.