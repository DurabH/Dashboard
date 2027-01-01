"use client";

import React, {
  useActionState,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { AlertCircle, Check, Download, Filter, Printer, Search, X } from "lucide-react";
import { useDashboard } from "@/shared/components/DashboardContext";
import {
  cn,
  formatDatePK,
  getDatePresetBounds,
} from "@/shared/lib/format";
import type {
  StoreData,
  StoreOption,
  StoreRequest,
} from "@/modules/store/queries";
import { canWriteStore } from "@/modules/store/permissions";
import { DemandPdfManager } from "@/modules/store/components/DemandPdfManager";
import {
  buildStoreWorkbook,
  buildStoreRegisterWorkbook,
  type StoreExportCell,
  type StoreExportFormula,
} from "@/modules/store/register-export";
import {
  createStoreGRNAction,
  createStorePRAction,
  createStoreRequestAction,
  type StoreActionState,
} from "@/modules/store/actions";

const INITIAL_STATE: StoreActionState = { ok: false, message: "" };
type StoreFormState = StoreActionState & { saveCount: number };
const INITIAL_FORM_STATE: StoreFormState = { ok: false, message: "", saveCount: 0 };

async function submitStorePRForm(
  previous: StoreFormState,
  formData: FormData
): Promise<StoreFormState> {
  const result = await createStorePRAction(previous, formData);
  return {
    ...result,
    saveCount: result.ok ? previous.saveCount + 1 : previous.saveCount,
  };
}

async function submitStoreGRNForm(
  previous: StoreFormState,
  formData: FormData
): Promise<StoreFormState> {
  const result = await createStoreGRNAction(previous, formData);
  return {
    ...result,
    saveCount: result.ok ? previous.saveCount + 1 : previous.saveCount,
  };
}
const inputClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#0F2942] focus:outline-none";
const GRN_TYPE_OPTIONS = ["Routine", "Services", "Asset", "Advanc Adj"] as const;

const PR_FILTER_KEYS = [
  "prDepartment",
  "prDemandDate",
  "prCostCenter",
  "prGL",
  "prItems",
  "prNumber",
] as const;
const GRN_FILTER_KEYS = [
  "grnDepartment",
  "grnType",
  "grnItems",
  "grnNumber",
  "grnPONumber",
  "grnRelatedPR",
] as const;

type StoreFilterKey =
  | (typeof PR_FILTER_KEYS)[number]
  | (typeof GRN_FILTER_KEYS)[number];
type StoreColumnFilters = Record<StoreFilterKey, string[] | null>;

const EMPTY_STORE_FILTERS: StoreColumnFilters = {
  prDepartment: null,
  prDemandDate: null,
  prCostCenter: null,
  prGL: null,
  prItems: null,
  prNumber: null,
  grnDepartment: null,
  grnType: null,
  grnItems: null,
  grnNumber: null,
  grnPONumber: null,
  grnRelatedPR: null,
};

function getFilterOptions(values: Array<string | null | undefined>): string[] {
  const normalizedValues = new Map<string, string>();
  for (const value of values) {
    const trimmed = value?.trim() ?? "";
    const normalized = normalizeFilterValue(trimmed);
    if (!normalizedValues.has(normalized)) {
      normalizedValues.set(normalized, trimmed);
    }
  }
  return [...normalizedValues.values()].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base", numeric: true })
  );
}

function normalizeFilterValue(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase();
}

function valueMatchesFilter(
  selectedValues: string[] | null,
  value: string | null | undefined,
  normalize: (value: string | null | undefined) => string = normalizeFilterValue
): boolean {
  return (
    selectedValues === null ||
    selectedValues.some(
      (selectedValue) => normalize(selectedValue) === normalize(value)
    )
  );
}

function normalizeDateFilterValue(value: string | null | undefined): string {
  return value?.split("T")[0] ?? "";
}

function matchesSearch(
  query: string,
  values: Array<string | number | null | undefined>
): boolean {
  const normalizedQuery = normalizeFilterValue(query);
  return (
    !normalizedQuery ||
    values.some((value) =>
      normalizeFilterValue(String(value ?? "")).includes(normalizedQuery)
    )
  );
}

