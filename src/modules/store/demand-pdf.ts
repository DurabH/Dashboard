import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { z } from "zod";

export const approvalHistoryItemSchema = z.object({
  approverName: z.string(),
  approverRole: z.string(),
  status: z.string(),
  dateTime: z.string(),
  approvalRemarks: z.string(),
  updateRemarks: z.string(),
});

export interface DemandApprovalEntry {
  approverName: string;
  approverRole: string;
  status: string;
  dateTime: string;
  approvalRemarks: string;
  updateRemarks: string;
}

export const demandPdfDraftSchema = z.object({
  requestDate: z.string(),
  requestedBy: z.string(),
  remarks: z.string(),
  sourceRequestNumber: z.string(),
  designation: z.string(),
  deliveryServiceDate: z.string(),
  locationDepartment: z.string(),
  approvalProgress: z.number().int().min(0).max(5).nullable()
    .transform((progress) => progress === 0 ? null : progress),
  approvalHistory: z.array(approvalHistoryItemSchema).max(20).optional().default([]),
  items: z.array(z.object({
    itemName: z.string(),
    quantity: z.string(),
    unit: z.string(),
    estimatedCost: z.string(),
    budgetHead: z.string(),
    availableBudget: z.string(),
    budgetType: z.string(),
  })).max(100),
});

export interface DemandPdfItem {
  itemName: string;
  quantity: string;
  unit: string;
  estimatedCost: string;
  budgetHead: string;
  availableBudget: string;
  budgetType: string;
}

export interface DemandPdfDraft {
  requestDate: string;
  requestedBy: string;
  remarks: string;
  sourceRequestNumber: string;
  designation: string;
  deliveryServiceDate: string;
  locationDepartment: string;
  approvalProgress: number | null;
  approvalHistory: DemandApprovalEntry[];
  items: DemandPdfItem[];
}

export interface DemandPdfExtraction {
  data: DemandPdfDraft;
  warning: string | null;
}

interface PdfTextFragment {
  x: number;
  y: number;
  text: string;
}

interface PdfTextLine {
  y: number;
  parts: PdfTextFragment[];
}

export function emptyDemandPdfDraft(): DemandPdfDraft {
  return {
    requestDate: "",
    requestedBy: "",
    remarks: "",
    sourceRequestNumber: "",
    designation: "",
    deliveryServiceDate: "",
    locationDepartment: "",
    approvalProgress: null,
    approvalHistory: [],
    items: [{
      itemName: "",
      quantity: "",
      unit: "",
      estimatedCost: "",
      budgetHead: "",
      availableBudget: "",
      budgetType: "",
    }],
  };
}

