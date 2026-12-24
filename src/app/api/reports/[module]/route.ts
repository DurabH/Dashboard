import { NextRequest, NextResponse } from "next/server";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { getActiveProfile } from "@/server/auth/guards";
import { canExportEmployeeReports, MODULE_DEFINITIONS, type ModuleKey } from "@/shared/types/roles";
import { getRevolvingFundData } from "@/modules/petty-cash/revolving-fund-queries";
import {
  REVOLVING_FUND_EXPENSE_CATEGORIES,
  REVOLVING_FUND_REPORT_STATUS_LABELS,
} from "@/modules/petty-cash/revolving-fund-schema";
import { getMaintenanceData } from "@/modules/maintenance/queries";
import { getStoreData } from "@/modules/store/queries";

const MODULE_KEYS: ModuleKey[] = [
  "store",
  "dispatch",
  "finance",
  "petty-cash",
  "technical",
  "maintenance",
];

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ module: string }> }
) {
  const actor = await getActiveProfile();
  if (!actor || !canExportEmployeeReports(actor.role)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const { module } = await context.params;
  if (!MODULE_KEYS.includes(module as ModuleKey)) {
    return NextResponse.json({ error: "Invalid module" }, { status: 400 });
  }

  const moduleKey = module as ModuleKey;
  const from = request.nextUrl.searchParams.get("from") ?? "";
  const to = request.nextUrl.searchParams.get("to") ?? "";
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(to) ||
    from > to
  ) {
    return NextResponse.json({ error: "Invalid date range" }, { status: 400 });
  }

  const definition = MODULE_DEFINITIONS[moduleKey];
  const pdf = new jsPDF({
    orientation: moduleKey === "petty-cash" ? "landscape" : "portrait",
    unit: "mm",
    format: "a4",
  });
  let startY = 49;

  pdf.setProperties({
    title: `${definition.title} Report`,
    subject: `Date range ${from} to ${to}`,
    author: "Riphah International University",
  });

  const drawReportHeader = (pdfInstance: jsPDF) => {
    pdfInstance.setFont("helvetica", "bold");
    pdfInstance.setFontSize(16);
    pdfInstance.setTextColor(15, 41, 66);
    pdfInstance.text("Riphah International University", 14, 16);
    pdfInstance.setFontSize(12);
    pdfInstance.text(`${definition.title} Report`, 14, 24);
    pdfInstance.setFont("helvetica", "normal");
    pdfInstance.setFontSize(9);
    pdfInstance.setTextColor(71, 85, 105);
    pdfInstance.text(`Employee: ${definition.staffName}`, 14, 31);
    pdfInstance.text(`Date range: ${from} to ${to}`, 14, 37);
    pdfInstance.setDrawColor(203, 213, 225);
    pdfInstance.line(
      14,
      41,
      pdfInstance.internal.pageSize.getWidth() - 14,
      41
    );
  };

  drawReportHeader(pdf);

  const drawSection = (title: string) => {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(15, 41, 66);
    pdf.text(title, 14, startY);
    startY += 6;
  };

  const tableTheme = {
    theme: "grid" as const,
    styles: {
      font: "helvetica",
      fontSize: 8,
      textColor: [51, 65, 85] as [number, number, number],
      lineColor: [203, 213, 225] as [number, number, number],
      lineWidth: 0.1,
      cellPadding: 2,
      valign: "top" as const,
    },
    headStyles: {
      fillColor: [15, 41, 66] as [number, number, number],
      textColor: [255, 255, 255] as [number, number, number],
      fontStyle: "bold" as const,
      lineWidth: 0.1,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252] as [number, number, number],
    },
    margin: { left: 14, right: 14, top: 49 },
    didDrawPage: () => {
      if (pdf.getNumberOfPages() > 1) drawReportHeader(pdf);
    },
  };

  if (moduleKey === "petty-cash") {
    const data = await getRevolvingFundData();
    if (data.error) {
      return NextResponse.json({ error: data.error }, { status: 500 });
    }

    const rows = data.reports
      .filter((report) => report.status !== "cancelled")
      .flatMap((report) =>
        report.expenses
          .filter((expense) => expense.expenseDate >= from && expense.expenseDate <= to)
          .map((expense) => ({
            reportReference: `${report.referenceNo}\n${REVOLVING_FUND_REPORT_STATUS_LABELS[report.status]}`,
            expenseDate: expense.expenseDate,
            category:
              REVOLVING_FUND_EXPENSE_CATEGORIES.find(
                (category) => category.value === expense.category
              )?.label ?? expense.category,
            description: expense.description,
            vendorReference: [
              expense.vendorName,
              expense.receiptReference,
            ].filter(Boolean).join("\n") || "-",
            amount: expense.amount,
          }))
      )
      .sort((a, b) => a.expenseDate.localeCompare(b.expenseDate));
    const totalCents = rows.reduce(
      (total, row) => total + Math.round(row.amount * 100),
      0
    );

    drawSection(`Khalil Petty Cash Expenses (${rows.length})`);
    autoTable(pdf, {
      ...tableTheme,
      startY,
      head: [[
        "Expense Date",
        "Report Ref / Status",
        "Category",
        "Expense Details",
        "Vendor / Receipt Reference",
        "Amount (PKR)",
      ]],
      body: rows.length
        ? rows.map((row) => [
            row.expenseDate,
            row.reportReference,
            row.category,
            row.description,
            row.vendorReference,
            `PKR ${row.amount.toFixed(2)}`,
          ])
        : [["-", "-", "-", "No petty cash entries in this date range.", "-", "-"]],
      foot: [[
        {
          content: "Total Expenses",
          colSpan: 5,
          styles: { halign: "right", fontStyle: "bold" },
        },
        {
          content: `PKR ${(totalCents / 100).toFixed(2)}`,
          styles: { fontStyle: "bold" },
        },
      ]],
      columnStyles: {
        0: { cellWidth: 25 },
        1: { cellWidth: 42 },
        2: { cellWidth: 29 },
        3: { cellWidth: 92 },
        4: { cellWidth: 53 },
        5: { cellWidth: 28, halign: "right" },
      },
    });
    startY = (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY
      ? (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable!.finalY + 10
      : startY + 10;
  } else if (moduleKey === "maintenance") {
    const data = await getMaintenanceData();
    const bills = data.bills.filter(
      (row) => row.billDate >= from && row.billDate <= to
    );
    const workLogs = data.workLogs.filter(
      (row) => row.workDate >= from && row.workDate <= to
    );
    drawSection(`Maintenance Bills (${bills.length})`);
    autoTable(pdf, {
      ...tableTheme,
      startY,
      head: [
        [
          "Date",
          "Bill No.",
          "Supplier",
          "Purchased By",
          "Status",
          "Bill Item Details",
          "Amount",
        ],
      ],
      body: bills.map((row) => [
        row.billDate,
        row.billNumber ?? "-",
        row.supplier,
        row.purchasedBy,
        row.status,
        row.items.length
          ? row.items
              .map(
                (item, index) =>
                  `${index + 1}. ${item.description}\n` +
                  `Category: ${item.category}\n` +
                  `Location: ${item.locationName ?? "-"}\n` +
                  `Qty: ${item.quantity} ${item.unit}\n` +
                  `Rate: PKR ${item.rate.toFixed(2)} | Amount: PKR ${item.amount.toFixed(2)}`
              )
              .join("\n")
          : "-",
        `PKR ${row.total.toFixed(2)}`,
      ]),
      foot: bills.length
        ? [[
            { content: "Active Bills Total", colSpan: 6, styles: { halign: "right", fontStyle: "bold" } },
            {
              content: `PKR ${bills
                .filter((row) => row.status !== "cancelled")
                .reduce((sum, row) => sum + row.total, 0)
                .toFixed(2)}`,
              styles: { fontStyle: "bold" },
            },
          ]]
        : undefined,
      columnStyles: {
        0: { cellWidth: 16 },
        1: { cellWidth: 20 },
        2: { cellWidth: 25 },
        3: { cellWidth: 22 },
        4: { cellWidth: 20 },
        5: { cellWidth: 60 },
        6: { cellWidth: 19, halign: "right" },
      },
    });
    startY = (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY
      ? (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable!.finalY + 10
      : startY + 10;

    drawSection(`Completed Work Logs (${workLogs.length})`);
    autoTable(pdf, {
      ...tableTheme,
      startY,
      head: [["Date", "Trade", "Work Completed", "Location", "Workers", "Remarks"]],
      body: workLogs.map((row) => [
        row.workDate,
        row.trade,
        row.workDetails,
        row.locationName ?? "-",
        row.workerNames ?? "-",
        row.remarks ?? "-",
      ]),
    });
  } else if (moduleKey === "store") {
    const data = await getStoreData();
    const requests = data.requests.filter(
      (row) => row.requestDate >= from && row.requestDate <= to
    );
    const prs = data.prs.filter(
      (row) => row.demandReceivedDate >= from && row.demandReceivedDate <= to
    );
    const grns = data.grns.filter(
      (row) => row.invoiceReceivedDate >= from && row.invoiceReceivedDate <= to
    );
    const issues = data.issues.filter(
      (row) => row.issueDate >= from && row.issueDate <= to
    );

    drawSection(`Item Requests (${requests.length})`);
    autoTable(pdf, {
      ...tableTheme,
      startY,
      head: [["Date", "Reference", "Department", "Requested By", "Status"]],
      body: requests.map((row) => [
        row.requestDate,
        row.referenceNo,
        row.departmentName ?? "-",
        row.requestedBy,
        row.status,
      ]),
    });
    startY = (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY
      ? (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable!.finalY + 10
      : startY + 10;

    drawSection(`Purchase Requisitions (${prs.length})`);
    autoTable(pdf, {
      ...tableTheme,
      startY,
      head: [["Date", "Reference", "Department", "PR Number", "Amount", "Status"]],
      body: prs.map((row) => [
        row.demandReceivedDate,
        row.referenceNo,
        row.departmentName ?? "-",
        row.prNumber ?? "-",
        `PKR ${row.amount.toFixed(2)}`,
        row.status,
      ]),
    });
    startY = (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY
      ? (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable!.finalY + 10
      : startY + 10;

    drawSection(`Goods Received Notes (${grns.length})`);
    autoTable(pdf, {
      ...tableTheme,
      startY,
      head: [["Date", "Reference", "Department", "GRN Number", "PO Number", "Amount", "Status"]],
      body: grns.map((row) => [
        row.invoiceReceivedDate,
        row.referenceNo,
        row.departmentName ?? "-",
        row.grnNumber ?? "-",
        row.poNumber ?? "-",
        `PKR ${row.amount.toFixed(2)}`,
        row.status,
      ]),
    });
    startY = (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY
      ? (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable!.finalY + 10
      : startY + 10;

    drawSection(`Stock Issues (${issues.length})`);
    autoTable(pdf, {
      ...tableTheme,
      startY,
      head: [["Date", "Reference", "Department", "Issued To", "Item Lines", "Remarks"]],
      body: issues.map((row) => [
        row.issueDate,
        row.referenceNo,
        row.departmentName ?? "-",
        row.issuedTo,
        String(row.quantityCount),
        row.remarks ?? "-",
      ]),
    });
  } else {
    drawSection("Module Status");
    autoTable(pdf, {
      ...tableTheme,
      startY,
      head: [["Module", "Employee", "Report Status"]],
      body: [[
        definition.title,
        definition.staffName,
        "Not implemented; no operational records available",
      ]],
    });
  }

  const pdfBytes = pdf.output("arraybuffer") as ArrayBuffer;
  const filename = `${moduleKey}-${from}-to-${to}.pdf`;
  return new NextResponse(pdfBytes, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
