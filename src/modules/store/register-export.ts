import { strToU8, zipSync } from "fflate";

export interface StoreExportFormula {
  formula: string;
  result: number;
}

export type StoreExportCell = string | number | null | StoreExportFormula;

export interface StoreRegisterWorkbookInput {
  sheetName: string;
  headers: string[];
  rows: StoreExportCell[][];
  dateColumns: number[];
  amountColumns: number[];
  title?: string;
  footerRows?: StoreExportCell[][];
  footerSummaryRows?: number;
  columnWidthOverrides?: Record<number, number>;
  fitToPage?: boolean;
  wrapText?: boolean;
}

export interface StoreWorkbookSheetInput {
  sheetName: string;
  title: string;
  headers: string[];
  rows: StoreExportCell[][];
  dateColumns?: number[];
  amountColumns?: number[];
  footerRows?: StoreExportCell[][];
  footerSummaryRows?: number;
  columnWidthOverrides?: Record<number, number>;
  fitToPage?: boolean;
  wrapText?: boolean;
}

function xmlEscape(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function columnName(index: number): string {
  let value = index + 1;
  let name = "";

  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }

  return name;
}

function excelDateSerial(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day] = match;
  const timestamp = Date.UTC(Number(year), Number(month) - 1, Number(day));
  return timestamp / 86_400_000 + 25_569;
}

function cellXml(
  reference: string,
  value: StoreExportCell,
  style?: number
): string {
  const styleAttribute = style === undefined ? "" : ` s="${style}"`;
  if (typeof value === "object" && value !== null) {
    if (!Number.isFinite(value.result)) {
      throw new Error(`Formula result for cell ${reference} must be finite.`);
    }
    return `<c r="${reference}"${styleAttribute}><f>${xmlEscape(value.formula)}</f><v>${value.result}</v></c>`;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return `<c r="${reference}"${styleAttribute}><v>${value}</v></c>`;
  }
  if (value === null) {
    return `<c r="${reference}"${styleAttribute}/>`;
  }

  return `<c r="${reference}" t="inlineStr"${styleAttribute}><is><t xml:space="preserve">${xmlEscape(String(value))}</t></is></c>`;
}

function safeSheetName(value: string): string {
  return value.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Register";
}

export function buildStoreRegisterWorkbook(
  input: StoreRegisterWorkbookInput
): Uint8Array {
  return buildStoreWorkbook([{
    ...input,
    title:
      input.title ??
      "Administration Department Dashboard | Riphah International University",
  }]);
}

