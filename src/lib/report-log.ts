// Report numbers and the history of reports made.
//
// Number:  RPT-{year}{month}-{user initials}-{running number}   e.g. RPT-202612-EA-017
// The running number restarts each month, separately for each user code, so reports made by
// different people (or devices) never clash. The history is shared between devices like other data.

import { appMonthKey } from "@/lib/app-time";
import { store } from "@/lib/optivisit-store";
import type { ReportFilters } from "@/lib/report-data";
import type { ReportOptions } from "@/lib/report-pdf";

export type ReportLogEntry = {
  /** The report number; also what the PDF file is called. */
  id: string;
  /** When it was made (ISO) */
  at: string;
  by: string;
  byName: string;
  title: string;
  /** Names of the report parts, for the list */
  parts: string[];
  period: string;
  salesmen: string;
  visits: number;
  /** The choices, so the report can be made again */
  filters: ReportFilters;
  options: Pick<ReportOptions, "title" | "sections" | "elements" | "theme" | "orientation">;
};

/** Two capital letters from a name: "Ali Raza" is AR, "Bilal" is BI. Names without English letters give XX. */
export function userCode(name: string | undefined | null): string {
  const words = (name ?? "").split(/\s+/).map((w) => w.replace(/[^A-Za-z]/g, "")).filter(Boolean);
  if (words.length === 0) return "XX";
  const code = words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2);
  return code.padEnd(2, "X").toUpperCase();
}

const prefixFor = (code: string, now: Date) => `RPT-${appMonthKey(now).replace("-", "")}-${code}-`;

/** The next free number for this user code this month. */
export function nextReportNumber(entries: Pick<ReportLogEntry, "id">[], code: string, now: Date = new Date()): string {
  const prefix = prefixFor(code, now);
  const last = entries
    .filter((e) => e.id.startsWith(prefix))
    .reduce((max, e) => Math.max(max, parseInt(e.id.slice(prefix.length), 10) || 0), 0);
  return `${prefix}${String(last + 1).padStart(3, "0")}`;
}

/** The newest first; an entry with the same number is replaced. */
export function saveReportEntry(entry: ReportLogEntry): ReportLogEntry[] {
  const next = [entry, ...store.getReportLog().filter((e) => e.id !== entry.id)].sort((a, b) => b.at.localeCompare(a.at));
  store.setReportLog(next);
  return next;
}
