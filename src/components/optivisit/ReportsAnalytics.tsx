// The Reports & Analytics tab: choose a period, salesmen and filters, see the figures at once,
// then create a PDF report. A popup asks which parts and elements the report should hold.
// Only Super Users and Admins can be given this tab, by the first Super User.

import { useMemo, useState } from "react";
import { ChevronDown, Download, ExternalLink, FileText, RotateCcw } from "lucide-react";
import { useOnSync } from "./useOnSync";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addDaysToDateKey, appDateKey, formatAppDateTime } from "@/lib/app-time";
import type { AppUser } from "@/lib/optivisit-access";
import { OUTCOMES, store, type Retailer, type Salesman, type Visit } from "@/lib/optivisit-store";
import { nextReportNumber, saveReportEntry, userCode, type ReportLogEntry } from "@/lib/report-log";
import { statusLabel, VISIT_KINDS } from "@/lib/report-counts";
import { buildReport, emptyFilters, NO_AREA, NO_CITY, visitArea, visitCity, type ReportFilters } from "@/lib/report-data";
import { buildReportPdf, REPORT_THEMES, type ReportOptions, type ReportOrientation, type ReportThemeId } from "@/lib/report-pdf";
import { visitRangeForPreset } from "@/lib/visit-counts";

const PRESETS = [
  { id: "today", label: "Today" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "last30", label: "Last 30 days" },
  { id: "all", label: "All time" },
  { id: "custom", label: "Custom dates" },
] as const;
type Preset = (typeof PRESETS)[number]["id"];

function presetRange(preset: Preset): { from: string; to: string } {
  if (preset === "last30") {
    const to = appDateKey();
    return { from: addDaysToDateKey(to, -29), to };
  }
  if (preset === "custom") return { from: "", to: "" };
  return visitRangeForPreset(preset);
}