function normalizeText(value: string): string {
  return value.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

function groupTextLines(fragments: PdfTextFragment[]): PdfTextLine[] {
  const lines: PdfTextLine[] = [];
  for (const fragment of [...fragments].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const line = lines[lines.length - 1];
    if (!line || Math.abs(line.y - fragment.y) > 2.5) {
      lines.push({ y: fragment.y, parts: [fragment] });
    } else {
      line.parts.push(fragment);
    }
  }
  return lines;
}

function lineText(line: PdfTextLine): string {
  return normalizeText(
    [...line.parts]
      .sort((a, b) => a.x - b.x)
      .map((part) => part.text)
      .join(" ")
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function captureField(text: string, label: string, stopLabels: string[]): string {
  const labelMatch = new RegExp(`\\b${escapeRegExp(label)}\\b\\s*:?\\s*`, "i").exec(text);
  if (!labelMatch) return "";

  const valueStart = labelMatch.index + labelMatch[0].length;
  const tail = text.slice(valueStart);
  const stops = [...stopLabels, "\\d+\\.\\s*(?:Item Details|End User Remarks|Approval History)"]
    .map((stop) => stop.startsWith("\\d+") ? stop : escapeRegExp(stop))
    .join("|");
  const stopMatch = new RegExp(`\\s+(?:${stops})\\b`, "i").exec(tail);
  return (stopMatch ? tail.slice(0, stopMatch.index) : tail)
    .replace(/[|:]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parsePdfDate(value: string): string {
  const match = /(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/.exec(value);
  if (!match) return "";

  const monthNames = [
    "january", "february", "march", "april", "may", "june",
    "july", "august", "september", "october", "november", "december",
  ];
  const monthIndex = monthNames.findIndex((month) =>
    month.startsWith(match[2].toLowerCase())
  );
  const day = Number(match[1]);
  const year = Number(match[3]);
  if (monthIndex < 0 || day < 1 || day > 31) return "";

  const date = new Date(Date.UTC(year, monthIndex, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== monthIndex ||
    date.getUTCDate() !== day
  ) {
    return "";
  }
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseItemRow(value: string): DemandPdfItem | null {
  const match = /^(.*?)\s+(\d+(?:\.\d{1,3})?)\s+([A-Za-z][A-Za-z0-9./-]{0,39})\s+((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?:\s+(.*))?$/.exec(value);
  if (!match) return null;

  return {
    itemName: match[1].trim(),
    quantity: match[2],
    unit: match[3],
    estimatedCost: match[4].replace(/,/g, ""),
    budgetHead: match[5]?.trim() ?? "",
    availableBudget: "",
    budgetType: "",
  };
}

function parseItems(lines: string[]): DemandPdfItem[] {
  const start = lines.findIndex((line) =>
    /item\s+description/i.test(line) && /\bqty\b/i.test(line)
  );
  if (start < 0) return [];

  const end = lines.findIndex((line, index) =>
    index > start && /3\.\s*End User Remarks/i.test(line)
  );
  const tableLines = lines.slice(start + 1, end < 0 ? undefined : end);
  const items: DemandPdfItem[] = [];

  for (const line of tableLines) {
    const rowStart = /^\s*\d{1,3}[.)]?\s+(.+)$/.exec(line);
    if (!rowStart) {
      if (items.length > 0 && line.trim() && !/^(?:budget|available budget|unit|qty)\b/i.test(line.trim())) {
        items[items.length - 1].itemName =
          `${items[items.length - 1].itemName} ${line.trim()}`.trim();
      }
      continue;
    }
    const parsed = parseItemRow(rowStart[1].trim());
    if (parsed) {
      items.push(parsed);
    } else {
      items.push({
        ...emptyDemandPdfDraft().items[0],
        itemName: rowStart[1].trim(),
      });
    }
  }
  return items;
}

function parseItemsFromLayout(pages: PdfTextFragment[][]): DemandPdfItem[] {
  const items: DemandPdfItem[] = [];

  for (const fragments of pages) {
    const lines = groupTextLines(fragments);
    const headerIndex = lines.findIndex((line) => {
      const text = lineText(line);
      return /item\s+description/i.test(text) &&
        /\bqty\b/i.test(text) &&
        /\bunit\b/i.test(text) &&
        /est\.?\s*cost/i.test(text) &&
        /budget\s+head/i.test(text);
    });
    if (headerIndex < 0) continue;

    const header = lines[headerIndex];
    const headerX = (pattern: RegExp) =>
      header.parts.find((part) => pattern.test(part.text))?.x;
    const itemDescriptionX = headerX(/item\s+description/i);
    const quantityX = headerX(/\bqty\b/i);
    const unitX = headerX(/\bunit\b/i);
    const costX = headerX(/est\.?\s*cost/i);
    const budgetHeadX = headerX(/budget\s+head/i);
    const availableBudgetX = headerX(/available\s+budget/i);
    const budgetTypeX = headerX(/budget\s+type/i);

    if (
      itemDescriptionX === undefined ||
      quantityX === undefined ||
      unitX === undefined ||
      costX === undefined ||
      budgetHeadX === undefined ||
      availableBudgetX === undefined ||
      budgetTypeX === undefined
    ) {
      continue;
    }

    const endLine = lines.slice(headerIndex + 1).find((line) =>
      /^\d+\.\s*(?:End User Remarks|Approval History)\b/i.test(lineText(line))
    );
    if (!endLine) continue;

    const rowMarkers = fragments
      .filter((fragment) =>
        fragment.y < header.y &&
        fragment.y > endLine.y &&
        fragment.x < itemDescriptionX &&
        /^\d{1,3}[.)]?$/.test(normalizeText(fragment.text))
      )
      .sort((a, b) => b.y - a.y);

    for (let index = 0; index < rowMarkers.length; index += 1) {
      const marker = rowMarkers[index];
      const previous = rowMarkers[index - 1];
      const next = rowMarkers[index + 1];
      const topY = previous ? (previous.y + marker.y) / 2 : header.y;
      const bottomY = next ? (marker.y + next.y) / 2 : endLine.y;

      const readColumn = (startX: number, endX: number) =>
        normalizeText(
          fragments
            .filter((fragment) =>
              fragment.y < topY &&
              fragment.y > bottomY &&
              fragment.x >= startX &&
              fragment.x < endX
            )
            .sort((a, b) => b.y - a.y || a.x - b.x)
            .map((fragment) => fragment.text)
            .join(" ")
        );

      items.push({
        itemName: readColumn(itemDescriptionX, quantityX),
        quantity: readColumn(quantityX, unitX).replace(/,/g, ""),
        unit: readColumn(unitX, costX),
        estimatedCost: readColumn(costX, budgetHeadX).replace(/,/g, ""),
        budgetHead: readColumn(budgetHeadX, availableBudgetX),
        availableBudget: readColumn(availableBudgetX, budgetTypeX),
        budgetType: readColumn(budgetTypeX, Number.POSITIVE_INFINITY),
      });
    }
  }

  return items;
}

function parseApprovalHistoryFromLayout(
  pages: PdfTextFragment[][]
): DemandApprovalEntry[] {
  const entries: DemandApprovalEntry[] = [];

  for (const fragments of pages) {
    const lines = groupTextLines(fragments);
    const headerIndex = lines.findIndex((line) => {
      const text = lineText(line);
      return /approver\s+name/i.test(text) && /\bstatus\b/i.test(text);
    });
    if (headerIndex < 0) continue;

    const header = lines[headerIndex];
    const headerX = (pattern: RegExp) =>
      header.parts.find((part) => pattern.test(part.text))?.x;

    const approverX = headerX(/approver/i) ?? 0;
    const statusX = headerX(/status/i);
    const dateTimeX = headerX(/date/i);
    const approvalRemarksX = headerX(/approval\s*remarks|approval/i);
    const updateRemarksX = headerX(/update\s*remarks|update/i);

    if (
      statusX === undefined ||
      dateTimeX === undefined ||
      approvalRemarksX === undefined ||
      updateRemarksX === undefined
    ) {
      continue;
    }

    const footerLine = lines.slice(headerIndex + 1).find((line) =>
      /riphah\s+international\s+university\s+—|generated\s+on/i.test(
        lineText(line)
      )
    );
    const endY = footerLine ? footerLine.y : -1;

    const statusMarkers = fragments
      .filter(
        (fragment) =>
          fragment.y < header.y &&
          fragment.y > endY &&
          fragment.x >= statusX - 8 &&
          fragment.x < dateTimeX - 4 &&
          /^(approved|pending|rejected|returned|cancelled)$/i.test(
            normalizeText(fragment.text)
          )
      )
      .sort((a, b) => b.y - a.y);

    for (let index = 0; index < statusMarkers.length; index += 1) {
      const marker = statusMarkers[index];
      const next = statusMarkers[index + 1];
      const topY = index === 0 ? header.y : marker.y + 10;
      const bottomY = next ? next.y + 10 : endY;

      const readColumnLines = (startX: number, endX: number) => {
        const colFragments = fragments.filter(
          (fragment) =>
            fragment.y < topY &&
            fragment.y > bottomY &&
            fragment.x >= startX &&
            fragment.x < endX
        );
        return groupTextLines(colFragments)
          .map((line) => lineText(line))
          .filter(Boolean);
      };

      const approverLines = readColumnLines(approverX - 4, statusX - 4);
      const dateLines = readColumnLines(dateTimeX - 4, approvalRemarksX - 4);
      const approvalRemarkLines = readColumnLines(
        approvalRemarksX - 4,
        updateRemarksX - 4
      );
      const updateRemarkLines = readColumnLines(
        updateRemarksX - 4,
        Number.POSITIVE_INFINITY
      );

      entries.push({
        approverName: approverLines[0] ?? "",
        approverRole: approverLines.slice(1).join(" "),
        status: normalizeText(marker.text),
        dateTime: dateLines.join(" "),
        approvalRemarks: approvalRemarkLines.join(" "),
        updateRemarks: updateRemarkLines.join(" "),
      });
    }
  }

  return entries;
}

export function parseDemandPdfText(
  text: string,
  pages?: PdfTextFragment[][]
): DemandPdfExtraction {
  const lines = text
    .replace(/\u00a0/g, " ")
    .split(/\r?\n/)
    .map(normalizeText)
    .filter(Boolean);
  const normalized = lines.join("\n");
  const itemStart = normalized.search(/2\.\s*Item Details/i);
  const remarksMarker = /3\.\s*End User Remarks/i.exec(normalized);
  const remarksStart = remarksMarker
    ? remarksMarker.index + remarksMarker[0].length
    : -1;
  const approvalMarker = remarksStart < 0
    ? null
    : /4\.\s*Approval History/i.exec(normalized.slice(remarksStart));
  const remarks = remarksStart >= 0
    ? normalized.slice(
        remarksStart,
        approvalMarker
          ? remarksStart + approvalMarker.index
          : undefined
      ).trim()
    : "";

  const data = emptyDemandPdfDraft();
  data.sourceRequestNumber = captureField(
    normalized,
    "Request ID",
    ["Initiated By", "Request Date"]
  );
  data.requestedBy = captureField(
    normalized,
    "Initiated By",
    ["Request Date", "Designation"]
  );
  data.requestDate = parsePdfDate(captureField(
    normalized,
    "Request Date",
    ["Designation", "Delivery/Service Date"]
  ));
  data.designation = captureField(
    normalized,
    "Designation",
    ["Delivery/Service Date", "Location/Department"]
  );
  data.deliveryServiceDate = parsePdfDate(captureField(
    normalized,
    "Delivery/Service Date",
    ["Location/Department"]
  ));
  data.locationDepartment = captureField(
    normalized,
    "Location/Department",
    ["2. Item Details"]
  );
  data.remarks = remarks.replace(/^3\.\s*End User Remarks\s*/i, "").trim();
  const parsedItems = pages
    ? parseItemsFromLayout(pages)
    : itemStart >= 0
      ? parseItems(lines)
      : [];
  data.items = parsedItems.length > 0
    ? parsedItems
    : [emptyDemandPdfDraft().items[0]];
   data.approvalHistory = pages ? parseApprovalHistoryFromLayout(pages) : [];
   const approvedCount = data.approvalHistory.filter(
     (entry) => entry.status.toLowerCase() === "approved"
   ).length;
   data.approvalProgress = approvedCount > 0 ? approvedCount : null;

  const warnings: string[] = [];
  if (!data.requestedBy || !data.requestDate) {
    warnings.push("Review the requester and request date; one or both were not detected.");
  }
  if (parsedItems.length === 0) {
    warnings.push("No item rows were detected. Add the items manually before confirming.");
  } else if (parsedItems.some((item) => !item.itemName || !item.quantity || !item.unit)) {
    warnings.push("Some item fields were not detected confidently. Review the item rows before confirming.");
  }
  if (!normalized.trim()) {
    warnings.push("No searchable text was found. Scanned PDFs are not OCR-processed yet; enter the form details manually.");
  }

  return {
    data,
    warning: warnings.length ? warnings.join(" ") : null,
  };
}

export async function extractDemandPdfText(
  bytes: Uint8Array,
  signal?: AbortSignal
): Promise<DemandPdfExtraction> {
  function throwIfAborted() {
    if (signal?.aborted) {
      const error = new Error("Demand PDF extraction was cancelled.");
      error.name = "AbortError";
      throw error;
    }
  }

  const pdfBytes = Buffer.isBuffer(bytes) ? new Uint8Array(bytes) : bytes;

  const loadingTask = getDocument({
    data: pdfBytes,
    useSystemFonts: true,
    disableFontFace: true,
  });

  try {
    const document = await loadingTask.promise;
    throwIfAborted();
    if (document.numPages > 20) {
      return {
        data: emptyDemandPdfDraft(),
        warning: "This PDF has more than 20 pages. Complete the review form manually.",
      };
    }

    const pages: PdfTextFragment[][] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      throwIfAborted();
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const fragments = content.items.flatMap((item) => {
        if (!("str" in item) || !item.str.trim()) return [];
        return [{ x: item.transform[4], y: item.transform[5], text: item.str }];
      }).sort((a, b) => b.y - a.y || a.x - b.x);
      pages.push(fragments);
      page.cleanup();
    }

    const text = pages
      .map((fragments) =>
        groupTextLines(fragments)
          .map((line) => line.parts.map((part) => part.text).join(" "))
          .join("\n")
      )
      .join("\n")
      .slice(0, 200_000);

    return parseDemandPdfText(text, pages);
  } finally {
    await loadingTask.destroy();
  }
}
