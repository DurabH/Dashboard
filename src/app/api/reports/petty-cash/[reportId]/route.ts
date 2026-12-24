import { zipSync, strToU8 } from "fflate";
import { NextRequest, NextResponse } from "next/server";
import { getActiveProfile } from "@/server/auth/guards";
import { canViewAllModules } from "@/shared/types/roles";
import { getRevolvingFundData } from "@/modules/petty-cash/revolving-fund-queries";
import { REVOLVING_FUND_REPORT_STATUS_LABELS } from "@/modules/petty-cash/revolving-fund-schema";

function xmlEscape(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function stringCell(reference: string, value: string, style?: number): string {
  const styleAttribute = style === undefined ? "" : ` s="${style}"`;
  return `<c r="${reference}" t="inlineStr"${styleAttribute}><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
}

function numberCell(reference: string, value: number, style?: number): string {
  const styleAttribute = style === undefined ? "" : ` s="${style}"`;
  return `<c r="${reference}"${styleAttribute}><v>${value.toFixed(2)}</v></c>`;
}

function worksheetRow(
  rowNumber: number,
  values: Array<string | number>,
  styles: Array<number | undefined> = []
): string {
  const columns = ["A", "B", "C", "D", "E", "F"];
  const cells = values
    .map((value, index) => {
      const reference = `${columns[index]}${rowNumber}`;
      const style = styles[index];
      return typeof value === "number"
        ? numberCell(reference, value, style)
        : stringCell(reference, value, style);
    })
    .join("");
  return `<row r="${rowNumber}">${cells}</row>`;
}

function buildWorkbook(report: {
  referenceNo: string;
  reportDate: string;
  status: string;
  total: number;
  expenses: Array<{
    expenseDate: string;
    category: string;
    description: string;
    vendorName: string | null;
    receiptReference: string | null;
    amount: number;
  }>;
}): Uint8Array {
  const rows = [
    worksheetRow(1, ["Riphah Administration Department"], [1]),
    worksheetRow(2, ["Khalil Ahmed - Revolving Refreshments Fund Expense Report"], [1]),
    '<row r="3"></row>',
    worksheetRow(4, [
      "Report reference",
      report.referenceNo,
      "Report date",
      report.reportDate,
    ]),
    worksheetRow(5, [
      "Status",
      REVOLVING_FUND_REPORT_STATUS_LABELS[
        report.status as keyof typeof REVOLVING_FUND_REPORT_STATUS_LABELS
      ],
    ]),
    worksheetRow(
      6,
      [
        "Expense date",
        "Category",
        "Details",
        "Vendor",
        "Receipt / reference",
        "Amount (PKR)",
      ],
      [2, 2, 2, 2, 2, 2]
    ),
  ];

  for (let index = 0; index < report.expenses.length; index += 1) {
    const expense = report.expenses[index];
    const rowNumber = index + 7;
    const category =
      expense.category === "daily_supplies"
        ? "Daily supplies"
        : expense.category === "refreshments"
          ? "Refreshments"
          : "Other";
    rows.push(
      worksheetRow(rowNumber, [
        expense.expenseDate,
        category,
        expense.description,
        expense.vendorName ?? "",
        expense.receiptReference ?? "",
        expense.amount,
      ], [undefined, undefined, undefined, undefined, undefined, 3])
    );
  }

  const totalRow = report.expenses.length + 7;
  rows.push(
    worksheetRow(totalRow, ["", "", "", "", "Total claimed", report.total], [
      undefined,
      undefined,
      undefined,
      undefined,
      1,
      3,
    ])
  );

  const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:F${totalRow}"/>
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="6" topLeftCell="A7" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A7" sqref="A7"/></sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="15"/>
  <cols>
    <col min="1" max="1" width="16" customWidth="1"/>
    <col min="2" max="2" width="20" customWidth="1"/>
    <col min="3" max="3" width="42" customWidth="1"/>
    <col min="4" max="4" width="28" customWidth="1"/>
    <col min="5" max="5" width="26" customWidth="1"/>
    <col min="6" max="6" width="18" customWidth="1"/>
  </cols>
  <sheetData>${rows.join("")}</sheetData>
  <autoFilter ref="A6:F${totalRow - 1}"/>
  <mergeCells count="2"><mergeCell ref="A1:F1"/><mergeCell ref="A2:F2"/></mergeCells>
</worksheet>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts>
  <fonts count="3">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="16"/><color rgb="FF0F2942"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F2942"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  return zipSync({
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="Expense Report" sheetId="1" r:id="rId1"/></sheets>
</workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`),
    "xl/worksheets/sheet1.xml": strToU8(worksheetXml),
    "xl/styles.xml": strToU8(stylesXml),
  });
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ reportId: string }> }
) {
  const actor = await getActiveProfile();
  const canAccess =
    actor &&
    (canViewAllModules(actor.role) || actor.assignedModule === "petty-cash");
  if (!canAccess) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const { reportId } = await context.params;
  const data = await getRevolvingFundData();
  if (data.error) {
    return NextResponse.json({ error: data.error }, { status: 500 });
  }

  const report = data.reports.find((item) => item.id === reportId);
  if (!report || report.status === "cancelled") {
    return NextResponse.json({ error: "Petty Cash report not found" }, { status: 404 });
  }

  const bytes = buildWorkbook(report);
  const filename = `${report.referenceNo}-expenses.xlsx`;
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