function ColumnValueFilter({
  title,
  options,
  selectedValues,
  open,
  onToggle,
  onClose,
  onChange,
  formatLabel,
}: {
  title: string;
  options: string[];
  selectedValues: string[] | null;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onChange: (values: string[] | null) => void;
  formatLabel?: (value: string) => string;
}) {
  const [search, setSearch] = useState("");
  const [position, setPosition] = useState<{ top: number; left: number } | null>(
    null
  );
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const labelFor = (value: string) =>
    formatLabel ? formatLabel(value) : value || "(Blanks)";
  const visibleOptions = options.filter((value) =>
    `${value} ${labelFor(value)}`.toLowerCase().includes(search.trim().toLowerCase())
  );
  const allSelected =
    selectedValues === null || selectedValues.length === options.length;

  function openPanel() {
    const button = buttonRef.current;
    if (button) {
      const rect = button.getBoundingClientRect();
      const panelWidth = 256;
      const panelHeight = 360;
      const left = Math.min(
        Math.max(8, rect.right - panelWidth),
        Math.max(8, window.innerWidth - panelWidth - 8)
      );
      const spaceBelow = window.innerHeight - rect.bottom - 8;
      const top =
        spaceBelow >= panelHeight || spaceBelow >= rect.top
          ? rect.bottom + 6
          : Math.max(8, rect.top - panelHeight - 6);
      setPosition({ top, left });
    }
    setSearch("");
    onToggle();
  }

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        panelRef.current?.contains(target) ||
        buttonRef.current?.contains(target)
      ) {
        return;
      }
      onClose();
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    function handleScroll(event: Event) {
      if (
        panelRef.current &&
        event.target instanceof Node &&
        panelRef.current.contains(event.target)
      ) {
        return;
      }
      onClose();
    }
    function handleResize() {
      onClose();
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleResize);
    };
  }, [open, onClose]);

  const panel =
    open && position ? (
      <div
        ref={panelRef}
        role="dialog"
        aria-label={`Filter ${title}`}
        style={{ top: position.top, left: position.left }}
        className="fixed z-50 w-64 rounded-lg border border-slate-200 bg-white p-3 text-left normal-case shadow-xl"
      >
        <p className="mb-2 text-xs font-semibold text-slate-800">
          Filter {title}
        </p>
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            autoFocus
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search values"
            aria-label={`Search ${title} filter values`}
            className="w-full rounded-md border border-slate-200 py-2 pr-2 pl-8 text-xs font-normal normal-case"
          />
        </div>
        <div className="my-2 flex items-center justify-between border-b border-slate-100 pb-2">
          <button
            type="button"
            onClick={() => onChange(allSelected ? [] : null)}
            className="text-xs font-medium text-[#0F2942] hover:underline"
          >
            {allSelected ? "Deselect all" : "Select all"}
          </button>
          <span className="text-[11px] text-slate-500">
            {selectedValues === null
              ? `${options.length} selected`
              : `${selectedValues.length} of ${options.length} selected`}
          </span>
        </div>
        <div className="max-h-56 overflow-y-auto">
          {visibleOptions.length ? (
            visibleOptions.map((value) => (
              <label
                key={value || "__blank__"}
                className="flex cursor-pointer items-center gap-2 rounded px-1 py-1.5 text-xs font-normal normal-case text-slate-700 hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  checked={
                    selectedValues === null || selectedValues.includes(value)
                  }
                  onChange={(event) => {
                    const current =
                      selectedValues === null ? [...options] : selectedValues;
                    const next = event.target.checked
                      ? [...current, value]
                      : current.filter((item) => item !== value);
                    onChange(next.length === options.length ? null : next);
                  }}
                />
                <span className="truncate">{labelFor(value)}</span>
              </label>
            ))
          ) : (
            <p className="py-3 text-center text-xs font-normal text-slate-500">
              No matching values.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="mt-2 w-full rounded-md bg-[#0F2942] px-3 py-2 text-xs font-medium text-white"
        >
          Done
        </button>
      </div>
    ) : null;

  return (
    <span className="ml-1 inline-flex align-middle store-screen-only">
      <button
        ref={buttonRef}
        type="button"
        title={`Filter ${title}`}
        aria-label={`Filter ${title}`}
        aria-expanded={open}
        onClick={() => (open ? onToggle() : openPanel())}
        className={cn(
          "rounded p-1 hover:bg-slate-200",
          selectedValues === null
            ? "text-slate-500"
            : "bg-amber-100 text-amber-900"
        )}
      >
        <Filter className="h-3.5 w-3.5" />
      </button>
      {panel && typeof document !== "undefined"
        ? createPortal(panel, document.body)
        : null}
    </span>
  );
}

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="space-y-1 text-xs font-medium text-slate-600">
      <span>{label}</span>
      {children}
      {hint && <span className="block font-normal text-slate-500">{hint}</span>}
    </label>
  );
}
function TypedSelectField({
  name,
  options,
  defaultValue = "",
  placeholder,
  required = false,
  maxLength = 80,
  value: controlledValue,
  onChange: controlledOnChange,
}: {
  name: string;
  options: readonly string[];
  defaultValue?: string;
  placeholder?: string;
  required?: boolean;
  maxLength?: number;
  value?: string;
  onChange?: (v: string) => void;
}) {
  const listId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);

  const controlled = controlledValue !== undefined;
  const displayValue = controlled ? controlledValue : value;

  const availableOptions = options.filter((option) => option.length > 0);
  const query = displayValue.trim().toLowerCase();
  const matches = query
    ? availableOptions.filter((option) =>
        option.toLowerCase().includes(query)
      )
    : availableOptions;

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: MouseEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open]);

  function choose(option: string) {
    if (controlled) {
      controlledOnChange?.(option);
    } else {
      setValue(option);
    }
    setOpen(false);
    setHighlighted(-1);
  }

  function handleInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const next = event.target.value;
    if (controlled) {
      controlledOnChange?.(next);
    } else {
      setValue(next);
    }
    setOpen(true);
    setHighlighted(-1);
  }

  return (
    <div ref={wrapperRef} className="relative">
      <input
        name={name}
        value={displayValue}
        onChange={handleInputChange}
        onFocus={() => {
          setOpen(true);
          setHighlighted(-1);
        }}
        onClick={() => setOpen(true)}
        onBlur={(event) => {
          if (!wrapperRef.current?.contains(event.relatedTarget as Node)) {
            setOpen(false);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setHighlighted((current) =>
              Math.min(current + 1, matches.length - 1)
            );
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setHighlighted((current) => Math.max(current - 1, 0));
          } else if (
            event.key === "Enter" &&
            open &&
            highlighted >= 0 &&
            highlighted < matches.length
          ) {
            event.preventDefault();
            choose(matches[highlighted]);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
        placeholder={placeholder}
        required={required}
        maxLength={maxLength}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        className={inputClass}
      />
      {open && (
        <div
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          {matches.length > 0 ? (
            matches.map((option, index) => (
              <button
                key={option}
                type="button"
                role="option"
                aria-selected={option === value}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
                onMouseEnter={() => setHighlighted(index)}
                className={cn(
                  "block w-full truncate px-3 py-1.5 text-left text-xs font-normal normal-case",
                  index === highlighted
                    ? "bg-slate-100 text-slate-900"
                    : "text-slate-700",
                  option === value && "font-medium text-[#0F2942]"
                )}
              >
                {option}
              </button>
            ))
          ) : (
            <p className="px-3 py-2 text-[11px] font-normal normal-case text-slate-500">
              No match. Continue typing to use your value.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function DepartmentTypedSelectField({
  name,
  departments,
  required = true,
}: {
  name: string;
  departments: readonly StoreOption[];
  required?: boolean;
}) {
  const listId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);

  const query = text.trim().toLowerCase();
  const matches = query
    ? departments.filter((item) => item.name.toLowerCase().includes(query))
    : departments;

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: MouseEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open]);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    if (required && text.trim() && !selectedId) {
      input.setCustomValidity("Select a department from the list.");
    } else {
      input.setCustomValidity("");
    }
  }, [required, selectedId, text]);

  function updateText(next: string) {
    setText(next);
    setOpen(true);
    setHighlighted(-1);
    const match = departments.find(
      (item) => item.name.toLowerCase() === next.trim().toLowerCase()
    );
    setSelectedId(match?.id ?? "");
  }

  function choose(department: StoreOption) {
    setText(department.name);
    setSelectedId(department.id);
    setOpen(false);
    setHighlighted(-1);
  }

  return (
    <div ref={wrapperRef} className="relative">
      <input type="hidden" name={name} value={selectedId} />
      <input
        ref={inputRef}
        value={text}
        onChange={(event) => updateText(event.target.value)}
        onFocus={() => {
          setOpen(true);
          setHighlighted(-1);
        }}
        onClick={() => setOpen(true)}
        onBlur={(event) => {
          if (!wrapperRef.current?.contains(event.relatedTarget as Node)) {
            setOpen(false);
          }
          const matched = departments.find((item) => item.id === selectedId);
          if (matched) setText(matched.name);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setHighlighted((current) =>
              Math.min(current + 1, matches.length - 1)
            );
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setHighlighted((current) => Math.max(current - 1, 0));
          } else if (
            event.key === "Enter" &&
            open &&
            highlighted >= 0 &&
            highlighted < matches.length
          ) {
            event.preventDefault();
            choose(matches[highlighted]);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
        placeholder="Search or select department"
        required={required}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-invalid={Boolean(text.trim()) && !selectedId}
        className={inputClass}
      />
      {open && (
        <div
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          {matches.length > 0 ? (
            matches.map((department, index) => (
              <button
                key={department.id}
                type="button"
                role="option"
                aria-selected={department.id === selectedId}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(department)}
                onMouseEnter={() => setHighlighted(index)}
                className={cn(
                  "block w-full truncate px-3 py-1.5 text-left text-xs font-normal normal-case",
                  index === highlighted
                    ? "bg-slate-100 text-slate-900"
                    : "text-slate-700",
                  department.id === selectedId && "font-medium text-[#0F2942]"
                )}
              >
                {department.name}
              </button>
            ))
          ) : (
            <p className="px-3 py-2 text-[11px] font-normal normal-case text-slate-500">
              No matching department. Add new departments under Lists.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function StoreFeedbackToast({ state }: { state: StoreActionState }) {
  const [toast, setToast] = useState<{
    ok: boolean;
    message: string;
    id: number;
  } | null>(null);
  const lastStateRef = useRef(state);
  const toastIdRef = useRef(0);

  useEffect(() => {
    if (lastStateRef.current === state) return;
    lastStateRef.current = state;
    if (!state.message) return;
    toastIdRef.current += 1;
    setToast({ ok: state.ok, message: state.message, id: toastIdRef.current });
  }, [state]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  if (!toast) return null;

  return (
    <div className="pointer-events-none fixed top-4 right-4 z-[100] w-[calc(100vw-2rem)] max-w-[420px]">
      <div
        key={toast.id}
        className={cn(
          "pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg",
          toast.ok
            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
            : "border-red-200 bg-red-50 text-red-800"
        )}
        role={toast.ok ? "status" : "alert"}
        aria-live={toast.ok ? "polite" : "assertive"}
      >
        {toast.ok ? (
          <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <p className="flex-1">{toast.message}</p>
        <button
          type="button"
          onClick={() => setToast(null)}
          className="rounded p-0.5 opacity-70 hover:bg-black/5 hover:opacity-100"
          aria-label="Dismiss notification"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function formatQuantity(value: number): string {
  return value.toLocaleString("en-PK", { maximumFractionDigits: 3 });
}

function formatMoney(value: number): string {
  return `PKR ${value.toLocaleString("en-PK", { minimumFractionDigits: 2 })}`;
}

function renderPdfDemandPrint(item: StoreRequest) {
  const generatedAt = new Intl.DateTimeFormat("en-PK", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date());

  return (
    <article className="store-demand-print-document" key={item.id}>
      <header className="store-demand-form-header">
        <Image
          src="/riphah-logo.png"
          alt=""
          width={56}
          height={56}
          loading="eager"
        />
        <div>
          <h1>Riphah International University</h1>
          <p>IIMCT, Rawalpindi</p>
          <h2>Procurement Demand Request Form</h2>
        </div>
        <div className="store-demand-form-reference">
          <strong>{item.referenceNo}</strong>
          <span>Official Document</span>
        </div>
      </header>

      <section className="store-demand-form-section">
        <h3>1. Request Information</h3>
        <table className="store-demand-info-table">
          <tbody>
            <tr>
              <th>Request ID</th>
              <td>{item.sourceRequestNumber || "—"}</td>
              <th>Initiated By</th>
              <td>{item.requestedBy || "—"}</td>
            </tr>
            <tr>
              <th>Request Date</th>
              <td>{item.requestDate ? formatDatePK(item.requestDate) : "—"}</td>
              <th>Designation</th>
              <td>{item.designation || "—"}</td>
            </tr>
            <tr>
              <th>Delivery/Service Date</th>
              <td>
                {item.deliveryServiceDate
                  ? formatDatePK(item.deliveryServiceDate)
                  : "—"}
              </td>
              <th>Location/Department</th>
              <td>{item.locationDepartment || item.departmentName || "—"}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="store-demand-form-section">
        <h3>2. Item Details</h3>
        <table className="store-demand-item-table">
          <thead>
            <tr>
              <th>Sr</th>
              <th>Item Description</th>
              <th>Qty</th>
              <th>Unit</th>
              <th>Est. Cost</th>
              <th>Budget Head</th>
              <th>Available Budget</th>
              <th>Budget Type</th>
            </tr>
          </thead>
          <tbody>
            {item.items.length > 0 ? (
              item.items.map((line, index) => (
                <tr key={line.id}>
                  <td>{index + 1}</td>
                  <td>
                    {line.itemName}
                    {line.description ? ` — ${line.description}` : ""}
                  </td>
                  <td>{line.quantity}</td>
                  <td>{line.unit || "—"}</td>
                  <td>
                    {line.estimatedCost === null
                      ? "—"
                      : formatMoney(line.estimatedCost).replace("PKR ", "")}
                  </td>
                  <td>{line.budgetHead || "—"}</td>
                  <td>{line.availableBudget || "—"}</td>
                  <td>{line.budgetType || "—"}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={8}>No item details recorded.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section className="store-demand-form-section">
        <h3>3. End User Remarks</h3>
        <p className="store-demand-remarks">{item.remarks || "—"}</p>
      </section>

      <section className="store-demand-form-section">
        <h3>4. Approval History</h3>
        <table>
          <thead>
            <tr>
              <th>Approver Name / Role</th>
              <th>Status</th>
              <th>Date &amp; Time</th>
              <th>Approval Remarks</th>
              <th>Update Remarks</th>
            </tr>
          </thead>
          <tbody>
            {item.approvalHistory.length > 0 ? (
              item.approvalHistory.map((entry, index) => (
                <tr key={`${item.id}:approval:${index}`}>
                  <td>
                    <strong>{entry.approverName || "—"}</strong>
                    {entry.approverRole && <small>{entry.approverRole}</small>}
                  </td>
                  <td>{entry.status || "—"}</td>
                  <td>{entry.dateTime || "—"}</td>
                  <td>{entry.approvalRemarks || "—"}</td>
                  <td>{entry.updateRemarks || "—"}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5}>No approval history recorded.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <footer className="store-demand-form-footer">
        Riphah International University — IIMCT
        <span>Generated on {generatedAt}</span>
      </footer>
    </article>
  );
}

export function StoreView({ data, today }: { data: StoreData; today: string }) {
  const {
    user,
    storeDatePreset: datePreset,
    setStoreDatePreset: setDatePreset,
    storeCustomRange: customRange,
    setStoreCustomRange: setCustomRange,
    storeSearchQuery: searchQuery,
    setStoreSearchQuery: setSearchQuery,
  } = useDashboard();
  const router = useRouter();
  const canWrite = canWriteStore(user);
  const [tab, setTab] = useState<"requests" | "pr" | "grn">("requests");
  const [columnFilters, setColumnFilters] =
    useState<StoreColumnFilters>(EMPTY_STORE_FILTERS);
  const [openFilter, setOpenFilter] = useState<StoreFilterKey | null>(null);
  const [printMode, setPrintMode] = useState<"pdf" | "manual" | null>(null);
  const closeFilter = useCallback(() => setOpenFilter(null), []);

  useEffect(() => {
    const handleClearFilters = () => {
      setColumnFilters(EMPTY_STORE_FILTERS);
      setOpenFilter(null);
    };
    window.addEventListener("store-clear-filters", handleClearFilters);
    return () =>
      window.removeEventListener("store-clear-filters", handleClearFilters);
  }, []);

  useEffect(() => {
    if (!printMode) return;

    const handleAfterPrint = () => setPrintMode(null);
    window.addEventListener("afterprint", handleAfterPrint);
    const timeout = window.setTimeout(() => window.print(), 100);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("afterprint", handleAfterPrint);
    };
  }, [printMode]);

  const [requestState, requestAction, requestPending] = useActionState(
    createStoreRequestAction,
    INITIAL_STATE
  );
  const [prState, prAction, prPending] = useActionState(
    submitStorePRForm,
    INITIAL_FORM_STATE
  );
  const [grnState, grnAction, grnPending] = useActionState(
    submitStoreGRNForm,
    INITIAL_FORM_STATE
  );
  const [expandedPdfRequestId, setExpandedPdfRequestId] = useState<
    string | null
  >(null);
  const COD_OPTIONS = ["c", "h", "r", "s"] as const;
  const MANUAL_DEPT_COLUMNS = [
    "FMSD",
    "Finance",
    "F & D",
    "Maintenance",
    "FC",
    "Admission",
    "DELL",
    "DDL",
    "ISD",
    "DBS",
    "SSD",
    "Islamic Study",
    "FEAS",
    "RIMS",
    "Exam Branch",
    "VC Office",
  ] as const;
  const DEPT_COLUMNS = MANUAL_DEPT_COLUMNS;

const [deptQuantities, setDeptQuantities] = useState<Record<string, string>>({});
const [requestRate, setRequestRate] = useState("");

const deptTotal = DEPT_COLUMNS.reduce((sum, d) => sum + Number(deptQuantities[d] || 0), 0);

const ITEM_OPTIONS: readonly string[] = [
  "Air Freshener","Air Wick Roomi","Ball Pen","Battery","Binder Clip","Bord Duster","Box File",
  "Calculator","Cell","Correction Pen","Cup","Cut File Box","Cutter Blade","Dispatch Register",
  "Drafting Pad","Dust Bin","Dust Bin Medium","Duster Cloth","Envelop Brown","Eraser",
  "Extension Lead","File Cover Plastic","File Tray","Floor Cleaning Towel","Fork Spoon","Glass",
  "Glint","Gum stick","Highlighter","Hygine Tissue Roll","Ink for Board Marker",
  "Ink for Stamp pad","Insect Killer","Lead Pencil","Letter Received Register","Marker Board",
  "Notice board","Office pin","Packing Tape","Paper clip","Paper Coloured","paper cutter",
  "Paper Pin","Paper Ream","Paper Tape","Pen Holder","Peon Book","Permanent Marker",
  "Phenyl tablet","Pointer","Posted Slip","Punch machine","Register","Ring File","Rope","Scale",
  "Scissor","Scotch Brite","Scotch Tape 1'","Scotch Tape 2'","Separator set","Seweep Acid",
  "Sharpener","Soap","Spoon","Stamp pad","Stapler Machine","Stapler Pin","surf","Table Pen",
  "Table Set","Tag colored","Tape Dispenser","Telephone Set","Thum pin","Thumb pin","Tissue Paper",
  "Tissue Roll","Towel","Uni Ball point","Wall clock","Water Dipper","X-Ray sheet"
] as const;

const DESCRIPTION_OPTIONS: readonly string[] = [
  "12\" with lid","2\"","23/10","23/13","23/15","23/8","24/6","2x3","3 N - Stock Register",
  "4 Number register","9v Power plus","A/4 size","Black","Black Piano 15ml","Black water Proof",
  "Blue","Blue Piano 15ml","Blue water proof","Champion","Cobra","Colored (Plastic)","Crystal Blue",
  "Crystal Red","Cup & Sauser","Deli Heavy Duty","Deli Medium","Deli with pinremover","Dettol",
  "Diamond 32mm","Diamond19mm","Dollar HL625","Dux","File size","gold fish / Mercury","Green",
  "Green water proof","Grey Color","Habbit","Heavy Duty","Insta","Large","Large National",
  "large owner","lemon max","Letter Dispatched","Line Register","Medium","Mercury Black",
  "Mercury Blue","Mercury Red","My clear bag","Opal 23/17","perfect/ Shakir","Piano","pkt",
  "Plastic","Plastic Dux","plastic seba","Power Plus","Power Plus AAA","Power plus for Clock",
  "Red","Red water Proof","Rice","Rose Pattle","Shakir","SK","Small","Steel","sticking pen",
  "Tea Spoon","Three Flower","White","white Fine Quality","Yello"
] as const;

  function requestItemJson(formData: FormData): string {
    const get = (name: string) => String(formData.get(name) ?? "");
    const total = Number(get("requestTotal") || 0);
    const rate = Number(get("requestRate") || 0);
    const deptQuantities: Record<string, number> = {};
    for (const d of DEPT_COLUMNS) {
      const v = Number(get(`requestDept${d.replace(/\s+/g, "")}`) || 0);
      if (v > 0) deptQuantities[d] = v;
    }
    return JSON.stringify([{
      itemName: get("requestItemName"),
      description: get("requestDescription"),
      code: get("requestCod") || undefined,
      quantity: String(total),
      unit: "pcs",
      rate: rate > 0 ? rate : undefined,
      amount: get("requestAmount") ? Number(get("requestAmount")) || undefined : (total * rate || undefined),
      departmentQuantities: deptQuantities,
    }]);
  }


  let activeBounds: { from: string; to: string } | null = null;
  if (datePreset !== "all") {
    if (datePreset === "custom") {
      if (
        customRange.from &&
        customRange.to &&
        customRange.from <= customRange.to
      ) {
        activeBounds = customRange;
      }
    } else {
      activeBounds = getDatePresetBounds(datePreset, new Date(), customRange);
    }
  }
  const requestsQ = searchQuery.trim().toLowerCase();
  const prQ = searchQuery.trim();
  const grnQ = searchQuery.trim().toLowerCase();

  const inSavedDateRange = (
    value: string | null | undefined,
    bounds: { from: string; to: string }
  ) =>
    value !== null &&
    value !== undefined &&
    value.split("T")[0] >= bounds.from &&
    value.split("T")[0] <= bounds.to;
  const matchesDateRange = (value: string | null | undefined) =>
    activeBounds === null || inSavedDateRange(value, activeBounds);
  const activeDepartmentNames = data.departments.map((item) => item.name);
  const filterOptions: Record<StoreFilterKey, string[]> = {
    prDepartment: getFilterOptions([
      ...activeDepartmentNames,
      ...data.prs.map((item) => item.departmentName),
    ]),
    prDemandDate: getFilterOptions(
      data.prs.map((item) => item.demandReceivedDate)
    ),
    prCostCenter: getFilterOptions([
      ...data.referenceValues.prCostCenter,
      ...data.prs.map((item) => item.costCenterCode),
    ]),
    prGL: getFilterOptions([
      ...data.referenceValues.prGL,
      ...data.prs.map((item) => item.glAccount),
    ]),
    prItems: getFilterOptions([
      ...data.referenceValues.prItems,
      ...data.prs.map((item) => item.itemsDescription),
    ]),
    prNumber: getFilterOptions([
      ...data.referenceValues.prNumber,
      ...data.prs.map((item) => item.prNumber),
    ]),
    grnDepartment: getFilterOptions([
      ...activeDepartmentNames,
      ...data.grns.map((item) => item.departmentName),
    ]),
    grnType: getFilterOptions([
      ...data.referenceValues.grnType,
      ...data.grns.map((item) => item.grnType),
    ]),
    grnItems: getFilterOptions([
      ...data.referenceValues.grnItems,
      ...data.grns.map((item) => item.itemsDescription),
    ]),
    grnNumber: getFilterOptions([
      ...data.referenceValues.grnNumber,
      ...data.grns.map((item) => item.grnNumber),
    ]),
    grnPONumber: getFilterOptions([
      ...data.referenceValues.grnPONumber,
      ...data.grns.map((item) => item.poNumber),
    ]),
    grnRelatedPR: getFilterOptions([
      ...data.referenceValues.prNumber,
      ...data.grns.map((item) => item.linkedPRNumber),
    ]),
  };

  const pdfRequests = data.requests.filter((item) => Boolean(item.sourcePdf));
  const manualRequests = data.requests.filter((item) => !item.sourcePdf);

  const visiblePdfRequests = pdfRequests.filter((item) =>
    matchesDateRange(item.createdAt) &&
    (!requestsQ ||
      item.referenceNo.toLowerCase().includes(requestsQ) ||
      item.requestedBy.toLowerCase().includes(requestsQ) ||
      item.sourceRequestNumber?.toLowerCase().includes(requestsQ) ||
      item.departmentName?.toLowerCase().includes(requestsQ) ||
      item.locationDepartment?.toLowerCase().includes(requestsQ) ||
      item.items.some((line) => line.itemName.toLowerCase().includes(requestsQ)))
  );
  const visibleManualRequests = manualRequests.filter((item) =>
    matchesDateRange(item.requestDate) &&
    (!requestsQ ||
      item.referenceNo.toLowerCase().includes(requestsQ) ||
      item.requestedBy.toLowerCase().includes(requestsQ) ||
      item.sourceRequestNumber?.toLowerCase().includes(requestsQ) ||
      item.departmentName?.toLowerCase().includes(requestsQ) ||
      item.locationDepartment?.toLowerCase().includes(requestsQ) ||
      item.items.some((line) => line.itemName.toLowerCase().includes(requestsQ)))
  );
  const manualRequestItems = visibleManualRequests.flatMap((item) =>
    item.items.map((line) => {
      const departmentQuantities: Record<string, number> = {
        ...line.departmentQuantities,
      };
      if (
        departmentQuantities["VC Office"] === undefined &&
        departmentQuantities["VS Office"] !== undefined
      ) {
        departmentQuantities["VC Office"] = departmentQuantities["VS Office"];
      }
      const totalQuantity = MANUAL_DEPT_COLUMNS.reduce(
        (sum, department) => sum + (departmentQuantities[department] ?? 0),
        0
      );
      const rate = line.rate ?? undefined;
      return {
        itemName: line.itemName,
        description: line.description ?? "",
        departmentQuantities,
        totalQuantity,
        rate,
        amount: (rate ?? 0) * totalQuantity,
        savedQuantity: line.quantity,
        cod: line.code ?? undefined,
        referenceNo: item.referenceNo,
        createdAt: item.createdAt,
      };
    })
  );
  const filteredManualMonths = new Set(
    visibleManualRequests
      .map((item) => item.requestDate.slice(0, 7))
      .filter((month) => /^\d{4}-\d{2}$/.test(month))
  );
  const titleMonth =
    activeBounds && activeBounds.from.slice(0, 7) === activeBounds.to.slice(0, 7)
      ? activeBounds.from
      : filteredManualMonths.size === 1
        ? `${[...filteredManualMonths][0]}-01`
        : null;
  const manualDemandMonth = titleMonth
    ? new Intl.DateTimeFormat("en-US", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${titleMonth.slice(0, 7)}-01T00:00:00Z`))
    : null;
  const manualDemandTitle = `Stationary, Housekeeping and General Items Demand${
    manualDemandMonth ? ` for the month of ${manualDemandMonth}` : ""
  }`;
  const manualDemandSheetName = manualDemandMonth
    ? `${manualDemandMonth} Demands`
    : "Manual Demands";
  const manualDemandTotals = manualRequestItems.reduce(
    (totals, row) => {
      const amount = row.amount ?? 0;
      totals.amount += amount;
      const code = row.cod?.trim().toLowerCase();
      if (code === "h" || code === "c" || code === "s" || code === "r") {
        totals.categoryAmounts[code] += amount;
      }
      return totals;
    },
    {
      amount: 0,
      categoryAmounts: { h: 0, c: 0, s: 0, r: 0 },
    }
  );
  const manualDemandSummary = [
    { label: "Total amount", amount: manualDemandTotals.amount },
    {
      label: "Household",
      amount: manualDemandTotals.categoryAmounts.h,
    },
    {
      label: "Crockery Total",
      amount: manualDemandTotals.categoryAmounts.c,
    },
    {
      label: "Stationary Total",
      amount: manualDemandTotals.categoryAmounts.s,
    },
    {
      label: "Repair & maint total",
      amount: manualDemandTotals.categoryAmounts.r,
    },
  ];
  const classifiedAmountTotal = Object.values(
    manualDemandTotals.categoryAmounts
  ).reduce((sum, amount) => sum + amount, 0);
  const manualDemandDashboardSummary = [
    { label: "C — Crockery", amount: manualDemandTotals.categoryAmounts.c },
    { label: "H — Household", amount: manualDemandTotals.categoryAmounts.h },
    {
      label: "R — Repairs & maintenance",
      amount: manualDemandTotals.categoryAmounts.r,
    },
    { label: "S — Stationary", amount: manualDemandTotals.categoryAmounts.s },
    { label: "C + H + R + S total", amount: classifiedAmountTotal },
    { label: "Overall manual total", amount: manualDemandTotals.amount },
  ];
  const hasUnallocatedManualDemand = manualRequestItems.some(
    (row) => row.totalQuantity === 0 && row.savedQuantity > 0
  );
  const visiblePRs = data.prs.filter((item) =>
    matchesDateRange(item.demandReceivedDate) &&
    valueMatchesFilter(columnFilters.prDepartment, item.departmentName) &&
    valueMatchesFilter(
      columnFilters.prDemandDate,
      item.demandReceivedDate,
      normalizeDateFilterValue
    ) &&
    valueMatchesFilter(columnFilters.prCostCenter, item.costCenterCode) &&
    valueMatchesFilter(columnFilters.prGL, item.glAccount) &&
    valueMatchesFilter(columnFilters.prItems, item.itemsDescription) &&
    valueMatchesFilter(columnFilters.prNumber, item.prNumber) &&
    matchesSearch(prQ, [
      item.referenceNo,
      item.demandReceivedDate,
      item.departmentName,
      item.costCenterCode,
      item.glAccount,
      item.itemsDescription,
      item.amount,
      item.prNumber,
      item.sentBackDate,
      item.remarks,
    ])
  );
  const visibleGRNs = data.grns.filter((item) =>
    matchesDateRange(item.invoiceReceivedDate) &&
    valueMatchesFilter(columnFilters.grnDepartment, item.departmentName) &&
    valueMatchesFilter(columnFilters.grnType, item.grnType) &&
    valueMatchesFilter(columnFilters.grnItems, item.itemsDescription) &&
    valueMatchesFilter(columnFilters.grnNumber, item.grnNumber) &&
    valueMatchesFilter(columnFilters.grnPONumber, item.poNumber) &&
    valueMatchesFilter(columnFilters.grnRelatedPR, item.linkedPRNumber) &&
    (!grnQ ||
      item.referenceNo.toLowerCase().includes(grnQ) ||
      item.grnNumber?.toLowerCase().includes(grnQ) ||
      item.poNumber?.toLowerCase().includes(grnQ) ||
      item.linkedPRNumber?.toLowerCase().includes(grnQ) ||
      item.departmentName?.toLowerCase().includes(grnQ) ||
      item.itemsDescription?.toLowerCase().includes(grnQ))
  );

  function setFilterValues(key: StoreFilterKey, values: string[] | null) {
    setColumnFilters((current) => ({ ...current, [key]: values }));
  }

  function renderColumnFilter(key: StoreFilterKey, label: string) {
    const hasSavedRecords = tab === "pr" ? data.prs.length > 0 : data.grns.length > 0;
    if (!hasSavedRecords || filterOptions[key].length === 0) return null;
    return (
      <ColumnValueFilter
        title={label}
        options={filterOptions[key]}
        selectedValues={columnFilters[key]}
        open={openFilter === key}
        onToggle={() => setOpenFilter((current) => current === key ? null : key)}
        onClose={closeFilter}
        onChange={(values) => setFilterValues(key, values)}
        formatLabel={key === "prDemandDate" ? formatDatePK : undefined}
      />
    );
  }

  function downloadWorkbook(filename: string, workbook: Uint8Array) {
    const workbookBuffer = new ArrayBuffer(workbook.byteLength);
    new Uint8Array(workbookBuffer).set(workbook);
    const blob = new Blob([workbookBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportPdfDemands() {
    const requestRows: StoreExportCell[][] = visiblePdfRequests.map((item) => [
      item.referenceNo,
      item.sourceRequestNumber,
      item.sourcePdf?.fileName ?? null,
      item.createdAt,
      item.requestDate,
      item.deliveryServiceDate,
      item.requestedBy,
      item.designation,
      item.locationDepartment ?? item.departmentName,
      item.approvalProgress,
      item.status,
      item.remarks,
    ]);
    const itemRows: StoreExportCell[][] = visiblePdfRequests.flatMap((item) =>
      item.items.map((line, index) => [
        item.referenceNo,
        item.sourceRequestNumber,
        index + 1,
        line.itemName,
        line.description,
        line.quantity,
        line.unit,
        line.estimatedCost,
        line.budgetHead,
        line.availableBudget,
        line.budgetType,
      ])
    );
    const approvalRows: StoreExportCell[][] = visiblePdfRequests.flatMap(
      (item) =>
        item.approvalHistory.map((entry) => [
          item.referenceNo,
          item.sourceRequestNumber,
          entry.approverName,
          entry.approverRole,
          entry.status,
          entry.dateTime,
          entry.approvalRemarks,
          entry.updateRemarks,
        ])
    );

    downloadWorkbook(
      `store-pdf-demands-${today}.xlsx`,
      buildStoreWorkbook([
        {
          sheetName: "Requests",
          title: "PDF Demand Requests",
          headers: [
            "Dashboard Ref",
            "Request ID",
            "Source PDF File",
            "Upload Date",
            "Request Date",
            "Delivery/Service Date",
            "Initiated By",
            "Designation",
            "Location/Department",
            "Approval Progress",
            "Status",
            "End User Remarks",
          ],
          rows: requestRows,
          dateColumns: [3, 4, 5],
          wrapText: true,
        },
        {
          sheetName: "Items",
          title: "PDF Demand Item Details",
          headers: [
            "Dashboard Ref",
            "Request ID",
            "S/No",
            "Item",
            "Description",
            "Qty",
            "Unit",
            "Est. Cost",
            "Budget Head",
            "Available Budget",
            "Budget Type",
          ],
          rows: itemRows,
          amountColumns: [7],
          wrapText: true,
        },
        {
          sheetName: "Approval History",
          title: "PDF Demand Approval History",
          headers: [
            "Dashboard Ref",
            "Request ID",
            "Approver Name",
            "Approver Role",
            "Status",
            "Date & Time",
            "Approval Remarks",
            "Update Remarks",
          ],
          rows: approvalRows,
          wrapText: true,
        },
      ])
    );
  }

  function exportManualDemands() {
    const headers = [
      "S/No",
      "Item",
      "Description",
      ...MANUAL_DEPT_COLUMNS,
      "Total",
      "Rate",
      "Amount",
      "Cod",
    ];
    const rows: StoreExportCell[][] = manualRequestItems.map((row, index) => {
      const rowNumber = index + 3;
      const totalFormula = MANUAL_DEPT_COLUMNS.map((_, departmentIndex) =>
        `${String.fromCharCode(68 + departmentIndex)}${rowNumber}`
      ).join("+");
      const rateCell: StoreExportCell =
        row.itemName === "Register" &&
        row.description === "3 N - Stock Register" &&
        row.rate === 345
          ? { formula: "115*3", result: 345 }
          : row.itemName === "Register" &&
              row.description === "Letter Dispatched" &&
              row.rate === 460
            ? { formula: "115*4", result: 460 }
            : row.rate ?? null;
      return [
        index === 0
          ? 1
          : {
              formula: `1+A${rowNumber - 1}`,
              result: index + 1,
            },
        row.itemName,
        row.description,
        ...MANUAL_DEPT_COLUMNS.map(
          (department) => row.departmentQuantities[department] ?? null
        ),
        { formula: totalFormula, result: row.totalQuantity },
        rateCell,
        { formula: `U${rowNumber}*T${rowNumber}`, result: row.amount ?? 0 },
        row.cod ?? null,
      ];
    });
    const summaryRow = (
      label: string,
      amount: StoreExportCell
    ): StoreExportCell[] => {
      const cells: StoreExportCell[] = Array(headers.length).fill(null);
      cells[19] = label;
      cells[21] = amount;
      return cells;
    };
    const signatureRow = (
      label: string,
      value: string
    ): StoreExportCell[] => {
      const cells: StoreExportCell[] = Array(headers.length).fill(null);
      cells[0] = label;
      cells[1] = value;
      return cells;
    };
    const lastDataRow = rows.length + 2;
    const categoryCodes = ["h", "c", "s", "r"] as const;
    const footerRows = [
      ...manualDemandSummary.map(({ label, amount }, index) => {
        if (rows.length === 0) return summaryRow(label, amount);
        let formula: StoreExportFormula;
        if (index === 0) {
          formula = {
            formula: `SUBTOTAL(109,V3:V${lastDataRow})`,
            result: amount,
          };
        } else {
          const categoryCode = categoryCodes[index - 1];
          if (!categoryCode) {
            throw new Error(`Missing category code for summary row "${label}".`);
          }
          formula = {
            formula: `SUMIF($W$3:$W$${lastDataRow},"${categoryCode}",$V$3:$V$${lastDataRow})`,
            result: amount,
          };
        }
        return summaryRow(label, formula);
      }),
      signatureRow("Initiated By:", "Deputy Manager FMSD"),
      signatureRow("", "Senior Manager FMSD"),
    ];

    downloadWorkbook(
      `store-manual-demands-${today}.xlsx`,
      buildStoreRegisterWorkbook({
        sheetName: manualDemandSheetName,
        title: manualDemandTitle,
        headers,
        rows,
        dateColumns: [],
        amountColumns: [20, 21],
        footerRows,
        footerSummaryRows: manualDemandSummary.length,
        columnWidthOverrides: { 19: 12, 20: 12, 21: 18 },
        fitToPage: true,
        wrapText: true,
      })
    );
  }

  function exportSavedRegister() {
    const isPR = tab === "pr";
    const headers = isPR
      ? [
          "S/No",
          "Demand Receiving Date from Procurement for PR",
          "Required for Department",
          "PR Cost Center",
          "PR GL",
          "Items",
          "PR Amount",
          "PR Number",
          "Demand Send Back to Procurement on",
          "Remarks if any",
        ]
      : [
          "S/No",
          "Invoice Received for GRN on",
          "Required for Deptt",
          "GRN Type",
          "Items",
          "GRN Number",
          "GRN Amount",
          "PO Number",
          "Invoice Send Back to Procurement on",
          "Remarks if any",
        ];
    const rows: StoreExportCell[][] = isPR
      ? visiblePRs.map((item, index) => [
          index + 1,
          item.demandReceivedDate,
          item.departmentName,
          item.costCenterCode,
          item.glAccount,
          item.itemsDescription,
          item.amount,
          item.prNumber,
          item.sentBackDate,
          item.remarks,
        ])
      : visibleGRNs.map((item, index) => [
          index + 1,
          item.invoiceReceivedDate,
          item.departmentName,
          item.grnType,
          item.itemsDescription,
          item.grnNumber,
          item.amount,
          item.poNumber,
          item.sentBackDate,
          item.remarks,
        ]);
    const workbook = buildStoreRegisterWorkbook({
      sheetName: isPR ? "PR Initiating" : "GRN",
      headers,
      rows,
      dateColumns: isPR ? [1, 8] : [1, 8],
      amountColumns: [6],
    });
    downloadWorkbook(`store-${isPR ? "pr" : "grn"}-${today}.xlsx`, workbook);
  }

  function clearSavedFilters() {
    setColumnFilters(EMPTY_STORE_FILTERS);
    setOpenFilter(null);
    setSearchQuery("");
    setDatePreset("all");
    setCustomRange({ from: "", to: "" });
  }

  function openStoreTab(nextTab: "requests" | "pr" | "grn") {
    if (nextTab === tab) return;
    setPrintMode(null);
    clearSavedFilters();
    setExpandedPdfRequestId(null);
    setTab(nextTab);
    router.refresh();
  }

  const requestCount = data.requests.filter((item) => item.status !== "cancelled").length;
  const pendingIssueCount = data.requests.filter(
    (item) => item.status !== "cancelled" && item.physicalIssueStatus !== "issued"
  ).length;
  const currentFilterKeys: readonly StoreFilterKey[] =
    tab === "pr" ? PR_FILTER_KEYS : GRN_FILTER_KEYS;
  const activeColumnFilterCount = currentFilterKeys.filter(
    (key) => columnFilters[key] !== null
  ).length;
  const visibleRegisterRows =
    tab === "pr" ? visiblePRs : tab === "grn" ? visibleGRNs : [];
  const visibleCount =
    tab === "requests"
      ? visiblePdfRequests.length + visibleManualRequests.length
      : tab === "pr"
        ? visiblePRs.length
        : visibleGRNs.length;
  const totalCount =
    tab === "requests"
      ? pdfRequests.length + manualRequests.length
      : tab === "pr"
        ? data.prs.length
        : data.grns.length;
  const dateFilterBasis =
    tab === "requests"
      ? "PDF upload date / manual request date"
      : tab === "pr"
        ? "PR demand received date"
        : "GRN invoice received date";

  function renderSavedRecordsToolbar(totalCount: number) {
    if (totalCount === 0) return null;
    return (
      <div className="store-screen-only flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
        <div>
          <p className="text-xs font-medium text-slate-700">
            Showing {visibleRegisterRows.length} of {totalCount} saved{" "}
            {tab === "pr" ? "PR" : "GRN"} records
          </p>
          <p className="text-[11px] text-slate-500">
            Download and Print include only the rows shown below.
            {activeColumnFilterCount > 0
              ? ` ${activeColumnFilterCount} column filter${activeColumnFilterCount === 1 ? "" : "s"} active.`
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Print only
          </button>
          <button
            type="button"
            onClick={exportSavedRegister}
            title="Download the rows currently shown below as Excel"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-2 text-xs font-medium text-white hover:bg-[#163a5c]"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </button>
        </div>
      </div>
    );
  }

  return (
    <main
      className={cn(
        "space-y-5",
        (tab !== "requests" || printMode !== null) && "store-print-ready",
        printMode === "pdf" && "store-demand-pdf-ready",
        printMode === "manual" && "store-demand-manual-ready"
      )}
    >
      {tab !== "requests" && (
        <>
          <div className="store-print-header">
            <h1>
              Administration Department Dashboard | Riphah International
              University
            </h1>
          </div>
          <div className="store-print-footer">
            Admin_Dashboard/Store Shakeel Ahmed
          </div>
        </>
      )}
      {tab === "requests" && printMode === "pdf" && (
        <section className="store-register-print-target store-demand-print-target store-demand-pdf-print">
          {visiblePdfRequests.length > 0 ? (
            visiblePdfRequests.map(renderPdfDemandPrint)
          ) : (
            <p>No PDF demands match the active filters.</p>
          )}
        </section>
      )}
      {tab === "requests" && printMode === "manual" && (
        <section className="store-register-print-target store-demand-print-target store-demand-manual-print">
          <header className="store-manual-print-heading">
            <h1>{manualDemandTitle}</h1>
          </header>
          <table className="store-demand-manual-table">
            <thead>
              <tr>
                {[
                  "S/No",
                  "Item",
                  "Description",
                  ...MANUAL_DEPT_COLUMNS,
                  "Total",
                  "Rate",
                  "Amount",
                  "Cod",
                ].map((header) => (
                  <th key={header}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {manualRequestItems.length > 0 ? (
                manualRequestItems.map((row, index) => (
                  <tr key={`${row.referenceNo}:${index}`}>
                    <td>{index + 1}</td>
                    <td>{row.itemName}</td>
                    <td>{row.description}</td>
                    {MANUAL_DEPT_COLUMNS.map((department) => (
                      <td key={department}>
                        {row.departmentQuantities[department] ?? ""}
                      </td>
                    ))}
                    <td>{row.totalQuantity}</td>
                    <td>{row.rate ?? ""}</td>
                    <td>{row.amount ?? ""}</td>
                    <td>{row.cod ?? ""}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={23}>No manual demands match the active filters.</td>
                </tr>
              )}
            </tbody>
            <tfoot>
              {manualDemandSummary.map(({ label, amount }, index) => (
                <tr
                  key={label}
                  className={
                    index === 0
                      ? "store-manual-summary-row store-manual-summary-total"
                      : "store-manual-summary-row store-manual-summary-category"
                  }
                >
                  <td colSpan={19} />
                  <td colSpan={2}>{label}</td>
                  <td>{amount.toFixed(2)}</td>
                  <td />
                </tr>
              ))}
              <tr>
                <td colSpan={3}>Initiated By: Deputy Manager FMSD</td>
                <td colSpan={20} />
              </tr>
              <tr>
                <td colSpan={3} />
                <td colSpan={20}>Senior Manager FMSD</td>
              </tr>
            </tfoot>
          </table>
        </section>
      )}
      {data.error && (
        <div className="store-screen-only rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {data.error}
        </div>
      )}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          ["Department requests", requestCount],
          ["Awaiting full issue", pendingIssueCount],
          ["PR / GRN records", data.prs.length + data.grns.length],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap gap-2">
        {(["requests", "pr", "grn"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => openStoreTab(item)}
            className={cn(
              "rounded-lg px-3 py-2 text-sm",
              tab === item
                ? "bg-[#0F2942] text-white"
                : "border border-slate-200 bg-white text-slate-700"
            )}
          >
            {item === "requests"
              ? "Department Requests"
              : item === "pr"
                ? "PR Initiating"
                : "GRN"}
          </button>
        ))}
      </div>

      <p className="store-screen-only text-[11px] text-slate-500">
          Showing {visibleCount} of {totalCount} saved records
          {datePreset === "custom" && !activeBounds
            ? " · Select a valid start and end date to apply the custom range."
            : activeBounds
              ? ` · ${dateFilterBasis}: ${activeBounds.from} to ${activeBounds.to}`
              : " · All dates"}
      </p>

      {tab === "requests" && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-600">
            This register records the requesting department and whether the Store
            physically issued the requested items. Changing issue status does not
            adjust inventory.
          </p>
          {data.demandImportsError && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {data.demandImportsError}
            </div>
          )}
          <DemandPdfManager
            imports={data.demandImports}
            user={user}
            canWrite={canWrite}
          />
          {canWrite && (
            <form
              action={(formData) => {
                formData.set("items", requestItemJson(formData));
                return requestAction(formData);
              }}
              className="grid gap-3 md:grid-cols-3"
            >
              <div className="md:col-span-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <Field label="Item" hint="Select from the list or type a new item.">
                  <TypedSelectField
                    name="requestItemName"
                    options={ITEM_OPTIONS}
                    placeholder="Select or type item"
                    required
                    maxLength={160}
                  />
                </Field>
                <Field label="Description (optional)" hint="Select from the list or type a new description.">
                  <TypedSelectField
                    name="requestDescription"
                    options={DESCRIPTION_OPTIONS}
                    placeholder="Select or type description"
                    maxLength={500}
                  />
                </Field>
                <Field label="Cod" hint="c = crockery, h = housekeeping, r = repairs & maintenance, s = stationary.">
                  <TypedSelectField
                    name="requestCod"
                    options={COD_OPTIONS}
                    placeholder="Select or type code"
                    maxLength={10}
                  />
                </Field>
                {DEPT_COLUMNS.map((d) => (
                  <Field key={d} label={d}>
                    <input
                      name={`requestDept${d.replace(/\s+/g, "")}`}
                      inputMode="decimal"
                      value={deptQuantities[d] ?? ""}
                      onChange={(e) => {
                        setDeptQuantities({ ...deptQuantities, [d]: e.target.value });
                      }}
                      className={inputClass}
                    />
                  </Field>
                ))}
                <Field label="Total">
                  <input name="requestTotal" inputMode="decimal" value={String(deptTotal)} readOnly className={inputClass} />
                </Field>
                <Field label="Rate">
                  <input
                    name="requestRate"
                    inputMode="decimal"
                    value={requestRate}
                    onChange={(e) => setRequestRate(e.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Amount">
                  <input
                    name="requestAmount"
                    inputMode="decimal"
                    value={String((deptTotal * Number(requestRate || 0)).toFixed(2))}
                    readOnly
                    className={inputClass}
                  />
                </Field>
              </div>
              {deptTotal <= 0 && (
                <p className="text-xs text-amber-700 md:col-span-3" role="status">
                  Enter a quantity for at least one department before recording this demand.
                </p>
              )}
              <Field label="Remarks (optional)">
                <input name="remarks" placeholder="Optional note" className={inputClass} />
              </Field>
              <button
                disabled={requestPending || deptTotal <= 0}
                className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50 md:col-span-3 md:justify-self-start"
              >
                {requestPending ? "Saving..." : "Record request"}
              </button>
            </form>
          )}
          <StoreFeedbackToast state={requestState} />
          {visiblePdfRequests.length > 0 || pdfRequests.length > 0 ? (
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">PDF Entry Demands</h3>
                  <p className="text-xs text-slate-500">
                    Demands uploaded as PDF and confirmed from Cloudinary.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPrintMode("pdf")}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print
                  </button>
                  <button
                    type="button"
                    onClick={exportPdfDemands}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Download Excel
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Dashboard ref / date</th>
                      <th className="px-3 py-3">Request ID</th>
                      <th className="px-3 py-3">Request Date</th>
                      <th className="px-3 py-3">Delivery Date</th>
                      <th className="px-3 py-3">Initiated By</th>
                      <th className="px-3 py-3">Items Description</th>
                      <th className="px-3 py-3 text-center">Qty</th>
                      <th className="px-3 py-3 text-center">Approvals</th>
                      <th className="px-3 py-3">View PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visiblePdfRequests.map((item) => (
                      <React.Fragment key={item.id}>
                        <tr
                          key={`${item.id}:main`}
                          className="hover:bg-slate-50 cursor-pointer"
                          onClick={() =>
                            setExpandedPdfRequestId(
                              expandedPdfRequestId === item.id ? null : item.id
                            )
                          }
                        >
                          <td className="px-4 py-3">
                            <strong>{item.referenceNo}</strong><br />
                            {formatDatePK(item.createdAt)}
                          </td>
                          <td className="px-3 py-3">
                            {item.sourceRequestNumber ?? "—"}
                          </td>
                          <td className="px-3 py-3">
                            {formatDatePK(item.requestDate)}
                          </td>
                          <td className="px-3 py-3">
                            {item.deliveryServiceDate
                              ? formatDatePK(item.deliveryServiceDate)
                              : "—"}
                          </td>
                          <td className="px-3 py-3">{item.requestedBy}</td>
                          <td className="px-3 py-3">
                            {item.items.map((line) => (
                              <div key={line.id} className="mb-1 last:mb-0 text-sm">
                                {line.itemName}{line.description
                                  ? ` — ${line.description}`
                                  : ""}
                              </div>
                            ))}
                          </td>
                          <td className="px-3 py-3 text-center">
                            {item.items.reduce(
                              (sum, line) => sum + line.quantity,
                              0
                            )}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span className={cn(
                              "text-[11px] font-semibold uppercase px-2 py-0.5 rounded",
                              item.approvalProgress === 0
                                ? "text-amber-600 bg-amber-50"
                                : item.approvalProgress >= 5
                                  ? "text-emerald-600 bg-emerald-50"
                                  : "text-blue-600 bg-blue-50"
                            )}>
                              {item.approvalProgress}/5
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            {item.sourcePdf ? (
                              <a
                                href={`/api/store/demand-files/${item.sourcePdf!.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-medium text-[#0F2942] underline text-sm"
                              >
                                View PDF
                              </a>
                            ) : (
                              <span className="text-xs text-slate-400 italic">
                                —
                              </span>
                            )}
                          </td>
                        </tr>
                        {expandedPdfRequestId === item.id && (
                          <tr key={`${item.id}:expanded`} className="bg-slate-50">
                            <td colSpan={9} className="px-4 py-4">
                              <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
                                <div className="grid gap-3 md:grid-cols-3">
                                  <div className="space-y-1">
                                    <p className="text-xs font-semibold text-slate-500 uppercase">
                                      Dashboard Ref
                                    </p>
                                    <p className="text-sm text-slate-900">
                                      {item.referenceNo}
                                    </p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-xs font-semibold text-slate-500 uppercase">
                                      Request ID
                                    </p>
                                    <p className="text-sm text-slate-900">
                                      {item.sourceRequestNumber ?? "—"}
                                    </p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-xs font-semibold text-slate-500 uppercase">
                                      Upload Date
                                    </p>
                                    <p className="text-sm text-slate-900">
                                      {formatDatePK(item.createdAt)}
                                    </p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-xs font-semibold text-slate-500 uppercase">
                                      Request Date
                                    </p>
                                    <p className="text-sm text-slate-900">
                                      {formatDatePK(item.requestDate)}
                                    </p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-xs font-semibold text-slate-500 uppercase">
                                      Delivery / Service Date
                                    </p>
                                    <p className="text-sm text-slate-900">
                                      {item.deliveryServiceDate
                                        ? formatDatePK(item.deliveryServiceDate)
                                        : "—"}
                                    </p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-xs font-semibold text-slate-500 uppercase">
                                      Initiated By
                                    </p>
                                    <p className="text-sm text-slate-900">
                                      {item.requestedBy}
                                    </p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-xs font-semibold text-slate-500 uppercase">
                                      Designation
                                    </p>
                                    <p className="text-sm text-slate-900">
                                      {item.designation ?? "—"}
                                    </p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-xs font-semibold text-slate-500 uppercase">
                                      Location / Department
                                    </p>
                                    <p className="text-sm text-slate-900">
                                      {item.locationDepartment ??
                                        item.departmentName ??
                                        "—"}
                                    </p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-xs font-semibold text-slate-500 uppercase">
                                      Approval Progress
                                    </p>
                                    <p className="text-sm text-slate-900">
                                      {item.approvalProgress}/5
                                    </p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-xs font-semibold text-slate-500 uppercase">
                                      Status
                                    </p>
                                    <p className="text-sm text-slate-900">
                                      {item.status}
                                    </p>
                                  </div>
                                  {item.remarks && (
                                    <div className="space-y-1 md:col-span-2">
                                      <p className="text-xs font-semibold text-slate-500 uppercase">
                                        Remarks
                                      </p>
                                      <p className="text-sm text-slate-900">
                                        {item.remarks}
                                      </p>
                                    </div>
                                  )}
                                </div>
                                {item.items.length > 0 && (
                                  <div className="md:col-span-3">
                                    <p className="text-xs font-semibold text-slate-500 uppercase mb-1">
                                      Item Details
                                    </p>
                                    <table className="w-full text-left text-xs">
                                      <thead className="bg-slate-100">
                                        <tr>
                                          <th className="px-2 py-1">Item</th>
                                          <th className="px-2 py-1">Description</th>
                                          <th className="px-2 py-1 text-center">Qty</th>
                                          <th className="px-2 py-1 text-center">Unit</th>
                                          <th className="px-2 py-1 text-right">Est. Cost</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {item.items.map((line) => (
                                          <tr key={line.id}>
                                            <td className="px-2 py-1">
                                              {line.itemName}
                                            </td>
                                            <td className="px-2 py-1">
                                              {line.description ?? "—"}
                                            </td>
                                            <td className="px-2 py-1 text-center">
                                              {formatQuantity(line.quantity)}
                                            </td>
                                            <td className="px-2 py-1 text-center">
                                              {line.unit}
                                            </td>
                                            <td className="px-2 py-1 text-right">
                                              {line.estimatedCost === null
                                                ? "0.00"
                                                : formatMoney(
                                                    line.estimatedCost
                                                  ).replace("PKR ", "")}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                                {item.approvalHistory.length > 0 && (
                                  <div className="md:col-span-3">
                                    <p className="text-xs font-semibold text-slate-500 uppercase mb-1">
                                      Approval History
                                    </p>
                                    <table className="w-full text-left text-xs">
                                      <thead className="bg-slate-100">
                                        <tr>
                                          <th className="px-2 py-1">Approver</th>
                                          <th className="px-2 py-1">Role</th>
                                          <th className="px-2 py-1 text-center">Status</th>
                                          <th className="px-2 py-1">Date & Time</th>
                                          <th className="px-2 py-1">Remarks</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {item.approvalHistory.map(
                                          (entry, histIndex) => (
                                            <tr key={histIndex}>
                                              <td className="px-2 py-1">
                                                {entry.approverName}
                                              </td>
                                              <td className="px-2 py-1">
                                                {entry.approverRole}
                                              </td>
                                              <td className="px-2 py-1 text-center">
                                                <span className={cn(
                                                  "text-[11px] font-semibold uppercase px-1 py-0.5 rounded",
                                                  entry.status === "approved"
                                                    ? "text-emerald-600 bg-emerald-50"
                                                    : entry.status === "pending"
                                                      ? "text-amber-600 bg-amber-50"
                                                      : "text-red-600 bg-red-50"
                                                )}>
                                                  {entry.status}
                                                </span>
                                              </td>
                                              <td className="px-2 py-1">
                                                {entry.dateTime}
                                              </td>
                                              <td className="px-2 py-1">
                                                {entry.approvalRemarks ?? "—"}
                                              </td>
                                            </tr>
                                          )
                                        )}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                                <p className="text-[11px] text-slate-400 italic text-center">
                                  Click the row again to collapse details.
                                </p>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                    {visiblePdfRequests.length === 0 && (
                      <tr>
                        <td colSpan={9} className="px-4 py-8 text-center text-sm text-slate-500">
                          {pdfRequests.length === 0
                            ? "No PDF entry demands have been saved yet."
                            : "No PDF entry demands match the selected date range, search, and column filters."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {visibleManualRequests.length > 0 || manualRequests.length > 0 ? (
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {manualDemandTitle}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Manual entry demands — quantities by department.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPrintMode("manual")}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print
                  </button>
                  <button
                    type="button"
                    onClick={exportManualDemands}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Download Excel
                  </button>
                </div>
              </div>
              {hasUnallocatedManualDemand && (
                <p
                  className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
                  role="status"
                >
                  Some saved entries have a quantity but no department allocations.
                  Their formula-based totals are shown as zero; add the missing
                  department quantities to correct them.
                </p>
              )}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                {manualDemandDashboardSummary.map(({ label, amount }) => (
                  <div
                    key={label}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3"
                  >
                    <p className="text-xs font-medium text-slate-500">{label}</p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {formatMoney(amount)}
                    </p>
                  </div>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Dashboard ref / date</th>
                      <th className="px-2 py-2 text-center">S/No</th>
                      <th className="px-2 py-2 text-center">Item</th>
                      <th className="px-2 py-2 text-center">Description</th>
                      {MANUAL_DEPT_COLUMNS.map((department) => (
                        <th key={department} className="px-2 py-2 text-center">
                          {department}
                        </th>
                      ))}
                      <th className="px-2 py-2 text-center text-right">Total</th>
                      <th className="px-2 py-2 text-center text-right">Rate</th>
                      <th className="px-2 py-2 text-center text-right">Amount</th>
                      <th className="px-2 py-2 text-center">Cod</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {manualRequestItems.map((row, index) => (
                      <tr key={index} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <strong>{row.referenceNo}</strong><br />
                          {formatDatePK(row.createdAt)}
                        </td>
                        <td className="px-2 py-2 text-center text-xs">{index + 1}</td>
                        <td className="px-2 py-2 text-left text-xs">{row.itemName}</td>
                        <td className="px-2 py-2 text-left text-xs">{row.description}</td>
                        {MANUAL_DEPT_COLUMNS.map((dept) => (
                          <td
                            key={dept}
                            className="px-2 py-2 text-center text-xs"
                          >
                            {row.departmentQuantities[dept] ?? "—"}
                          </td>
                        ))}
                        <td className="px-2 py-2 text-center text-xs font-semibold">
                          {row.totalQuantity}
                        </td>
                        <td className="px-2 py-2 text-right text-xs">
                          {row.rate !== undefined ? row.rate.toFixed(2) : "—"}
                        </td>
                        <td className="px-2 py-2 text-right text-xs">
                          {row.amount !== undefined ? row.amount.toFixed(2) : "—"}
                        </td>
                        <td className="px-2 py-2 text-center text-xs">
                          {row.cod ?? "—"}
                        </td>
                      </tr>
                    ))}
                    {manualRequestItems.length === 0 && (
                      <tr>
                        <td colSpan={24} className="px-4 py-8 text-center text-sm text-slate-500">
                          {manualRequests.length === 0
                            ? "No manual entry demands have been saved yet."
                            : "No manual entry demands match the selected date range, search, and column filters."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </section>
      )}

      {tab === "pr" && canWrite && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Record PR</h2>
          <form key={prState.saveCount} action={prAction} className="grid gap-3 md:grid-cols-3">
            <Field label="Demand received date from Procurement">
              <input name="demandReceivedDate" type="date" defaultValue={today} required className={inputClass} />
            </Field>
            <Field label="Required for department" hint="Type to search or select a department.">
              <DepartmentTypedSelectField
                name="departmentId"
                departments={data.departments}
              />
            </Field>
            <Field label="PR Cost Center" hint="Select a suggestion or type a new value.">
              <TypedSelectField
                name="costCenterCode"
                options={filterOptions.prCostCenter}
                placeholder="Select or type cost center"
              />
            </Field>
            <Field label="PR GL" hint="Select a suggestion or type a new value.">
              <TypedSelectField
                name="glAccount"
                options={filterOptions.prGL}
                placeholder="Select or type PR GL"
              />
            </Field>
            <Field label="Items" hint="Select a suggestion or type a new value.">
              <TypedSelectField
                name="itemsDescription"
                options={filterOptions.prItems}
                placeholder="Select or type item"
                required
                maxLength={2000}
              />
            </Field>
            <Field label="PR Amount">
              <input name="amount" required inputMode="decimal" className={inputClass} />
            </Field>
            <Field label="PR Number (when assigned)" hint="Select a suggestion or type a new value.">
              <TypedSelectField
                name="prNumber"
                options={filterOptions.prNumber}
                placeholder="Select or type PR number"
              />
            </Field>
            <Field label="Demand sent back to Procurement on (optional)">
              <input name="sentBackDate" type="date" className={inputClass} />
            </Field>
            <Field label="Remarks (optional)">
              <input name="remarks" className={inputClass} />
            </Field>
            <button
              disabled={prPending}
              className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm text-white md:col-span-3 md:justify-self-start"
            >
              {prPending ? "Saving..." : "Record PR"}
            </button>
          </form>
          <StoreFeedbackToast state={prState} />
        </section>
      )}

      {tab === "pr" && (
        <section className="store-register-print-target space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div className="store-screen-only">
            <h2 className="text-base font-semibold text-slate-900">Saved PR records</h2>
            <p className="text-xs text-slate-500">
              Apply filters below to find specific saved records; Download and Print only include the rows shown.
            </p>
          </div>
          {renderSavedRecordsToolbar(data.prs.length)}
          <div className="overflow-x-auto store-register-table-wrap">
            <table className="w-full text-left text-sm store-register-table">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-3">S/No</th>
                  <th className="store-print-hide px-3 py-3">Dashboard reference</th>
                  <th className="px-3 py-3">
                    <span className="store-screen-only">Demand receiving date</span>
                    <span className="store-print-label">
                      Demand Receiving Date from Procurement for PR
                    </span>
                    {renderColumnFilter("prDemandDate", "demand receiving date")}
                  </th>
                  <th className="px-3 py-3">
                    <span className="store-screen-only">Required for department</span>
                    <span className="store-print-label">Required for Department</span>
                    {renderColumnFilter("prDepartment", "department")}
                  </th>
                  <th className="px-3 py-3">
                    PR Cost Center
                    {renderColumnFilter("prCostCenter", "PR Cost Center")}
                  </th>
                  <th className="px-3 py-3">
                    PR GL
                    {renderColumnFilter("prGL", "PR GL")}
                  </th>
                  <th className="px-3 py-3">
                    Items
                    {renderColumnFilter("prItems", "items")}
                  </th>
                  <th className="px-3 py-3 text-right">PR Amount</th>
                  <th className="px-3 py-3">
                    PR Number
                    {renderColumnFilter("prNumber", "PR Number")}
                  </th>
                  <th className="px-3 py-3">
                    <span className="store-screen-only">Sent back to Procurement</span>
                    <span className="store-print-label">
                      Demand Send Back to Procurement on
                    </span>
                  </th>
                  <th className="px-3 py-3">
                    <span className="store-screen-only">Remarks</span>
                    <span className="store-print-label">Remarks if any</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visiblePRs.map((item, index) => (
                  <tr key={item.id} className="align-top hover:bg-slate-50">
                    <td className="px-3 py-3">{index + 1}</td>
                    <td className="store-print-hide px-3 py-3">{item.referenceNo}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {formatDatePK(item.demandReceivedDate)}
                    </td>
                    <td className="px-3 py-3">{item.departmentName ?? "—"}</td>
                    <td className="px-3 py-3">{item.costCenterCode ?? "—"}</td>
                    <td className="px-3 py-3">{item.glAccount ?? "—"}</td>
                    <td className="min-w-48 px-3 py-3 whitespace-pre-wrap">
                      {item.itemsDescription ?? "—"}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      {formatMoney(item.amount)}
                    </td>
                    <td className="px-3 py-3">{item.prNumber ?? "Pending"}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {item.sentBackDate ? formatDatePK(item.sentBackDate) : "—"}
                    </td>
                    <td className="min-w-32 px-3 py-3 whitespace-pre-wrap">
                      {item.remarks ?? "—"}
                    </td>
                  </tr>
                ))}
                {visiblePRs.length === 0 && (
                  <tr>
                    <td colSpan={11} className="px-3 py-8 text-center text-sm text-slate-500">
                      {data.prs.length === 0
                        ? "No PR records have been saved yet."
                        : "No PR records match the selected date range, search, and column filters."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "grn" && canWrite && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Record GRN</h2>
          <form key={grnState.saveCount} action={grnAction} className="grid gap-3 md:grid-cols-3">
            <Field label="Invoice received for GRN on">
              <input name="invoiceReceivedDate" type="date" defaultValue={today} required className={inputClass} />
            </Field>
            <Field label="Required for department" hint="Type to search or select a department.">
              <DepartmentTypedSelectField
                name="departmentId"
                departments={data.departments}
              />
            </Field>
            <Field label="GRN Type" hint="Select a suggestion or type a new value.">
              <TypedSelectField
                name="grnType"
                options={GRN_TYPE_OPTIONS}
                defaultValue="Routine"
                placeholder="Select or type GRN type"
                required
              />
            </Field>
            <Field label="Items" hint="Select a suggestion or type a new value.">
              <TypedSelectField
                name="itemsDescription"
                options={filterOptions.grnItems}
                placeholder="Select or type item"
                required
                maxLength={2000}
              />
            </Field>
            <Field label="GRN Number" hint="Select a suggestion or type a new value.">
              <TypedSelectField
                name="grnNumber"
                options={filterOptions.grnNumber}
                placeholder="Select or type GRN number"
              />
            </Field>
            <Field label="GRN Amount">
              <input name="amount" required inputMode="decimal" className={inputClass} />
            </Field>
            <Field label="PO Number" hint="Select a suggestion or type a new value.">
              <TypedSelectField
                name="poNumber"
                options={filterOptions.grnPONumber}
                placeholder="Select or type PO number"
              />
            </Field>
            <Field label="Invoice sent back to Procurement on (optional)">
              <input name="sentBackDate" type="date" className={inputClass} />
            </Field>
            <Field label="Remarks (optional)">
              <input name="remarks" className={inputClass} />
            </Field>
            <button
              disabled={grnPending}
              className="rounded-lg bg-[#0F2942] px-4 py-2 text-sm text-white md:col-span-3 md:justify-self-start"
            >
              {grnPending ? "Saving..." : "Record GRN"}
            </button>
          </form>
          <StoreFeedbackToast state={grnState} />
        </section>
      )}

      {tab === "grn" && (
        <section className="store-register-print-target space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div className="store-screen-only">
            <h2 className="text-base font-semibold text-slate-900">Saved GRN records</h2>
            <p className="text-xs text-slate-500">
              Apply filters below to find specific saved records; Download and Print only include the rows shown.
            </p>
          </div>
          {renderSavedRecordsToolbar(data.grns.length)}
          <div className="overflow-x-auto store-register-table-wrap">
            <table className="w-full text-left text-sm store-register-table">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-3">S/No</th>
                  <th className="store-print-hide px-3 py-3">Dashboard reference</th>
                  <th className="px-3 py-3">
                    <span className="store-screen-only">Invoice received for GRN</span>
                    <span className="store-print-label">
                      Invoice Received for GRN on
                    </span>
                  </th>
                  <th className="px-3 py-3">
                    <span className="store-screen-only">Required for department</span>
                    <span className="store-print-label">Required for Deptt</span>
                    {renderColumnFilter("grnDepartment", "department")}
                  </th>
                  <th className="px-3 py-3">
                    GRN Type
                    {renderColumnFilter("grnType", "GRN Type")}
                  </th>
                  <th className="px-3 py-3">
                    Items
                    {renderColumnFilter("grnItems", "items")}
                  </th>
                  <th className="px-3 py-3">
                    GRN Number
                    {renderColumnFilter("grnNumber", "GRN Number")}
                  </th>
                  <th className="px-3 py-3 text-right">GRN Amount</th>
                  <th className="px-3 py-3">
                    PO Number
                    {renderColumnFilter("grnPONumber", "PO Number")}
                  </th>
                  <th className="store-print-hide px-3 py-3">
                    Related PR
                    {renderColumnFilter("grnRelatedPR", "Related PR")}
                  </th>
                  <th className="px-3 py-3">
                    <span className="store-screen-only">Invoice sent back</span>
                    <span className="store-print-label">
                      Invoice Send Back to Procurement on
                    </span>
                  </th>
                  <th className="px-3 py-3">
                    <span className="store-screen-only">Remarks</span>
                    <span className="store-print-label">Remarks if any</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleGRNs.map((item, index) => (
                  <tr key={item.id} className="align-top hover:bg-slate-50">
                    <td className="px-3 py-3">{index + 1}</td>
                    <td className="store-print-hide px-3 py-3">{item.referenceNo}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {formatDatePK(item.invoiceReceivedDate)}
                    </td>
                    <td className="px-3 py-3">{item.departmentName ?? "—"}</td>
                    <td className="px-3 py-3">{item.grnType}</td>
                    <td className="min-w-48 px-3 py-3 whitespace-pre-wrap">
                      {item.itemsDescription ?? "—"}
                    </td>
                    <td className="px-3 py-3">{item.grnNumber ?? "—"}</td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      {formatMoney(item.amount)}
                    </td>
                    <td className="px-3 py-3">{item.poNumber ?? "—"}</td>
                    <td className="store-print-hide px-3 py-3">
                      {item.linkedPRNumber ?? "—"}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {item.sentBackDate ? formatDatePK(item.sentBackDate) : "—"}
                    </td>
                    <td className="min-w-32 px-3 py-3 whitespace-pre-wrap">
                      {item.remarks ?? "—"}
                    </td>
                  </tr>
                ))}
                {visibleGRNs.length === 0 && (
                  <tr>
                    <td colSpan={12} className="px-3 py-8 text-center text-sm text-slate-500">
                      {data.grns.length === 0
                        ? "No GRN records have been saved yet."
                        : "No GRN records match the selected date range, search, and column filters."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
