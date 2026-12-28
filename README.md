# Administration Department Dashboard

A modular, role-based operations dashboard for Riphah International University's Administration Department. The project replaces scattered Excel registers and manual record keeping with searchable web-based records, audit history, shared controlled lists, role-based access, and management reporting.

The repository is private and contains the dashboard application source code. [Documentation.md](./Documentation.md) is the detailed requirements and project-status reference.

## Table of Contents

- [Project overview](#project-overview)
- [Current modules](#current-modules)
- [Access model](#access-model)
- [Technology stack](#technology-stack)
- [System architecture](#system-architecture)
- [Database and migrations](#database-and-migrations)
- [Local setup](#local-setup)
- [Environment variables](#environment-variables)
- [Database setup](#database-setup)
- [Available commands](#available-commands)
- [Google Drive storage](#google-drive-storage)
- [Security](#security)
- [Data rules](#data-rules)
- [Exports and reporting](#exports-and-reporting)
- [Current status](#current-status)
- [Roadmap](#roadmap)
- [Backup and ownership](#backup-and-ownership)
- [Repository structure](#repository-structure)
- [Development conventions](#development-conventions)
- [Important limitations](#important-limitations)

## Project overview

The dashboard provides a central system for:

- Daily Administration Department operations
- Employee-specific records and self-entry
- Manager and Deputy Manager oversight
- Department, cost-center, location, and vendor lists
- Date and text filtering
- Exact monetary calculations
- Cancellation and audit history
- Inventory and purchase records
- SAP reference-number storage
- Future document, report, and export management

The project is an operational dashboard, not a payroll system and not a generic task manager. The system does not integrate directly with SAP; approved SAP reference numbers are stored in the relevant records.

## Current modules

### Foundation

- Login and logout
- Supabase Auth accounts
- Developer, Manager, Deputy Manager, and Employee roles
- Protected developer account
- Employee creation
- Employee deactivation and reactivation
- Dual-approval employee deletion for Manager and Deputy Manager
- Active/inactive profile protection
- Controlled departments
- Controlled cost centers
- Controlled locations
- Controlled vendors
- Audit logs
- Row Level Security
- Shared dashboard shell, sidebar, search, date presets, profile area, and responsive layout

### Petty Cash and Refreshments

Employee: **Khalil Ahmed**

- Records cash `Given`, `To`, and `Returned`
- Separates unbilled, settled, handed-to-Finance, and cancelled entries
- Supports explicit cash movements
- Tracks PKR and USD currency values
- Calculates advance balances and petty-cash totals
- Records department and vendor information
- Supports date presets and search filtering

### Maintenance and Cash Purchases

Employee: **Ehsan ul Haq Qureshi**

- Records repair consumable, third-party, and asset purchases
- Uses one bill header with multiple item rows
- Calculates line amounts and bill totals in PostgreSQL
- Supports Paid, Pending, and Partially Paid statuses
- Supports cancellation with a required reason
- Calculates daily, monthly, and category/trade totals
- Separates free-of-cost completed maintenance work from cash bills
- Records optional location, worker names, and remarks for completed work

### Store and Inventory

Employee: **Shakeel Ahmed**

- Inventory item and reorder-level tracking
- Department item requests
- Purchase Requisitions (PR)
- Goods Received Notes (GRN)
- Partial delivery status
- Stock receipt transactions
- Stock issue transactions
- Insufficient-stock protection
- Low-stock display
- PR, GRN, and issue reference numbers
- Department and cost-center information
- Date presets and search filtering

Store stock-receipt and stock-issue operations use atomic PostgreSQL functions:

- `receive_store_grn`
- `issue_store_items`

### Dispatch and Mail

- Incoming and outgoing letter, envelope, parcel, and other-item registers
- Optional tracking numbers; blank values and “By Hand” may repeat, while real tracking numbers are globally unique
- Incoming records begin as pending handoff. At confirmation, the dispatcher records who received the item, the handoff date, and an optional signature/received mark.
- Outgoing records begin as pending receipt. The sent date is recorded at entry; after delivery, the dispatcher records who received the item and the received date.
- Outgoing records include the documented sender, recipient, city, department, delivery, and courier-payment details

Dispatch employees can enter and update Dispatch records. Employee self-entry remains disabled for other modules until separately enabled.

### Planned modules

The following modules are not implemented yet:

- FICO, invoices, utilities, and salaries
- Technical and auditorium operations
- Management-wide analytics
- Employee performance indicators
- Room booking calendar
- Google Drive integration
- Excel import
- OCR and document text extraction
- Automated notifications

## Access model

| Role | Access |
| --- | --- |
| Developer / Project Owner | Full system authority, protected from deletion and deactivation |
| Manager | Views all module data, adds employees, downloads filtered reports, participates in dual approval |
| Deputy Manager | Same access as Manager |
| Operational Employee | Read-only access to their own module, except Dispatch employees can enter and update Dispatch records |

Operational employees cannot see another employee's module data. If a record links across modules, the dashboard directs the employee to the relevant module owner instead of exposing unrelated data.

Sensitive salary and restricted financial records must remain limited to authorized management and the developer.

## Technology stack

- Next.js 16 with the App Router
- React 19
- TypeScript
- Tailwind CSS
- Supabase
- PostgreSQL
- Supabase Auth
- Row Level Security
- Zod
- Lucide React
- ESLint
- npm

The project uses one modular monolithic application rather than separate microservices.

## System architecture

### Architecture diagrams

- [Overall system architecture](./public/architecture/01-overall-system.svg)
- [Petty Cash and Event Management](./public/architecture/02-petty-cash-events.svg)
- [Store and Inventory](./public/architecture/03-store.svg)
- [Maintenance](./public/architecture/04-maintenance.svg)
- [Dispatch](./public/architecture/05-dispatch.svg)
- [Finance](./public/architecture/06-finance.svg)
- [Technical and Auditorium](./public/architecture/07-technical.svg)
- [CAPPEX and Management Oversight](./public/architecture/08-cappex-management.svg)

The application uses Next.js Server Components and Server Actions:

- Server Components load module data.
- Server Actions validate and submit writes.
- Supabase enforces authentication and Row Level Security.
- PostgreSQL functions perform atomic operations where required.
- Zod validates user input in Server Actions.
- Audit logs record important old and new values.
- Shared controlled lists provide consistent departments, locations, vendors, and cost centers.
- Module folders are independent and clearly separated.

The current module structure is:

```text
src/modules/
  management/
  petty-cash/
  maintenance/
  store/
  dispatch/
  finance/
  technical/
```

Only modules that have been implemented are currently connected to dashboard routes.

## Database and migrations

Database changes are stored as ordered SQL migration files:

```text
supabase/migrations/
  0001_foundation_auth_and_staff.sql
  0002_protect_developer_profile.sql
  0003_petty_cash.sql
  0004_maintenance.sql
  0005_maintenance_work_logs.sql
  0006_store.sql
  0007_khalil_revolving_fund.sql
  0008_single_petty_cash_entry.sql
  0009_store_initial_departments.sql
  0010_store_procurement_registers.sql
  0011_dispatch_mail.sql
  0012_dispatch_register_refinements.sql
  0013_dispatch_incoming_tracking_required.sql
  0014_dispatch_tracking_unique.sql
  0015_dispatch_outgoing_receipt.sql
```

Migration rules:

- Run migrations once and in order.
- Use a new migration for future database changes.
- Do not alter an already-applied migration and assume Supabase will replay it.
- Back up the database before structural changes.
- Business records are soft-cancelled or archived rather than hard-deleted.
- Monetary values use PostgreSQL `numeric` columns.
- Dates use PostgreSQL `date` or `timestamptz` columns.

## Local setup

### Prerequisites

- Windows with PowerShell
- Node.js
- npm
- Git
- A Supabase project
- Access to the dashboard repository

PowerShell may block `npm.ps1` on some systems. This project uses `npm.cmd` for Windows compatibility:

```powershell
npm.cmd install
npm.cmd run dev
```

Open `http://localhost:3000`.

## Environment variables

Copy `.env.example` to `.env.local`:

```text
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Never commit `.env.local`, the Supabase service-role key, Google credentials, or passwords.

- `NEXT_PUBLIC_SUPABASE_URL`: Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: browser-safe public Supabase key
- `SUPABASE_SERVICE_ROLE_KEY`: privileged server-only key
- `NEXT_PUBLIC_APP_URL`: application URL

The service-role key must only be used in validated server-side administrative operations. It must never be imported into client components or exposed through `NEXT_PUBLIC_*`.

## Database setup

Run unapplied migrations in the Supabase SQL Editor, in numeric order. The current
Dispatch requires migrations `0011` through `0015` after the earlier migrations.

The first four migrations are implemented as foundational database steps. Confirm application status in [Documentation.md](./Documentation.md) before making assumptions about live Supabase deployment.

Applying a migration that only creates tables, indexes, functions, or policies normally produces `Success. No rows returned` in the Supabase SQL Editor. That message means no result set was returned and does not indicate failure.

## Available commands

Install dependencies:

```powershell
npm.cmd install
```

Start development mode:

```powershell
npm.cmd run dev
```

Run TypeScript checking:

```powershell
npm.cmd run typecheck
```

Run linting:

```powershell
npm.cmd run lint
```

Create a production build:

```powershell
npm.cmd run build
```

Run the production build:

```powershell
npm.cmd run start
```

## Google Drive storage

Google Drive is planned as document storage for original files, while Supabase stores structured record metadata and file IDs.

Planned uses include:

- Maintenance bills and invoices
- Store PR and GRN documents
- Dispatch letters and proof of delivery
- Finance invoices and utility bills
- Petty-cash receipts
- Restricted salary and payment documents
- Filtered exports and complete archive packages

For university ownership and transferability, a Google Shared Drive under an institutional account is preferred to a personal account. Drive account type, permissions, retention periods, and the official source of truth remain configuration decisions requiring university approval.

Google Drive integration is not implemented yet. When implemented, private files will be served through the backend after authorization checks rather than through public shared links.

## Security

Planned and partially implemented security controls include:

- Supabase email/password authentication
- Active-profile checks
- Role checks
- Server-side authorization
- Supabase Row Level Security
- No unrestricted business-record delete grants
- Audit logging
- Zod input validation
- Cancellation reasons for voided records
- Protected developer profile database triggers
- No service-role key in browser code
- Private dashboard pages

Remaining pre-production security work includes:

- Password reset and password-change flows
- Login rate limiting
- Secure document upload and download checks
- Security headers
- Key rotation procedures
- Tested database and document backup restoration
- Production Supabase capacity and plan review
- Deployment rollback procedures

## Data rules

- Use exact decimal database types for money.
- Never use floating-point calculations for financial totals.
- Store real dates and display them in `DD-MMM-YYYY` format.
- Use Pakistan time for date calculations and presets.
- Keep departments, cost centers, locations, categories, and statuses controlled.
- Never hard-delete business records.
- Record every important change with actor, time, old value, and new value.
- Keep creator and last-updated information on records.
- Store SAP reference numbers; do not claim direct SAP integration.
- Avoid counting one real expense twice across linked modules.

## Exports and reporting

Manager and Deputy Manager export requirements include:

- Employee-specific filtered exports
- Date-range exports
- Module-specific exports
- Reference-number filtering
- Complete archive packages
- Status, department, and employee filters
- A custom date range from a selected start date to a selected end date
- PDF downloads for employee-module records

Export functionality is not currently implemented. Management module reporting is planned after the remaining operational modules are built.

## Current status

### Implemented and validated

- Project foundation
- Authentication
- Role and profile management
- Controlled lists
- Dual-approval employee deletion
- Petty Cash module
- Maintenance cash-purchase module
- Maintenance completed-work records
- Store and inventory module
- Store migration `0006_store.sql` run successfully in Supabase
- TypeScript, ESLint, and production build validation

### Pending operational setup

- Run `0005_maintenance_work_logs.sql` in Supabase if it has not been applied
- Smoke-test Maintenance with made-up data
- Smoke-test Store with made-up data
- Confirm the Store approval stages
- Confirm complaint tracking and work assignment for Maintenance

### Not implemented yet

- Dispatch
- Finance
- Technical
- Management overview charts
- Employee exports
- Google Drive
- Password reset
- Login rate limiting
- Security headers
- Tested backup restoration
- Production deployment configuration
- Dispatcher and Technical PDF source data

## Roadmap

The confirmed build sequence is:

1. Basic foundation
2. Petty Cash and Refreshments
3. Maintenance and Cash Purchases
4. Store and Inventory
5. Dispatch
6. Finance
7. Technical
8. Management filtered exports and analytics
9. Employee self-entry
10. Google Drive document integration
11. Room booking calendar
12. Pre-production hardening

## Backup and ownership

The university owns the records and must be able to transfer them to an authorized person.

Backups must cover:

- Supabase database
- Google Drive documents
- Configuration and environment variable inventory
- Migration history
- Export archives

Database restore and document restore must be tested. A deployment rollback plan is required before production use.

The free Supabase or hosting tiers are suitable for development but must be reviewed before real operational use.

## Repository structure

```text
.
├── src/
│   ├── app/
│   ├── modules/
│   ├── server/
│   └── shared/
├── supabase/
│   └── migrations/
├── public/
├── Documentation.md
├── README.md
├── package.json
├── next.config.ts
├── tsconfig.json
└── .env.example
```

## Development conventions

- Keep every module in a dedicated folder.
- Use Server Components for server-loaded data.
- Use Server Actions for validated writes.
- Enforce authorization in both application code and Supabase RLS.
- Prefer exact decimal database values for money.
- Do not add unconfirmed fields or approval stages.
- Use made-up data for testing.
- Do not commit secrets or real records.
- Update `Documentation.md` when implementation status changes.
- Run type checking, linting, and a production build after changes.

## Important limitations

- This is a development dashboard unless deployed with production credentials and tested backups.
- Google Drive integration is documented but not implemented.
- Direct SAP integration is out of scope.
- Not every planned operational module is currently available.
- Formal approval stages for Store and some work processes remain open.
- Live migration status must be checked separately in Supabase.
- The repository's requirements and current status should be maintained in `Documentation.md`.