/** A button that opens a checklist: nothing ticked means all. */
function MultiPick({ label, options, value, onChange, all = "All" }: { label: string; options: string[]; value: string[]; onChange: (next: string[]) => void; all?: string }) {
  const summary = value.length === 0 ? all : value.length === 1 ? value[0] : `${value.length} selected`;
  return (
    <div className="min-w-0 space-y-1">
      <Label className="text-[0.6875rem] text-muted-foreground">{label}</Label>
      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" aria-label={label} className="h-9 w-full justify-between px-2.5 text-xs font-normal">
            <span className="truncate">{summary}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-2">
          <div className="mb-1 flex items-center justify-between px-1 text-[0.6875rem] text-muted-foreground">
            <span>{value.length ? `${value.length} selected` : all}</span>
            <button type="button" className="underline disabled:no-underline disabled:opacity-40" disabled={value.length === 0} onClick={() => onChange([])}>
              Clear
            </button>
          </div>
          <div className="max-h-60 space-y-0.5 overflow-y-auto">
            {options.length === 0 && <p className="px-1 py-2 text-xs text-muted-foreground">Nothing to choose from.</p>}
            {options.map((option) => (
              <label key={option} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1.5 text-xs hover:bg-muted">
                <Checkbox checked={value.includes(option)} onCheckedChange={(on) => onChange(on ? [...value, option] : value.filter((v) => v !== option))} />
                <span className="min-w-0 truncate">{option}</span>
              </label>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

const PARTS: { id: keyof ReportOptions["sections"]; label: string; hint: string }[] = [
  { id: "summary", label: "Summary report", hint: "Visit Status and Outcome tables, with charts" },
  { id: "salesmen", label: "Salesman performance", hint: "One row per salesman" },
  { id: "cities", label: "City & area wise", hint: "Visits and shop coverage per city and area" },
  { id: "log", label: "Detailed visit log", hint: "Every visit as a table row" },
];

const ELEMENTS: { id: keyof ReportOptions["elements"]; label: string; hint: string }[] = [
  { id: "cover", label: "Cover header", hint: "Coloured title block with period and details" },
  { id: "filters", label: "Filters used", hint: "Period, salesmen, cities, areas, status and outcome" },
  { id: "keyFigures", label: "Key figures", hint: "Visits, shops, success rate, satisfaction level" },
  { id: "charts", label: "Charts", hint: "Bar charts under the tables" },
  { id: "areas", label: "Areas under each city", hint: "City & area wise part" },
  { id: "notes", label: "Notes column", hint: "Visit notes in the visit log" },
  { id: "unvisited", label: "Shops not visited", hint: "List of shops with no visit in the period" },
  { id: "writtenSummary", label: "Written summary at the end", hint: "Plain sentences worked out from the figures" },
];

const ORIENTATIONS: { id: ReportOrientation; label: string; hint: string }[] = [
  { id: "portrait", label: "Portrait", hint: "A4 upright for every page" },
  { id: "landscape", label: "Landscape", hint: "A4 sideways for every page, best for wide tables" },
  { id: "auto", label: "Automatic", hint: "Wide tables sideways, the rest upright" },
];

const swatch = (id: ReportThemeId) => REPORT_THEMES.find((t) => t.id === id)?.palette.slice(0, 3) ?? [];

type ReportChoices = Pick<ReportOptions, "title" | "sections" | "elements" | "theme" | "orientation">;

const DEFAULT_CHOICES: ReportChoices = {
  title: "Visit Report",
  sections: { summary: true, salesmen: false, cities: false, log: false },
  elements: { cover: true, filters: true, keyFigures: true, charts: true, areas: true, notes: true, unvisited: true, writtenSummary: true },
  theme: "teal",
  orientation: "portrait",
};

/** The popup asking what a report should hold. It starts afresh each time it is opened (see `key`). */
function CreateReportDialog({
  open,
  onOpenChange,
  seed,
  number,
  summaryLine,
  build,
  onMade,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  seed: ReportChoices | null;
  number: string;
  summaryLine: string;
  build: (options: ReportOptions) => Uint8Array<ArrayBuffer>;
  onMade: (choices: ReportChoices) => void;
}) {
  const [choices, setChoices] = useState<ReportChoices>(seed ?? DEFAULT_CHOICES);
  const [busy, setBusy] = useState(false);
  const { sections, elements, theme, orientation } = choices;

  const nothing = !Object.values(sections).some(Boolean) && !elements.unvisited && !elements.writtenSummary && !elements.keyFigures;

  const make = (action: "download" | "open") => {
    setBusy(true);
    // Let the button show its state before the (quick) layout work starts.
    setTimeout(() => {
      try {
        const now = new Date();
        const bytes = build({
          ...choices,
          number,
          createdBy: "",
          createdAt: `${formatAppDateTime(now, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })} PKT`,
        });
        const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
        if (action === "open") {
          if (!window.open(url, "_blank")) toast.error("The browser blocked the new tab", { description: "Use Download PDF instead." });
          setTimeout(() => URL.revokeObjectURL(url), 60_000);
        } else {
          const link = document.createElement("a");
          link.href = url;
          link.download = `${number}.pdf`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 5_000);
          toast.success("PDF saved to your downloads", { description: link.download });
        }
        onMade(choices);
        onOpenChange(false);
      } catch {
        toast.error("The report could not be created", { description: "Try fewer parts or a shorter period." });
      } finally {
        setBusy(false);
      }
    }, 30);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-xl overflow-y-auto rounded-xl p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>What should the report include?</DialogTitle>
        </DialogHeader>
        <div className="space-y-0.5 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
          <p>
            Report No. <b className="font-semibold text-foreground">{number}</b>
          </p>
          <p>{summaryLine}</p>
        </div>

        <div className="space-y-1">
          <Label htmlFor="report-title" className="text-xs font-semibold">Report title</Label>
          <Input id="report-title" value={choices.title} maxLength={80} onChange={(e) => setChoices({ ...choices, title: e.target.value })} className="h-9 text-sm" />
        </div>

        <fieldset className="space-y-1.5">
          <legend className="text-xs font-semibold">Report parts</legend>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {PARTS.map((part) => (
              <label key={part.id} className="flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-xs">
                <Checkbox className="mt-0.5" checked={sections[part.id]} onCheckedChange={(on) => setChoices({ ...choices, sections: { ...sections, [part.id]: !!on } })} />
                <span>
                  <span className="font-medium">{part.label}</span>
                  <span className="block text-[0.6875rem] text-muted-foreground">{part.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-1.5">
          <legend className="text-xs font-semibold">Elements</legend>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {ELEMENTS.map((item) => (
              <label key={item.id} className="flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-xs">
                <Checkbox className="mt-0.5" checked={elements[item.id]} onCheckedChange={(on) => setChoices({ ...choices, elements: { ...elements, [item.id]: !!on } })} />
                <span>
                  <span className="font-medium">{item.label}</span>
                  <span className="block text-[0.6875rem] text-muted-foreground">{item.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-1.5">
          <legend className="text-xs font-semibold">Colour scheme</legend>
          <RadioGroup value={theme} onValueChange={(v) => setChoices({ ...choices, theme: v as ReportThemeId })} className="grid gap-1.5 sm:grid-cols-2">
            {REPORT_THEMES.map((t) => (
              <label key={t.id} className="flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-xs has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5">
                <RadioGroupItem value={t.id} />
                <span className="flex gap-0.5" aria-hidden>
                  {swatch(t.id).map((c) => (
                    <span key={c} className="h-3.5 w-3.5 rounded-sm" style={{ background: c }} />
                  ))}
                </span>
                <span className="font-medium">{t.name}</span>
              </label>
            ))}
          </RadioGroup>
        </fieldset>

        <fieldset className="space-y-1.5">
          <legend className="text-xs font-semibold">Page layout</legend>
          <RadioGroup value={orientation} onValueChange={(v) => setChoices({ ...choices, orientation: v as ReportOrientation })} className="grid gap-1.5 sm:grid-cols-3">
            {ORIENTATIONS.map((o) => (
              <label key={o.id} className="flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-xs has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5">
                <RadioGroupItem className="mt-0.5" value={o.id} />
                <span>
                  <span className="font-medium">{o.label}</span>
                  <span className="block text-[0.6875rem] text-muted-foreground">{o.hint}</span>
                </span>
              </label>
            ))}
          </RadioGroup>
        </fieldset>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" disabled={busy || nothing} onClick={() => make("open")} className="gap-1.5">
            <ExternalLink className="h-4 w-4" /> Open preview
          </Button>
          <Button type="button" disabled={busy || nothing} onClick={() => make("download")} className="gap-1.5">
            <Download className="h-4 w-4" /> {busy ? "Creating…" : "Download PDF"}
          </Button>
        </DialogFooter>
        {nothing && <p className="text-xs text-destructive">Tick at least one part or element.</p>}
      </DialogContent>
    </Dialog>
  );
}

const Figure = ({ label, value, sub }: { label: string; value: string | number; sub?: string }) => (
  <div className="rounded-xl border bg-card px-3 py-2">
    <div className="text-lg font-semibold leading-tight tabular-nums">{value}</div>
    <div className="text-[0.6875rem] font-medium">{label}</div>
    {sub && <div className="text-[0.625rem] text-muted-foreground">{sub}</div>}
  </div>
);

export function ReportsAnalytics({
  visits,
  retailers,
  salesmen,
  currentUser,
  canPdf,
}: {
  visits: Visit[];
  retailers: Retailer[];
  salesmen: Salesman[];
  currentUser: AppUser | null;
  canPdf: boolean;
}) {
  const [preset, setPreset] = useState<Preset>("month");
  const [filters, setFilters] = useState<ReportFilters>(() => ({ ...emptyFilters(), ...presetRange("month") }));
  const set = (patch: Partial<ReportFilters>) => setFilters((f) => ({ ...f, ...patch }));

  const lookup = useMemo(() => new Map(retailers.map((r) => [r.id, r])), [retailers]);
  const salesmanNames = useMemo(
    () => Array.from(new Set([...salesmen.map((s) => s.name), ...visits.map((v) => v.salesman)].filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [salesmen, visits]
  );
  const cityNames = useMemo(() => {
    const names = new Set(visits.map((v) => visitCity(v, lookup)));
    retailers.forEach((r) => names.add(visitCity({ city: r.city, retailerId: r.id } as Visit, lookup)));
    return Array.from(names).sort((a, b) => (a === NO_CITY ? 1 : b === NO_CITY ? -1 : a.localeCompare(b)));
  }, [visits, retailers, lookup]);
  const areaNames = useMemo(() => {
    const names = new Set<string>();
    visits.forEach((v) => {
      if (!filters.cities.length || filters.cities.includes(visitCity(v, lookup))) names.add(visitArea(v, lookup));
    });
    return Array.from(names).sort((a, b) => (a === NO_AREA ? 1 : b === NO_AREA ? -1 : a.localeCompare(b)));
  }, [visits, lookup, filters.cities]);
  const kindNames = useMemo(() => VISIT_KINDS.map((k) => k as string), []);
  const outcomeNames = useMemo(() => Array.from(new Set(OUTCOMES.map((o) => statusLabel(o)))), []);

  const data = useMemo(() => buildReport({ visits, retailers, salesmen, filters }), [visits, retailers, salesmen, filters]);
  const t = data.totals;

  const choosePreset = (next: Preset) => {
    setPreset(next);
    if (next === "custom") set({ from: filters.from || appDateKey(), to: filters.to || appDateKey() });
    else set(presetRange(next));
  };
  const reset = () => {
    setPreset("month");
    setFilters({ ...emptyFilters(), ...presetRange("month") });
  };

  const salesmenText = filters.salesmen.length ? filters.salesmen.join(", ") : `All (${salesmanNames.length})`;
  const summaryLine = `${t.visits} visit${t.visits === 1 ? "" : "s"} · ${data.period} · ${salesmenText}`;

  // ---- report numbers and history ----
  const [log, setLog] = useState<ReportLogEntry[]>(() => store.getReportLog());
  useOnSync(() => setLog(store.getReportLog()));
  const [showAll, setShowAll] = useState(false);
  const [dlg, setDlg] = useState<{ open: boolean; key: number; seed: ReportChoices | null; number: string }>({ open: false, key: 0, seed: null, number: "" });
  const openDialog = (seed: ReportChoices | null) =>
    setDlg((d) => ({ open: true, key: d.key + 1, seed, number: nextReportNumber(store.getReportLog(), userCode(currentUser?.name)) }));
  const logMade = (choices: ReportChoices) =>
    setLog(
      saveReportEntry({
        id: dlg.number,
        at: new Date().toISOString(),
        by: currentUser?.id ?? "owner",
        byName: currentUser?.name ?? "",
        title: choices.title.trim() || "Visit Report",
        parts: [...PARTS.filter((p) => choices.sections[p.id]).map((p) => p.label), ...(choices.elements.unvisited ? ["Shops not visited"] : []), ...(choices.elements.writtenSummary ? ["Written summary"] : [])],
        period: data.period,
        salesmen: salesmenText,
        visits: t.visits,
        filters: { ...filters },
        options: choices,
      })
    );
  const recreate = (entry: ReportLogEntry) => {
    setFilters(entry.filters);
    setPreset(entry.filters.from || entry.filters.to ? "custom" : "all");
    openDialog(entry.options);
  };

  return (
    <div className="space-y-3 pt-2">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Reports &amp; Analytics</h2>
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={reset}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
          {canPdf && (
            <Button type="button" className="h-9 gap-1.5" disabled={t.visits === 0 && t.shopsNotVisited === 0} onClick={() => openDialog(null)}>
              <FileText className="h-4 w-4" /> Create PDF report
            </Button>
          )}
        </div>
      </div>

      <section className="space-y-3 rounded-2xl border bg-card p-3 sm:p-4">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <div className="min-w-0 space-y-1">
            <Label className="text-[0.6875rem] text-muted-foreground">Period</Label>
            <Select value={preset} onValueChange={(v) => choosePreset(v as Preset)}>
              <SelectTrigger aria-label="Period" className="h-9 w-full text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{PRESETS.map((p) => <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {preset === "custom" ? (
            <>
              <div className="min-w-0 space-y-1">
                <Label className="text-[0.6875rem] text-muted-foreground">From date</Label>
                <Input type="date" className="h-9 text-xs" value={filters.from} max={filters.to || undefined} onChange={(e) => set({ from: e.target.value })} />
              </div>
              <div className="min-w-0 space-y-1">
                <Label className="text-[0.6875rem] text-muted-foreground">To date</Label>
                <Input type="date" className="h-9 text-xs" value={filters.to} min={filters.from || undefined} onChange={(e) => set({ to: e.target.value })} />
              </div>
            </>
          ) : (
            <div className="col-span-1 flex items-end md:col-span-2">
              <p className="pb-2 text-xs font-semibold text-primary">{data.period}</p>
            </div>
          )}
          <MultiPick label="Salesmen" options={salesmanNames} value={filters.salesmen} onChange={(salesmen) => set({ salesmen })} all={`All (${salesmanNames.length})`} />
          <MultiPick label="Cities" options={cityNames} value={filters.cities} onChange={(cities) => set({ cities, areas: [] })} />
          <MultiPick label="Areas" options={areaNames} value={filters.areas} onChange={(areas) => set({ areas })} />
          <MultiPick label="Visit Status" options={kindNames} value={filters.kinds} onChange={(kinds) => set({ kinds })} />
          <MultiPick label="Outcome" options={outcomeNames} value={filters.outcomes} onChange={(outcomes) => set({ outcomes })} />
        </div>
        <p className="text-xs text-muted-foreground">
          Figures below follow these choices at once. Nothing ticked means all.
        </p>
      </section>

      <section className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Figure label="Visits counted" value={t.visits} sub={`${t.made} visits made`} />
        <Figure label="Shops visited" value={t.shops} sub={t.shopsInScope ? `${t.coveragePct}% of ${t.shopsInScope} in selection` : undefined} />
        <Figure label="Success rate" value={`${t.successRate}%`} sub={`${t.successful} Successful`} />
        <Figure label="Satisfaction level" value={`${t.satisfactionLevel}%`} sub={`${t.satisfactory} Satisfactory`} />
        <Figure label="Salesmen" value={t.salesmen} sub={`${t.days} working days`} />
        <Figure label="Cities / Areas" value={`${t.cities} / ${t.areas}`} />
        <Figure label="Complaints" value={t.complaints} />
        <Figure label="Shops not visited" value={t.shopsNotVisited} sub={t.shopsInScope ? `of ${t.shopsInScope} in selection` : undefined} />
      </section>

      <section className="space-y-2 rounded-2xl border bg-card p-3 sm:p-4">
        <h3 className="text-sm font-semibold">Summary</h3>
        <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed">
          {data.summary.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2 rounded-2xl border bg-card p-3 sm:p-4">
          <h3 className="text-sm font-semibold">Visit Status</h3>
          {data.status.length === 0 ? (
            <p className="text-xs text-muted-foreground">No visits match.</p>
          ) : (
            data.status.map((row) => <Bar key={row.label} label={row.label} count={row.count} total={t.visits} />)
          )}
        </div>
        <div className="space-y-2 rounded-2xl border bg-card p-3 sm:p-4">
          <h3 className="text-sm font-semibold">Outcome</h3>
          {data.outcome.length === 0 ? (
            <p className="text-xs text-muted-foreground">No visits match.</p>
          ) : (
            data.outcome.map((row) => <Bar key={row.label} label={row.label} count={row.count} total={t.visits} />)
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border bg-card">
        <h3 className="px-3 pt-3 text-sm font-semibold sm:px-4">Salesmen</h3>
        {data.salesmen.length === 0 ? (
          <p className="p-3 text-xs text-muted-foreground sm:px-4">No visits match.</p>
        ) : (
          <div className="overflow-x-auto p-2 sm:p-3">
            <table className="w-full min-w-[30rem] text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-2 py-1.5 font-medium">Salesman</th>
                  <th className="px-2 py-1.5 text-right font-medium">Visits</th>
                  <th className="px-2 py-1.5 text-right font-medium">Shops</th>
                  <th className="px-2 py-1.5 text-right font-medium">Success</th>
                  <th className="px-2 py-1.5 text-right font-medium">Not visited</th>
                </tr>
              </thead>
              <tbody>
                {data.salesmen.map((s) => (
                  <tr key={s.name} className="border-b last:border-0">
                    <td className="px-2 py-1.5">{s.name}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{s.visits}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{s.shops}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{s.successRate}%</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{s.notVisited}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-2 rounded-2xl border bg-card p-3 sm:p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">Report history</h3>
          <span className="text-[0.6875rem] text-muted-foreground">{log.length} report{log.length === 1 ? "" : "s"}</span>
        </div>
        {log.length === 0 ? (
          <p className="text-xs text-muted-foreground">No report has been made yet. Each report gets a number such as RPT-202612-AB-001.</p>
        ) : (
          <ul className="divide-y">
            {(showAll ? log : log.slice(0, 8)).map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-2 py-2">
                <div className="min-w-0 text-xs">
                  <div className="font-semibold tabular-nums">{entry.id}</div>
                  <div className="truncate">{entry.title}</div>
                  <div className="text-[0.6875rem] text-muted-foreground">
                    {formatAppDateTime(entry.at, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    {entry.byName ? ` · ${entry.byName}` : ""}
                  </div>
                  <div className="text-[0.6875rem] text-muted-foreground">
                    {entry.parts.join(", ")} · {entry.period} · {entry.salesmen} · {entry.visits} visit{entry.visits === 1 ? "" : "s"}
                  </div>
                </div>
                {canPdf && (
                  <Button type="button" size="sm" variant="outline" className="h-8 shrink-0 text-xs" onClick={() => recreate(entry)}>
                    Make again
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {log.length > 8 && (
          <button type="button" className="text-xs underline" onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Show fewer" : `Show older (${log.length - 8})`}
          </button>
        )}
      </section>

      <CreateReportDialog
        key={dlg.key}
        open={dlg.open}
        onOpenChange={(open) => setDlg((d) => ({ ...d, open }))}
        seed={dlg.seed}
        number={dlg.number}
        summaryLine={summaryLine}
        build={(options) => buildReportPdf(data, { ...options, createdBy: currentUser?.name ?? "" })}
        onMade={logMade}
      />

      {!canPdf && <p className="text-xs text-muted-foreground">Creating PDF reports is switched off for your account.</p>}
    </div>
  );
}

function Bar({ label, count, total }: { label: string; count: number; total: number }) {
  const share = total ? (count / total) * 100 : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[0.6875rem] leading-4">
        <span className="min-w-0 truncate">{label}</span>
        <span className="shrink-0">
          <b className="tabular-nums">{count}</b> <span className="tabular-nums text-muted-foreground">of {total} · {Math.round(share)}%</span>
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${count > 0 ? Math.max(1.5, share) : 0}%` }} />
      </div>
    </div>
  );
}