export function buildStoreWorkbook(
  sheets: StoreWorkbookSheetInput[]
): Uint8Array {
  if (sheets.length === 0) {
    throw new Error("At least one worksheet is required to build a workbook.");
  }

  const worksheetEntries = sheets.map((sheet) => {
    const { headers, rows } = sheet;
    const dateColumns = sheet.dateColumns ?? [];
    const amountColumns = sheet.amountColumns ?? [];
    const footerRows = sheet.footerRows ?? [];
    const footerSummaryRows = sheet.footerSummaryRows ?? 0;
    const lastColumn = columnName(headers.length - 1);
    const headerRowNumber = 2;
    const lastDataRow = Math.max(rows.length + headerRowNumber, headerRowNumber);
    const lastRow = lastDataRow + footerRows.length;
    const worksheetRows = [
      `<row r="1" ht="24" customHeight="1">${cellXml(
        "A1",
        sheet.title,
        4
      )}</row>`,
      `<row r="${headerRowNumber}" ht="30" customHeight="1">${headers
        .map((header, index) =>
          cellXml(`${columnName(index)}${headerRowNumber}`, header, 1)
        )
        .join("")}</row>`,
      ...rows.map((row, rowIndex) => {
        const rowNumber = rowIndex + 3;
        return `<row r="${rowNumber}">${headers
          .map((_, columnIndex) => {
            const value = row[columnIndex] ?? null;
            const isDate = dateColumns.includes(columnIndex);
            const style = isDate
              ? 2
              : amountColumns.includes(columnIndex)
                ? 3
                : sheet.wrapText
                  ? 6
                  : 5;
            const formattedValue =
              isDate && typeof value === "string"
                ? excelDateSerial(value.slice(0, 10))
                : value;
            return cellXml(
              `${columnName(columnIndex)}${rowNumber}`,
              formattedValue,
              style
            );
          })
          .join("")}</row>`;
      }),
      ...footerRows.map((row, rowIndex) => {
        const rowNumber = rows.length + headerRowNumber + rowIndex + 1;
        const isSummaryRow = rowIndex < footerSummaryRows;
        const isTotalSummaryRow = isSummaryRow && rowIndex === 0;
        return `<row r="${rowNumber}">${headers
          .map((_, columnIndex) => {
            if (isSummaryRow && columnIndex === 20) return "";
            const value = row[columnIndex] ?? null;
            const hasNumericFormula =
              typeof value === "object" &&
              value !== null &&
              Number.isFinite(value.result);
            let style = 7;
            if (isSummaryRow) {
              if (columnIndex === 19 || columnIndex === 20) {
                style = isTotalSummaryRow ? 11 : 9;
              } else if (columnIndex === 21) {
                style = isTotalSummaryRow ? 12 : 10;
              } else {
                style = 0;
              }
            } else if (
              amountColumns.includes(columnIndex) &&
              (typeof value === "number" || hasNumericFormula)
            ) {
              style = 8;
            }
            return cellXml(
              `${columnName(columnIndex)}${rowNumber}`,
              value,
              style
            );
          })
          .join("")}</row>`;
      }),
    ];

    const naturalWidths = headers.map((header, index) => {
      const contentWidth = rows.reduce((max, row) => {
        const value = row[index];
        const displayValue =
          typeof value === "object" && value !== null ? value.result : value;
        return Math.max(
          max,
          displayValue === null ? 0 : String(displayValue).length
        );
      }, header.length);
      return Math.min(Math.max(contentWidth + 2, 12), 50);
    });
    const maxTotalWidth = 145;
    const naturalTotal = naturalWidths.reduce((sum, width) => sum + width, 0);
    const widths =
      naturalTotal > maxTotalWidth
        ? naturalWidths.map((width) =>
            Math.max(8, Math.floor((width * maxTotalWidth) / naturalTotal))
          )
        : naturalWidths;
    for (const [columnIndexText, width] of Object.entries(
      sheet.columnWidthOverrides ?? {}
    )) {
      const columnIndex = Number(columnIndexText);
      if (
        !Number.isInteger(columnIndex) ||
        columnIndex < 0 ||
        columnIndex >= headers.length ||
        !Number.isFinite(width) ||
        width <= 0
      ) {
        throw new Error(`Invalid worksheet column width override: ${columnIndexText}.`);
      }
      widths[columnIndex] = width;
    }
    const columnsXml = widths
      .map(
        (width, index) =>
          `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`
      )
      .join("");
    const pageSetup = sheet.fitToPage
      ? `<pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/>`
      : `<pageSetup orientation="landscape" paperSize="9" scale="100"/>`;
    const summaryMerges =
      footerSummaryRows > 0 && headers.length > 20
        ? Array.from(
            { length: Math.min(footerSummaryRows, footerRows.length) },
            (_, index) => {
              const rowNumber = rows.length + headerRowNumber + index + 1;
              return `<mergeCell ref="T${rowNumber}:U${rowNumber}"/>`;
            }
          )
        : [];
    const mergeCellsXml = [
      `<mergeCell ref="A1:${lastColumn}1"/>`,
      ...summaryMerges,
    ].join("");
    const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${sheet.fitToPage ? `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>` : ""}
  <dimension ref="A1:${lastColumn}${lastRow}"/>
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A3" sqref="A3"/></sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="15"/>
  <cols>${columnsXml}</cols>
  <sheetData>${worksheetRows.join("")}</sheetData>
  <autoFilter ref="A2:${lastColumn}${lastDataRow}"/>
  <mergeCells count="${1 + summaryMerges.length}">${mergeCellsXml}</mergeCells>
  <pageMargins left="0.3937" right="0.3937" top="0.3937" bottom="0.6299" header="0.2" footer="0.2"/>
  ${pageSetup}
</worksheet>`;

    return {
      sheetName: safeSheetName(sheet.sheetName),
      xml: worksheetXml,
    };
  });

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2"><numFmt numFmtId="164" formatCode="dd-mmm-yyyy"/><numFmt numFmtId="165" formatCode="#,##0.00"/></numFmts>
  <fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="7.5"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF0F2942"/><name val="Calibri"/></font><font><sz val="7.5"/><color rgb="FF0F172A"/><name val="Calibri"/></font><font><b/><sz val="7.5"/><color rgb="FF0F172A"/><name val="Calibri"/></font></fonts>
  <fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F2942"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EFF6"/><bgColor indexed="64"/></patternFill></fill></fills>
  <borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="medium"><color rgb="FF000000"/></left><right style="medium"><color rgb="FF000000"/></right><top style="medium"><color rgb="FF000000"/></top><bottom style="medium"><color rgb="FF000000"/></bottom><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="13"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="left"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf><xf numFmtId="164" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf><xf numFmtId="165" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf><xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf><xf numFmtId="165" fontId="4" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf><xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf><xf numFmtId="165" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf><xf numFmtId="165" fontId="1" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf></cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  const contentTypeOverrides = worksheetEntries
    .map(
      (_, index) =>
        `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join("");
  const workbookSheets = worksheetEntries
    .map(
      (sheet, index) =>
        `<sheet name="${xmlEscape(sheet.sheetName)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`
    )
    .join("");
  const workbookRelationships = [
    ...worksheetEntries.map(
      (_, index) =>
        `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`
    ),
    `<Relationship Id="rId${worksheetEntries.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
  ].join("");
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  ${contentTypeOverrides}
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${workbookSheets}</sheets>
  <calcPr calcId="191029" calcMode="auto" fullCalcOnLoad="1" forceFullCalc="1"/>
</workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${workbookRelationships}
</Relationships>`),
    "xl/styles.xml": strToU8(stylesXml),
  };
  worksheetEntries.forEach((sheet, index) => {
    files[`xl/worksheets/sheet${index + 1}.xml`] = strToU8(sheet.xml);
  });
  return zipSync(files);
}
