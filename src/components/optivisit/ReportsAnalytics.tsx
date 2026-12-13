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
import { statusLabel, VISIT_KINDS, visitKind } from "@/lib/report-counts";
import { buildReport, emptyFilters, NO_AREA, NO_CITY, visitArea, visitCity, visitsInScope, type ReportFilters, type SkipField } from "@/lib/report-data";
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

/** What a checklist field is set to: everything, some of it, nothing ticked yet, or left out of the report. */
type PickState = { value: string[]; none: boolean; off: boolean };

/** A button that opens a checklist. All is the default; an empty `value` means all. */
function MultiPick({ label, options, value, none, off, onChange, canSkip = false }: PickState & {
  label: string;
  options: string[];
  onChange: (next: PickState) => void;
  canSkip?: boolean;
}) {
  const all = !off && !none && value.length === 0;
  const summary = off ? "Not added" : none ? "None ticked" : all ? "All" : value.length === 1 ? value[0] : `${value.length} selected`;
  const ticked = off || none ? [] : all ? options : value;
  const toggle = (option: string, on: boolean) => {
    const next = on ? [...ticked, option] : ticked.filter((v) => v !== option);
    const every = options.every((o) => next.includes(o));
    onChange({ value: every ? [] : next, none: !every && next.length === 0, off: false });
  };
  const choice = (name: string, active: boolean, state: PickState, wide = false) => (
    <Button type="button" size="sm" variant={active ? "default" : "outline"} aria-pressed={active} className={`h-8 text-[0.6875rem] ${wide ? "col-span-2" : ""}`} onClick={() => onChange(state)}>
      {name}
    </Button>
  );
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
          <div className="mb-1.5 grid grid-cols-2 gap-1.5 border-b pb-2">
            {choice("All", all, { value: [], none: false, off: false })}
            {choice("Uncheck All", none, { value: [], none: true, off: false })}
            {canSkip && choice("Do not Add this", off, { value: [], none: false, off: true }, true)}
          </div>
          <div className="max-h-56 space-y-0.5 overflow-y-auto">
            {options.length === 0 && <p className="px-1 py-2 text-xs text-muted-foreground">No visits for these salesmen and dates.</p>}
            {options.map((option) => (
              <label key={option} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1.5 text-xs hover:bg-muted">
                <Checkbox checked={ticked.includes(option)} onCheckedChange={(on) => toggle(option, on === true)} />
                <span className="min-w-0 truncate">{option}</span>
              </label>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

type PickKey = "salesmen" | SkipField;
const PICK_LABELS: Record<PickKey, string> = { salesmen: "Salesmen", cities: "Cities", areas: "Areas", kinds: "Visit Status", outcomes: "Outcome" };
/** Stands for "nothing ticked": it matches no visit and no shop. */
const NOTHING = "\u0000";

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
  { id: "visited", label: "Visited shops table", hint: "Shops visited in the period, with visit count and last visit" },
  { id: "unvisited", label: "Not visited shops table", hint: "Shops with no visit in the period" },
  { id: "writtenSummary", label: "Written summary at the end", hint: "Plain sentences worked out from the figures" },
];

const ORIENTATIONS: { id: ReportOrientation; label: string; hint: string }[] = [
  { id: "portrait", label: "Portrait", hint: "A4 upright for every page" },
  { id: "landscape", label: "Landscape", hint: "A4 sideways for every page, best for wide tables" },
  { id: "auto", label: "Automatic", hint: "Wide tables sideways, the rest upright" },
];

const SHOP_LISTS = [
  { id: "both", label: "Visited and Not visited" },
  { id: "visited", label: "Visited only" },
  { id: "unvisited", label: "Not visited only" },
  { id: "none", label: "Do not Add this" },
] as const;
type ShopList = (typeof SHOP_LISTS)[number]["id"];

const swatch = (id: ReportThemeId) => REPORT_THEMES.find((t) => t.id === id)?.palette.slice(0, 3) ?? [];

type ReportChoices = Pick<ReportOptions, "title" | "sections" | "elements" | "theme" | "orientation">;

const DEFAULT_CHOICES: ReportChoices = {
  title: "Visit Report",
  sections: { summary: true, salesmen: false, cities: false, log: false },
  elements: { cover: true, filters: true, keyFigures: true, charts: true, areas: true, notes: true, visited: true, unvisited: true, writtenSummary: true },
  theme: "teal",
  orientation: "portrait",
};

/** The popup asking what a report should hold. It starts afresh each time it is opened (see `key`). */
function CreateReportDialog({
  open,
  onOpenChange,
  seed,
  noShopTables,
  number,
  summaryLine,
  build,
  onMade,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  seed: ReportChoices | null;
  /** Shop tables is set to "Do not Add this": the report gets neither table. */
  noShopTables: boolean;
  number: string;
  summaryLine: string;
  build: (options: ReportOptions) => Uint8Array<ArrayBuffer>;
  onMade: (choices: ReportChoices) => void;
}) {
  const [choices, setChoices] = useState<ReportChoices>(seed ?? DEFAULT_CHOICES);
  const [busy, setBusy] = useState(false);
  const { sections, elements, theme, orientation } = choices;

  const nothing = !Object.values(sections).some(Boolean) && !elements.visited && !elements.unvisited && !elements.writtenSummary && !elements.keyFigures;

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
            {ELEMENTS.filter((item) => !noShopTables || (item.id !== "visited" && item.id !== "unvisited")).map((item) => (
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
  const [shopList, setShopList] = useState<ShopList>("both");
  const showVisited = shopList === "both" || shopList === "visited";
  const showUnvisited = shopList === "both" || shopList === "unvisited";
  const set = (patch: Partial<ReportFilters>) => setFilters((f) => ({ ...f, ...patch }));
  /** Fields with nothing ticked: no report can be made until something is chosen. */
  const [unticked, setUnticked] = useState<PickKey[]>([]);
  const skip = filters.skip ?? [];
  const pickProps = (key: PickKey) => ({
    label: PICK_LABELS[key],
    value: filters[key],
    none: unticked.includes(key),
    off: key !== "salesmen" && skip.includes(key),
    onChange: ({ value, none, off }: PickState) => {
      // Areas belong to cities, so a new city choice starts the areas afresh.
      const areasReset = key === "cities";
      setUnticked((u) => [...u.filter((k) => k !== key && !(areasReset && k === "areas")), ...(none ? [key] : [])]);
      setFilters((f) => ({
        ...f,
        [key]: value,
        ...(areasReset ? { areas: [] } : {}),
        ...(key === "salesmen" ? {} : { skip: [...(f.skip ?? []).filter((k) => k !== key), ...(off ? [key] : [])] }),
      }));
    },
  });
  /** The filters as applied: a field with nothing ticked matches nothing. */
  const applied = useMemo(() => {
    const next = { ...filters };
    unticked.forEach((key) => (next[key] = [NOTHING]));
    return next;
  }, [filters, unticked]);

  const lookup = useMemo(() => new Map(retailers.map((r) => [r.id, r])), [retailers]);
  const salesmanNames = useMemo(
    () => Array.from(new Set([...salesmen.map((s) => s.name), ...visits.map((v) => v.salesman)].filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [salesmen, visits]
  );
  // Cities, areas, Visit Status and Outcome offer only what the chosen salesmen recorded in the chosen dates.
  // A choice already ticked stays listed, so it can always be seen and unticked.
  const recorded = useMemo(
    () => visitsInScope(visits, retailers, { ...emptyFilters(), from: applied.from, to: applied.to, salesmen: applied.salesmen }),
    [visits, retailers, applied.from, applied.to, applied.salesmen]
  );
  const places = (found: string[], chosen: string[], last: string) =>
    Array.from(new Set([...found, ...chosen])).sort((a, b) => (a === last ? 1 : b === last ? -1 : a.localeCompare(b)));
  const cityNames = places(recorded.map((v) => visitCity(v, lookup)), filters.cities, NO_CITY);
  const areaNames = places(
    recorded.filter((v) => !applied.cities.length || applied.cities.includes(visitCity(v, lookup))).map((v) => visitArea(v, lookup)),
    filters.areas,
    NO_AREA
  );
  const kindsFound = new Set<string>([...recorded.map(visitKind), ...filters.kinds]);
  const kindNames = VISIT_KINDS.filter((k) => kindsFound.has(k)) as string[];
  const outcomesFound = new Set([...recorded.map((v) => statusLabel(v.outcome)), ...filters.outcomes]);
  const outcomeNames = Array.from(new Set(OUTCOMES.map((o) => statusLabel(o)))).filter((o) => outcomesFound.has(o));

  const data = useMemo(() => buildReport({ visits, retailers, salesmen, filters: applied }), [visits, retailers, salesmen, applied]);
  const t = data.totals;
  const show = data.show;
  const keep = (flags: boolean[], cells: string[]) => cells.filter((_, i) => flags[i]);
  const place = (city: string, area: string) => keep([show.city, show.area], [city, area]).join(" / ");
  const placeHead = [show.city && "City", show.area && "Area"].filter(Boolean).join(" / ");
  const hasPlace = show.city || show.area;
  const waiting = unticked.map((k) => PICK_LABELS[k]).join(", ");

  const choosePreset = (next: Preset) => {
    setPreset(next);
    if (next === "custom") set({ from: filters.from || appDateKey(), to: filters.to || appDateKey() });
    else set(presetRange(next));
  };
  const reset = () => {
    setPreset("month");
    setShopList("both");
    setUnticked([]);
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
        parts: [...PARTS.filter((p) => choices.sections[p.id]).map((p) => p.label), ...(choices.elements.visited ? ["Visited shops"] : []), ...(choices.elements.unvisited ? ["Not visited shops"] : []), ...(choices.elements.writtenSummary ? ["Written summary"] : [])],
        period: data.period,
        salesmen: salesmenText,
        visits: t.visits,
        filters: { ...filters },
        options: choices,
      })
    );
  const recreate = (entry: ReportLogEntry) => {
    setFilters(entry.filters);
    setUnticked([]);
    setPreset(entry.filters.from || entry.filters.to ? "custom" : "all");
    const { visited: hadVisited, unvisited: hadUnvisited } = entry.options.elements;
    setShopList(hadVisited && hadUnvisited ? "both" : hadVisited ? "visited" : hadUnvisited ? "unvisited" : "none");
    // Reports made before the Visited shops table existed have no choice saved for it.
    openDialog({ ...entry.options, elements: { ...entry.options.elements, visited: !!hadVisited } });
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
            <Button type="button" className="h-9 gap-1.5" disabled={unticked.length > 0 || (t.visits === 0 && t.shopsInScope === 0)} onClick={() => openDialog(null)}>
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
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          <MultiPick {...pickProps("salesmen")} options={salesmanNames} />
          <MultiPick {...pickProps("cities")} options={cityNames} canSkip />
          <MultiPick {...pickProps("areas")} options={areaNames} canSkip />
          <MultiPick {...pickProps("kinds")} options={kindNames} canSkip />
          <MultiPick {...pickProps("outcomes")} options={outcomeNames} canSkip />
          <div className="min-w-0 space-y-1">
            <Label className="text-[0.6875rem] text-muted-foreground">Shop tables</Label>
            <Select value={shopList} onValueChange={(v) => setShopList(v as ShopList)}>
              <SelectTrigger aria-label="Shop tables" className="h-9 w-full text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{SHOP_LISTS.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Figures below follow these choices at once. Each list shows what the chosen salesmen recorded in the chosen dates.
        </p>
        {waiting && <p className="text-xs text-destructive">Nothing is ticked in {waiting}. Tick at least one, or choose All{unticked.some((k) => k !== "salesmen") ? " or Do not Add this" : ""}.</p>}
      </section>

      <section className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Figure label="Visits counted" value={t.visits} sub={`${t.made} visits made`} />
        <Figure label="Shops visited" value={t.shops} sub={t.shopsInScope ? `${t.coveragePct}% of ${t.shopsInScope} in selection` : undefined} />
        {show.outcome && <Figure label="Success rate" value={`${t.successRate}%`} sub={`${t.successful} Successful`} />}
        {show.outcome && <Figure label="Satisfaction level" value={`${t.satisfactionLevel}%`} sub={`${t.satisfactory} Satisfactory`} />}
        <Figure label="Salesmen" value={t.salesmen} sub={`${t.days} working days`} />
        {hasPlace && <Figure label={[show.city && "Cities", show.area && "Areas"].filter(Boolean).join(" / ")} value={keep([show.city, show.area], [String(t.cities), String(t.areas)]).join(" / ")} />}
        {show.status && <Figure label="Complaints" value={t.complaints} />}
        <Figure label="Shops not visited" value={t.shopsNotVisited} sub={t.shopsInScope ? `of ${t.shopsInScope} in selection` : undefined} />
      </section>

      <section className="space-y-2 rounded-2xl border bg-card p-3 sm:p-4">
        <h3 className="text-sm font-semibold">Summary</h3>
        <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed">
          {data.summary.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>

      <section className={`grid gap-3 ${show.status && show.outcome ? "md:grid-cols-2" : ""}`}>
        {show.status && <div className="space-y-2 rounded-2xl border bg-card p-3 sm:p-4">
          <h3 className="text-sm font-semibold">Visit Status</h3>
          {data.status.length === 0 ? (
            <p className="text-xs text-muted-foreground">No visits match.</p>
          ) : (
            data.status.map((row) => <Bar key={row.label} label={row.label} count={row.count} total={t.visits} />)
          )}
        </div>}
        {show.outcome && <div className="space-y-2 rounded-2xl border bg-card p-3 sm:p-4">
          <h3 className="text-sm font-semibold">Outcome</h3>
          {data.outcome.length === 0 ? (
            <p className="text-xs text-muted-foreground">No visits match.</p>
          ) : (
            data.outcome.map((row) => <Bar key={row.label} label={row.label} count={row.count} total={t.visits} />)
          )}
        </div>}
      </section>

      <section className="overflow-hidden rounded-2xl border bg-card">
        <h3 className="px-3 pt-3 text-sm font-semibold sm:px-4">Salesmen</h3>
        {data.salesmen.length === 0 ? (
          <p className="p-3 text-xs text-muted-foreground sm:px-4">No visits or shops match.</p>
        ) : (
          <div className="overflow-x-auto p-2 sm:p-3">
            <table className="w-full min-w-[30rem] text-xs">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-2 py-1.5 font-medium">Salesman</th>
                  <th className="px-2 py-1.5 text-right font-medium">Visits</th>
                  {show.outcome && <th className="px-2 py-1.5 text-right font-medium">Success</th>}
                  <th className="px-2 py-1.5 text-right font-medium">Total shops</th>
                  <th className="px-2 py-1.5 text-right font-medium">Visited</th>
                  <th className="px-2 py-1.5 text-right font-medium">Not visited</th>
                </tr>
              </thead>
              <tbody>
                {data.salesmen.map((s) => (
                  <tr key={s.name} className="border-b last:border-0">
                    <td className="px-2 py-1.5">{s.name}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{s.visits}</td>
                    {show.outcome && <td className="px-2 py-1.5 text-right tabular-nums">{s.successRate}%</td>}
                    <td className="px-2 py-1.5 text-right tabular-nums">{s.shopsTotal}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{s.shopsVisited}</td>
                    <td className="px-2 py-1.5 text-right font-semibold tabular-nums">{s.shopsNotVisited}</td>
                  </tr>
                ))}
                <tr className="border-t font-semibold">
                  <td className="px-2 py-1.5">All salesmen</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{t.visits}</td>
                  {show.outcome && <td className="px-2 py-1.5 text-right tabular-nums">{t.successRate}%</td>}
                  <td className="px-2 py-1.5 text-right tabular-nums">{t.shopsInScope}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{t.shops}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{t.shopsNotVisited}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showVisited && (
        <ShopTable
          title="Visited shops"
          empty="No shop in this selection was visited in the period."
          head={keep([true, hasPlace, true, true, true, show.outcome], ["Shop", placeHead, "Salesman", "Visits", "Last visit", "Last outcome"])}
          rows={data.visited.map((r) => keep([true, hasPlace, true, true, true, show.outcome], [r.shop, place(r.city, r.area), r.salesman, String(r.visits), r.last, r.outcome]))}
        />
      )}
      {showUnvisited && (
        <ShopTable
          title="Not visited shops"
          empty="Every shop in this selection was visited in the period."
          head={keep([true, hasPlace, true, true], ["Shop", placeHead, "Salesman", "Last visited"])}
          rows={data.unvisited.map((r) => keep([true, hasPlace, true, true], [r.shop, place(r.city, r.area), r.salesman, r.last]))}
        />
      )}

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
        noShopTables={shopList === "none"}
        seed={dlg.seed ?? { ...DEFAULT_CHOICES, elements: { ...DEFAULT_CHOICES.elements, visited: showVisited, unvisited: showUnvisited } }}
        number={dlg.number}
        summaryLine={summaryLine}
        build={(options) => buildReportPdf(data, { ...options, createdBy: currentUser?.name ?? "" })}
        onMade={logMade}
      />

      {!canPdf && <p className="text-xs text-muted-foreground">Creating PDF reports is switched off for your account.</p>}
    </div>
  );
}

/** One list of shops on screen: the first ten rows, with a button for the rest. */
function ShopTable({ title, empty, head, rows }: { title: string; empty: string; head: string[]; rows: string[][] }) {
  const [all, setAll] = useState(false);
  return (
    <section className="overflow-hidden rounded-2xl border bg-card">
      <div className="flex items-baseline justify-between gap-2 px-3 pt-3 sm:px-4">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="text-[0.6875rem] text-muted-foreground">{rows.length} shop{rows.length === 1 ? "" : "s"}</span>
      </div>
      {rows.length === 0 ? (
        <p className="p-3 text-xs text-muted-foreground sm:px-4">{empty}</p>
      ) : (
        <div className="overflow-x-auto p-2 sm:p-3">
          <table className="w-full min-w-[34rem] text-xs">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                {head.map((h) => <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {(all ? rows : rows.slice(0, 10)).map((cells, i) => (
                <tr key={i} className="border-b last:border-0">
                  {cells.map((cell, k) => <td key={k} className="px-2 py-1.5">{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > 10 && (
        <button type="button" className="px-4 pb-3 text-xs underline" onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      )}
    </section>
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
