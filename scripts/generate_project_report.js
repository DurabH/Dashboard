const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  Header,
  Footer,
  PageNumber,
  ImageRun,
  TableOfContents,
  PageBreak,
  ShadingType,
} = require("docx");

const root = path.resolve(__dirname, "..");
const architectureDir = path.join(root, "public", "architecture");
const tempImageDir = path.join(root, "public", "architecture", "_report_png");
const outputPath = path.join(root, "Administration_Dashboard_Project_Report.docx");

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

async function convertSvgDiagrams() {
  ensureDir(tempImageDir);
  const files = fs.readdirSync(architectureDir).filter((name) => name.endsWith(".svg"));
  const converted = [];
  for (const file of files.sort()) {
    const svgPath = path.join(architectureDir, file);
    const pngPath = path.join(tempImageDir, file.replace(/\.svg$/, ".png"));
    await sharp(fs.readFileSync(svgPath), { density: 150 })
      .png()
      .toFile(pngPath);
    converted.push({ file, pngPath });
  }
  return converted;
}

const navy = "0F2942";
const blue = "1E3A8A";
const lightBlue = "EFF6FF";
const slate = "475569";
const lightGray = "F8FAFC";
const amber = "92400E";
const white = "FFFFFF";

function heading(text, level = 1) {
  return new Paragraph({
    text,
    heading:
      level === 1
        ? HeadingLevel.HEADING_1
        : level === 2
          ? HeadingLevel.HEADING_2
          : HeadingLevel.HEADING_3,
    keepNext: true,
  });
}

function paragraph(text, options = {}) {
  return new Paragraph({
    children: [new TextRun({ text, ...options })],
    spacing: { after: 120, line: 276 },
  });
}

function bullet(text, level = 0) {
  return new Paragraph({
    text,
    bullet: { level },
    spacing: { after: 65, line: 276 },
  });
}

function table(headers, rows, widths) {
  const border = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: "CBD5E1",
  };
  const borders = { top: border, bottom: border, left: border, right: border, insideH: border, insideV: border };

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: widths,
    rows: [
      new TableRow({
        tableHeader: true,
        children: headers.map((header) =>
          new TableCell({
            borders,
            width: { size: 100 / headers.length, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, fill: navy, color: navy },
            margins: { top: 100, bottom: 100, left: 100, right: 100 },
            children: [
              new Paragraph({
                children: [new TextRun({ text: header, bold: true, color: white, size: 18 })],
              }),
            ],
          })
        ),
      }),
      ...rows.map((row, rowIndex) =>
        new TableRow({
          children: row.map((cell) =>
            new TableCell({
              borders,
              shading:
                rowIndex % 2 === 1
                  ? { type: ShadingType.CLEAR, fill: lightGray, color: lightGray }
                  : undefined,
              margins: { top: 90, bottom: 90, left: 100, right: 100 },
              children: [
                new Paragraph({
                  children: [new TextRun({ text: String(cell), size: 16, color: "334155" })],
                  spacing: { after: 0, line: 230 },
                }),
              ],
            })
          ),
        })
      ),
    ],
  });
}

function statusTable() {
  return table(
    ["Area", "Status", "Evidence"],
    [
      ["Project foundation", "Completed", "Next.js, TypeScript, Tailwind CSS, routing, app shell"],
      ["Authentication", "Completed", "Supabase Auth, cookies, login/logout, active profile checks"],
      ["Roles and staff", "Completed", "Developer, Manager, DM and Employee roles; protected developer"],
      ["Staff deletion", "Completed", "Manager/DM dual approval workflow"],
      ["Controlled lists", "Completed", "Departments, cost centers, locations and vendors"],
      ["Petty Cash", "Completed", "Given/To/Returned movements, balances and statuses"],
      ["Maintenance", "Completed", "Bills, bill items, statuses, totals and completed-work logs"],
      ["Store", "Completed", "Inventory, requests, PR, GRN, partial delivery and stock issue"],
      ["Custom date reports", "Completed", "Preset and custom date ranges"],
      ["PDF exports", "Implemented", "Authenticated per-employee route, date range and formatted tables"],
      ["Maintenance migration 0005", "Pending live action", "SQL written; must be run and smoke-tested in Supabase"],
      ["Store migration 0006", "Successfully run", "Live smoke testing remains"],
      ["Event management", "Proposed/not implemented", "Refreshment versus event entry and event KPIs"],
      ["CAPPEX", "Proposed/not implemented", "Project budgets, quarters, status and oversight"],
      ["Dispatch", "Not implemented", "Pending requirements and data entry workflow"],
      ["Finance", "Not implemented", "Pending salary and utility workflow confirmation"],
      ["Technical", "Not implemented", "Pending complaint, equipment and approval workflow"],
      ["Google Drive", "Proposed/not implemented", "University storage adapter and file metadata"],
      ["Production hardening", "Remaining", "Password reset, headers, rate limiting, backups and key rotation"],
    ],
    [3400, 2600, 5200]
  );
}

