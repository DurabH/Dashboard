import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const PK_TIME_ZONE = "Asia/Karachi";

/**
 * Formats a Date or ISO date string as DD-MMM-YYYY in Pakistan Standard Time.
 */
export function formatDatePK(input: Date | string): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    return "Invalid date";
  }

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: PK_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).formatToParts(date);

  const day = parts.find((p) => p.type === "day")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  return `${day}-${month}-${year}`;
}

export type DatePreset =
  | "today"
  | "yesterday"
  | "this_month"
  | "last_month"
  | "custom";

export interface CustomDateRange {
  from: string;
  to: string;
}

export const DATE_PRESET_LABELS: Record<DatePreset, string> = {
  today: "Today",
  yesterday: "Yesterday",
  this_month: "This Month",
  last_month: "Last Month",
  custom: "Custom Range",
};

/**
 * Returns start/end YYYY-MM-DD bounds in Pakistan time for standard filter presets.
 */
export function getDatePresetBounds(
  preset: DatePreset,
  now: Date = new Date(),
  customRange?: CustomDateRange
): { from: string; to: string } {
  const pkNow = new Date(
    now.toLocaleString("en-US", { timeZone: PK_TIME_ZONE })
  );
  const year = pkNow.getFullYear();
  const month = pkNow.getMonth();
  const day = pkNow.getDate();

  const toISODate = (y: number, m: number, d: number) => {
    const dt = new Date(y, m, d);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const dd = String(dt.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  switch (preset) {
    case "today": {
      const iso = toISODate(year, month, day);
      return { from: iso, to: iso };
    }
    case "yesterday": {
      const iso = toISODate(year, month, day - 1);
      return { from: iso, to: iso };
    }
    case "this_month": {
      return {
        from: toISODate(year, month, 1),
        to: toISODate(year, month, day),
      };
    }
    case "last_month": {
      return {
        from: toISODate(year, month - 1, 1),
        to: toISODate(year, month, 0),
      };
    }
    case "custom": {
      if (
        customRange?.from &&
        customRange?.to &&
        customRange.from <= customRange.to
      ) {
        return customRange;
      }
      const iso = toISODate(year, month, day);
      return { from: iso, to: iso };
    }
  }
}