async function main() {
  const diagrams = await convertSvgDiagrams();

  const children = [];

  if (fs.existsSync(path.join(root, "public", "riphah-logo.png"))) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new ImageRun({
            data: fs.readFileSync(path.join(root, "public", "riphah-logo.png")),
            transformation: { width: 120, height: 120 },
          }),
        ],
        spacing: { after: 300 },
      })
    );
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 500, after: 180 },
      children: [
        new TextRun({
          text: "Administration Department Dashboard",
          bold: true,
          color: navy,
          size: 42,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 100 },
      children: [
        new TextRun({
          text: "Project Scope, Implementation Record and Remaining Work",
          bold: true,
          color: blue,
          size: 26,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 240, after: 80 },
      children: [
        new TextRun({ text: "Riphah International University", bold: true, size: 22 }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
      children: [new TextRun({ text: "Administration Department", size: 20, color: slate })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 240, after: 80 },
      children: [new TextRun({ text: "Project Report", bold: true, size: 18 })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [new TextRun({ text: "Prepared: 23 December 2026", size: 18, color: slate })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 900 },
      border: {
        top: { style: BorderStyle.SINGLE, size: 8, color: navy, space: 12 },
      },
      children: [
        new TextRun({
          text: "Confidential - Internal University Project Documentation",
          bold: true,
          color: amber,
          size: 16,
        }),
      ],
    }),
    new Paragraph({ children: [new PageBreak()] }),
    heading("Table of Contents", 1),
    new TableOfContents("Contents", { hyperlink: true, headingStyleRange: "1-3" }),
    new Paragraph({ children: [new PageBreak()] }),
  );

  children.push(
    heading("1. Executive Summary", 1),
    paragraph(
      "This report documents the complete approved scope, implementation progress, architecture, database design, security model, reporting features and remaining work for the Riphah International University Administration Department Dashboard."
    ),
    paragraph(
      "The project is a modular, web-based operational dashboard built around the real workflows of the Administration Department. It is not a generic task-management system or direct payroll system. SAP remains a separate external system, with approved SAP and FICO references stored in the dashboard."
    ),
    paragraph(
      "At the time of this report, the project foundation, authentication, role system, controlled lists, Petty Cash, Maintenance and Store modules have been implemented. The database foundation and first operational migrations have been connected to Supabase. Work on Dispatch, Finance, Technical, event management, CAPPEX, Google Drive and management analytics remains outstanding."
    ),
    heading("1.1 Project Status Snapshot", 2),
    statusTable(),
    heading("1.2 Important Confirmed Decisions", 2),
    bullet("Operational employees have read-only access to their own module until employee self-entry is enabled."),
    bullet("Manager and Deputy Manager have equivalent management access."),
    bullet("Employee deletion requires dual approval from Manager and Deputy Manager."),
    bullet("The Project Owner/developer account is permanently protected."),
    bullet("Business records should be cancelled or archived, not hard-deleted."),
    bullet("Money should use exact numeric database values, not floating-point values."),
    bullet("A real expense must be counted only once across linked operational modules."),
  );

  children.push(
    heading("2. Purpose, Scope and Objectives", 1),
    heading("2.1 Purpose", 2),
    paragraph(
      "The dashboard centralizes Administration Department records and replaces scattered Excel files and manual registers with searchable web records, role-based access, status tracking, audit history and management reporting."
    ),
    heading("2.2 Primary Objectives", 2),
    bullet("Simplify daily record keeping."),
    bullet("Give management a clear view of completed, pending and overdue work."),
    bullet("Keep at least two years of searchable records, subject to university policy."),
    bullet("Maintain controlled departments, locations, vendors and cost centers."),
    bullet("Support employee-specific records and exports."),
    bullet("Maintain links between requests, purchases, receipts, issues and cash."),
    bullet("Keep all original documents in controlled university storage."),
    heading("2.3 Confirmed Out-of-Scope Items", 2),
    bullet("Direct SAP integration."),
    bullet("Cross-department workload inference in the current phase."),
    bullet("Payroll-system functionality."),
    bullet("Generic task-management behavior."),
    bullet("Cross-module double counting of a single real payment."),
  );

  children.push(
    heading("3. Access Roles and Responsibilities", 1),
    table(
      ["Role", "Confirmed Access", "Responsibilities"],
      [
        ["Developer / Project Owner", "Full system authority", "Configuration, account protection, technical administration and data setup"],
        ["Manager", "Views all modules; employee exports; add employees", "Oversight and dual approval for employee deletion"],
        ["Deputy Manager", "Same access as Manager", "Oversight, reporting and dual approval for employee deletion"],
        ["Operational Employee", "Read-only own module by default", "View, later enter or perform self-entry according to role configuration"],
      ],
      [2600, 5200, 3400]
    ),
    heading("3.1 Staff and Module Ownership", 2),
    table(
      ["Employee", "Module", "Primary Workflow"],
      [
        ["Shakeel Ahmed", "Store & Inventory", "Requests, stock checks, PR, GRN, inventory and issue"],
        ["Abdul Rehman", "Dispatch & Mail", "Incoming/outgoing letters and parcels"],
        ["Adnan Majeed", "Finance", "Invoices, FICO/SAP references, utilities and salaries"],
        ["Khalil Ahmed", "Petty Cash", "Cash, refreshments, worker coordination and events"],
        ["Farooq ur Rasheed", "Technical", "CCTV, projectors, sound, fiber and event technical support"],
        ["Ehsan ul Haq Qureshi", "Maintenance", "Maintenance purchases and completed-work records"],
      ],
      [3000, 3000, 5200]
    ),
  );

  children.push(
    heading("4. System Architecture", 1),
    paragraph(
      "The system follows a modular monolithic architecture. There are no separate microservices. A Next.js application provides server rendering, routing, authorization checks and user actions, while Supabase provides PostgreSQL storage, authentication and Row Level Security."
    ),
  );

  const overall = diagrams.find((item) => item.file === "01-overall-system.svg");
  if (overall) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new ImageRun({
            data: fs.readFileSync(overall.pngPath),
            transformation: { width: 520, height: 293 },
          }),
        ],
        spacing: { before: 100, after: 80 },
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: "Figure 1 - Overall system architecture", italics: true, color: slate })],
        spacing: { after: 180 },
      })
    );
  }

  children.push(
    heading("4.1 Frontend Architecture", 2),
    bullet("Next.js App Router for pages and layouts."),
    bullet("React and TypeScript for UI state and data binding."),
    bullet("Tailwind CSS for responsive dashboard styling."),
    bullet("App Shell for fixed sidebar, top filter bar and independent page scrolling."),
    bullet("Dashboard context for role, date preset, custom range and search state."),
    bullet("Client components for interactive forms, filters and export controls."),
    heading("4.2 Backend Architecture", 2),
    bullet("Next.js Server Components for authenticated page loading."),
    bullet("Next.js Server Actions for validated writes."),
    bullet("Supabase server client for authenticated database operations."),
    bullet("PostgreSQL security-definer RPC functions for atomic Store and Maintenance operations."),
    bullet("Server-side permission checks and Supabase Row Level Security."),
    bullet("API route for authenticated PDF report streaming."),
    heading("4.3 Database Architecture", 2),
    bullet("PostgreSQL through Supabase."),
    bullet("Ordered SQL migrations."),
    bullet("Numeric monetary columns."),
    bullet("Date and timestamp columns."),
    bullet("Foreign keys with restrict delete behavior."),
    bullet("Indexes for dates, status, departments, vendors and foreign keys."),
    bullet("Generated values and sequential reference numbers."),
    bullet("No DELETE grants for business records."),
  );

  children.push(
    heading("5. Database and Migration Record", 1),
    table(
      ["Migration", "Status", "Database Changes"],
      [
        ["0001 Foundation", "Applied", "Modules, profiles, audit logs, departments, cost centers, locations and vendors"],
        ["0002 Developer Protection", "Applied", "Database protection against developer deletion, deactivation and demotion"],
        ["0003 Petty Cash", "Confirmed applied", "Petty-cash entries, movements, references and RLS"],
        ["0004 Maintenance", "Applied", "Maintenance bill headers, item lines, totals and status policies"],
        ["0005 Maintenance Work Logs", "Written; pending run", "Free-of-cost completed-work log table and RLS"],
        ["0006 Store", "Successfully run", "Inventory, requests, PR, GRN, stock issues and atomic RPC functions"],
      ],
      [3000, 2800, 5400]
    ),
    heading("5.1 Migration Management", 2),
    paragraph(
      "Future database changes must be delivered as new ordered migration files. Already-applied migrations should not be silently edited and assumed to be re-executed. Structural changes should be backed up and tested before production."
    ),
  );

  const diagramsByTitle = [
    ["02-petty-cash-events.svg", "6. Khalil Ahmed - Petty Cash and Event Management", "Figure 2"],
    ["03-store.svg", "7. Shakeel Ahmed - Store and Inventory", "Figure 3"],
    ["04-maintenance.svg", "8. Ehsan ul Haq Qureshi - Maintenance", "Figure 4"],
    ["05-dispatch.svg", "9. Abdul Rehman - Dispatch", "Figure 5"],
    ["06-finance.svg", "10. Adnan Majeed - Finance", "Figure 6"],
    ["07-technical.svg", "11. Farooq ur Rasheed - Technical", "Figure 7"],
    ["08-cappex-management.svg", "12. CAPPEX and Management Oversight", "Figure 8"],
  ];

  for (const [filename, title, figure] of diagramsByTitle) {
    children.push(
      heading(title, 1),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new ImageRun({
            data: fs.readFileSync(path.join(tempImageDir, filename.replace(/\.svg$/, ".png"))),
            transformation: { width: 520, height: 293 },
          }),
        ],
        spacing: { before: 100, after: 80 },
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: `${figure} - ${title.split(". ")[1]}`, italics: true, color: slate })],
        spacing: { after: 180 },
      })
    );
  }

  children.push(
    heading("6.1 Petty Cash - Implemented Records", 2),
    bullet("Given, to, purpose, category and optional department/vendor."),
    bullet("Billed and returned movements are recorded separately."),
    bullet("PKR and USD are supported."),
    bullet("Unbilled, settled, handed-to-Finance and cancelled states."),
    bullet("Exact balance calculations on the server."),
    heading("6.2 Event Management - Proposed Extension", 2),
    bullet("Choose Daily Refreshment or Event Management."),
    bullet("Record event name, date, location, department and responsible team."),
    bullet("Record arrangements, vendors, workers, cash, bills and returned cash."),
    bullet("Show events today, this month, completed, upcoming and overdue."),
    bullet("Use event status for pending, in progress, completed, overdue or cancelled."),
  );

  children.push(
    heading("7.1 Store - Implemented Records", 2),
    bullet("Inventory item name, category, unit, on-hand quantity and reorder level."),
    bullet("Department item requests with linked inventory and requested quantities."),
    bullet("PR demand date, department, cost center, GL, PR number and procurement return date."),
    bullet("GRN invoice date, department, GRN type, GRN number, PO number and amount."),
    bullet("Partial GRN receipts supported as separate received quantities."),
    bullet("Stock issue records linked to departments and requests."),
    bullet("Insufficient stock is rejected by an atomic PostgreSQL RPC."),
  );

  children.push(
    heading("8.1 Maintenance - Implemented Records", 2),
    bullet("Bill date, bill number, supplier, purchase type and payment mode."),
    bullet("Multiple line items with description, category, location, quantity, unit and rate."),
    bullet("Generated exact line amount and tax total."),
    bullet("Paid, pending and partially paid statuses."),
    bullet("Cancellation with mandatory reason."),
    bullet("Completed work log with date, trade, work details, location, workers and remarks."),
    heading("8.2 Payment Duplication Rule", 2),
    paragraph(
      "Maintenance and Technical records describe operational work and should not be used as a second financial expense. Khalil should remain the official cash/petty-cash owner for cash issued and returned. Finance should retain official invoice, FICO or SAP references where an invoice or formal payment exists."
    ),
  );

  children.push(
    heading("9. Dispatch - Remaining Module", 2),
    table(
      ["Workflow Area", "Required Fields", "Open Decisions"],
      [
        ["Incoming", "Tracking/date, from, to, department, subject, signature", "Proof-of-delivery fields and status"],
        ["Outgoing", "Tracking/date, to, city, from, subject, department, receiver", "Courier payment, delivery status and optional tracking"],
        ["Department Summary", "Department and outgoing volume", "Summary period and KPI definition"],
      ],
      [3000, 5200, 3000]
    ),
  );

  children.push(
    heading("10. Finance - Remaining Module", 2),
    bullet("Direct invoices and FICO/SAP references."),
    bullet("Utilities and salary records."),
    bullet("Department and cost-center routing."),
    bullet("Audit/FMSD review stages."),
    bullet("Payment date and evidence."),
    bullet("Restricted payee and salary visibility."),
    paragraph("Exact salary workflow, utility workflow and payment evidence requirements remain open."),
  );

  children.push(
    heading("11. Technical - Remaining Module", 2),
    bullet("Date, work category, work performed and work type."),
    bullet("Status and priority."),
    bullet("Event name and location."),
    bullet("CCTV, projectors, remotes, sound, fiber and electrical work."),
    bullet("Complaint intake, equipment inventory and repair history remain open."),
  );

  children.push(
    heading("12.1 CAPPEX - Proposed Module", 2),
    paragraph(
      "CAPPEX is a capital-project portfolio used by the Manager and Deputy Manager for high-budget projects such as furniture procurement. It should include the complete project, approved budget, timeline, actual spend and remaining budget."
    ),
    table(
      ["Information", "Suggested Fields"],
      [
        ["Project", "Project name, description, department and responsible manager/DM"],
        ["Finance", "Approved budget, actual expenditure and remaining budget"],
        ["Timeline", "Approval date, start date, quarter and planned completion date"],
        ["Status", "Upcoming, Approved, In Progress, Completed, Overdue, On Hold or Cancelled"],
        ["Evidence", "Supporting documents, linked purchases and final approval"],
        ["Reporting", "Quarterly totals, overdue counts and budget utilization"],
      ],
      [3500, 7700]
    ),
  );

  children.push(
    heading("13. Dashboard UI and Reporting", 1),
    heading("13.1 Implemented UI", 2),
    bullet("Fixed desktop sidebar and fixed top bar."),
    bullet("Independent main-content scrolling."),
    bullet("White Riphah logo badge in the sidebar."),
    bullet("Riphah favicon and browser metadata."),
    bullet("Developer View title for Project Owner."),
    bullet("Today as the default date preset."),
    bullet("Search and date preset controls."),
    bullet("Custom from/to date range."),
    bullet("Per-module export date fields."),
    bullet("PDF export route with formatted tables."),
    bullet("Maintenance PDF bills include linked item details in the same bill table."),
    heading("13.2 PDF Report Features", 2),
    bullet("University heading and report title."),
    bullet("Employee name and date range."),
    bullet("Structured grid tables."),
    bullet("Maintenance bill totals and item details."),
    bullet("Store requests, PR, GRN and issue sections."),
    bullet("Petty Cash record tables."),
    bullet("Placeholder table for not-yet-implemented modules."),
  );

  children.push(
    heading("14. Security and Access Control", 1),
    bullet("Supabase email/password authentication."),
    bullet("Server-side active-profile verification."),
    bullet("Role-based module access."),
    bullet("Supabase Row Level Security."),
    bullet("Protected developer profile database triggers."),
    bullet("No hard-delete grant for business records."),
    bullet("Audit logs for important changes."),
    bullet("Zod input validation."),
    bullet("Service-role key server-only."),
    heading("14.1 Remaining Security Work", 2),
    bullet("Password reset and password-change flows."),
    bullet("Login rate limiting."),
    bullet("Security headers."),
    bullet("Private document upload/download checks."),
    bullet("Key rotation procedures."),
    bullet("Production backup and restore testing."),
  );

  children.push(
    heading("15. Data Integrity and Duplicate-Payment Rules", 1),
    table(
      ["Record Type", "Official Owner", "Do Not Also Count As"],
      [
        ["Cash given/returned", "Khalil", "Invoice paid by Finance"],
        ["Maintenance operational work", "Ehsan", "A second expense/payment"],
        ["Maintenance purchase bill", "Ehsan and Finance reference", "Petty-cash expense plus bill expense unless explicitly linked and not duplicated"],
        ["Store purchase and GRN", "Shakeel / Procurement / Finance", "Multiple project records for the same purchase"],
        ["CAPPEX project", "Manager/DM", "Separate cash or invoice for every purchase without project linkage"],
        ["Official invoice/SAP/FICO", "Adnan / Finance", "Another module's informal cash record"],
      ],
      [3300, 3900, 4000]
    ),
  );

  children.push(
    heading("16. Google Drive and Document Management", 1),
    paragraph(
      "Google Drive is proposed as document storage for original bills, invoices, GRNs, letters, parcel proof, export archives and restricted records. Supabase should hold record metadata and Google Drive file IDs."
    ),
    bullet("University Shared Drive preferred."),
    bullet("Private access enforced through the application."),
    bullet("No public file links."),
    bullet("Backups must cover database and documents."),
    bullet("University approval remains open for account type and retention policy."),
  );

  children.push(
    heading("17. Validation and Quality Record", 1),
    table(
      ["Validation", "Result"],
      [
        ["TypeScript typecheck", "Passed"],
        ["ESLint", "Passed"],
        ["Next.js production build", "Passed"],
        ["Supabase migration 0006", "Successfully executed in SQL Editor"],
        ["Maintenance migration 0005", "Written; live application run and smoke-test pending"],
        ["PDF route build", "Documented route and formatted-table implementation"],
        ["Live browser filter/PDF testing", "Requires developer smoke test with made-up data"],
      ],
      [5200, 6000]
    ),
  );

  children.push(
    heading("18. Remaining Work and Prioritized Roadmap", 1),
    heading("18.1 Immediate Administrative Actions", 2),
    table(
      ["Priority", "Action", "Reason"],
      [
        ["1", "Run and smoke-test migration 0005", "Completed-work logs cannot be used until migration is live"],
        ["2", "Smoke-test migration 0006", "Verify inventory, PR, GRN, issue and partial-delivery flows"],
        ["3", "Confirm Khalil event fields", "Add daily refreshment versus event-management behavior"],
        ["4", "Confirm Finance and payment-source rules", "Prevent duplicate reporting and determine official records"],
        ["5", "Confirm CAPPEX fields and quarters", "Build project budgets, status and overdue behavior"],
      ],
      [1800, 4600, 4800]
    ),
    heading("18.2 Remaining Module Development", 2),
    bullet("Dispatch: incoming and outgoing mail, courier status and proof."),
    bullet("Finance: direct invoices, utilities, salaries and FICO/SAP handling."),
    bullet("Technical: complaint, equipment, repair, event support and budget workflow."),
    bullet("Khalil: event-management details and event KPIs."),
    bullet("CAPPEX: project lifecycle and budget management."),
    heading("18.3 Management Reporting", 2),
    bullet("Correct Spend This Month calculation using official payments."),
    bullet("Pending, overdue and work-completed indicators."),
    bullet("Trend charts and category breakdowns."),
    bullet("Employee-specific filtered exports."),
    bullet("Complete archive packages."),
    heading("18.4 Production Hardening", 2),
    bullet("Password reset and change-password flow."),
    bullet("Login rate limiting."),
    bullet("Security headers."),
    bullet("Google Drive private document integration."),
    bullet("Tested database/document restoration."),
    bullet("Production Supabase plan and key rotation."),
    bullet("Deployment rollback plan."),
  );

  children.push(
    heading("19. Open Questions and Decisions Required", 1),
    table(
      ["Topic", "Decision Needed"],
      [
        ["Maintenance complaints", "Complaint intake, work assignment and approval fields"],
        ["Store approvals", "Whether formal PR/GRN approval stages are required"],
        ["Event records", "Required event fields, status and event team structure"],
        ["CAPPEX", "Required project fields, finance approval steps and reporting periods"],
        ["Khalil limits", "Partial returns and lost receipt handling"],
        ["Finance salaries", "Salary fields, restricted visibility and payment evidence"],
        ["Finance utilities", "Utility workflow and official payment status"],
        ["Google Drive", "University account type, Shared Drive permission and retention"],
        ["Official record", "Which source is authoritative when SAP, Excel and dashboard disagree"],
        ["Old data", "Whether old Excel data should be imported or a cut-off date used"],
      ],
      [3800, 7400]
    ),
  );

  children.push(
    heading("20. Handover and Future Developer Guidance", 1),
    paragraph(
      "The next developer should begin with Documentation.md and README.md, inspect the ordered migrations, confirm the live migration state in Supabase, and run typecheck, lint and build before extending a module."
    ),
    bullet("Do not edit an already-applied migration and assume Supabase will reapply it."),
    bullet("Create a new migration for future database changes."),
    bullet("Preserve RLS and server-side authorization."),
    bullet("Use numeric values for money."),
    bullet("Keep operational work evidence separate from official payments."),
    bullet("Do not add unconfirmed fields or approval stages."),
    bullet("Use made-up data for testing."),
    bullet("Never commit secrets or real records."),
    bullet("Update Documentation.md and this report after major approvals or implementation milestones."),
  );

  children.push(
    heading("Appendix A - Technology Inventory", 1),
    table(
      ["Component", "Technology"],
      [
        ["Framework", "Next.js 16, App Router"],
        ["UI", "React 19, TypeScript, Tailwind CSS"],
        ["Database/Auth", "Supabase PostgreSQL and Auth"],
        ["Validation", "Zod"],
        ["PDF", "jsPDF and jsPDF-AutoTable"],
        ["Icons", "Lucide React"],
        ["Styling utilities", "clsx and tailwind-merge"],
        ["Quality", "TypeScript, ESLint, Next.js production build"],
        ["Source control", "Git/GitHub private repository"],
      ],
      [3800, 7400]
    ),
    heading("Appendix B - Repository Structure", 1),
    table(
      ["Path", "Purpose"],
      [
        ["src/app", "Routes, layouts and API report endpoint"],
        ["src/modules", "Module schemas, queries, actions and components"],
        ["src/server", "Authentication, Supabase and audit helpers"],
        ["src/shared", "Roles, formatting, app shell and dashboard context"],
        ["supabase/migrations", "Ordered database migration files"],
        ["public/architecture", "System and module architecture diagrams"],
        ["Documentation.md", "Confirmed requirements and current status"],
        ["README.md", "Developer setup and project overview"],
      ],
      [4000, 7200]
    ),
  );

  const doc = new Document({
    creator: "Administration Dashboard Development Team",
    title: "Administration Department Dashboard - Project Report",
    subject: "Scope, implementation status, architecture and remaining work",
    description: "Professional technical project report for Riphah International University",
    styles: {
      default: {
        document: {
          run: { font: "Aptos", size: 20, color: "334155" },
          paragraph: { spacing: { line: 276, after: 120 } },
        },
      },
      paragraphStyles: [
        {
          id: "Heading1",
          name: "Heading 1",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { font: "Aptos Display", size: 32, bold: true, color: navy },
          paragraph: { spacing: { before: 300, after: 180, keepNext: true } },
        },
        {
          id: "Heading2",
          name: "Heading 2",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { font: "Aptos Display", size: 26, bold: true, color: blue },
          paragraph: { spacing: { before: 220, after: 120, keepNext: true } },
        },
        {
          id: "Heading3",
          name: "Heading 3",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { font: "Aptos", size: 22, bold: true, color: slate },
          paragraph: { spacing: { before: 180, after: 100, keepNext: true } },
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, bottom: 720, left: 720, right: 720 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: "Riphah International University | Administration Dashboard",
                    color: slate,
                    size: 16,
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: "Confidential - Internal Project Documentation  |  Page ", size: 16, color: slate }),
                  PageNumber.CURRENT,
                  new TextRun({ text: " of ", size: 16, color: slate }),
                  PageNumber.TOTAL_PAGES,
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  fs.writeFileSync(outputPath, buffer);
  console.log(outputPath);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
