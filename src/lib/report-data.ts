// The numbers behind the Reports & Analytics tab and its PDF reports.
// It reuses the counting rules of the Dashboard, so a report never disagrees with Home.

import { OUTCOMES, type Retailer, type Salesman, type Visit } from "@/lib/optivisit-store";
import { appDateKey, formatAppDate } from "@/lib/app-time";
import { isVisitMade, normalizeCity, statusLabel, successSummary, visitKind, VISIT_KINDS } from "@/lib/report-counts";

export type ReportFilters = {
  /** yyyy-mm-dd, empty = no limit */
  from: string;
  to: string;
  /** Names of the salesmen; empty = all */
  salesmen: string[];
  cities: string[];
  areas: string[];
  /** Visit Status parts, such as "Engagement" or "Recovery" */
  kinds: string[];
  /** Outcomes as shown on screen, such as "Successful" */
  outcomes: string[];
  /** Fields left out of the report altogether ("Do not Add this"). */
  skip?: SkipField[];
};

export type SkipField = "cities" | "areas" | "kinds" | "outcomes";

/** Which parts of a report to show, from the fields left out. */
export const shownFields = (skip: SkipField[] = []) => ({
  city: !skip.includes("cities"),
  area: !skip.includes("areas"),
  status: !skip.includes("kinds"),
  outcome: !skip.includes("outcomes"),
});

export const NO_CITY = "No city";
export const NO_AREA = "No area";

export const emptyFilters = (): ReportFilters => ({ from: "", to: "", salesmen: [], cities: [], areas: [], kinds: [], outcomes: [] });

type Lookup = Map<string, Retailer>;

const byId = (retailers: Retailer[]): Lookup => new Map(retailers.map((r) => [r.id, r]));

/** The city a visit counts under: the one written on the visit, else its shop's. */
export const visitCity = (v: Visit, shops: Lookup) => normalizeCity(v.city || shops.get(v.retailerId)?.city || "") || NO_CITY;
export const visitArea = (v: Visit, shops: Lookup) => (v.area || shops.get(v.retailerId)?.area || "").replace(/\s+/g, " ").trim() || NO_AREA;

const dateText = (key: string) => formatAppDate(`${key}T12:00:00+05:00`, { day: "2-digit", month: "short", year: "numeric" });

export function periodText(f: Pick<ReportFilters, "from" | "to">) {
  if (!f.from && !f.to) return "All dates";
  if (f.from && f.to) return f.from === f.to ? dateText(f.from) : `${dateText(f.from)} to ${dateText(f.to)}`;
  return f.from ? `From ${dateText(f.from)}` : `Up to ${dateText(f.to)}`;
}

/** Visits by date, salesmen, city and area only; the base for shop coverage. */
export function visitsInScope(visits: Visit[], retailers: Retailer[], f: ReportFilters) {
  const shops = byId(retailers);
  return visits.filter((v) => {
    const day = appDateKey(v.date);
    if (f.from && day < f.from) return false;
    if (f.to && day > f.to) return false;
    if (f.salesmen.length && !f.salesmen.includes(v.salesman)) return false;
    if (f.cities.length && !f.cities.includes(visitCity(v, shops))) return false;
    if (f.areas.length && !f.areas.includes(visitArea(v, shops))) return false;
    return true;
  });
}

/** The visits a report is about: the scope above, narrowed by Visit Status part and Outcome. */
export function selectVisits(visits: Visit[], retailers: Retailer[], f: ReportFilters) {
  return visitsInScope(visits, retailers, f).filter(
    (v) => (!f.kinds.length || f.kinds.includes(visitKind(v))) && (!f.outcomes.length || f.outcomes.includes(statusLabel(v.outcome)))
  );
}

export type StatRow = { label: string; count: number; pct: number };
export type SalesmanRow = {
  name: string;
  visits: number;
  shops: number;
  days: number;
  perDay: number;
  successful: number;
  successRate: number;
  satisfactory: number;
  complaints: number;
  recovery: number;
  /** Shops of this salesman in the selection, split into visited and not visited */
  shopsTotal: number;
  shopsVisited: number;
  shopsNotVisited: number;
};
export type AreaRow = { area: string; visits: number; shops: number; shopsTotal: number; notVisited: number };
export type CityRow = AreaRow & { city: string; areas: AreaRow[] };
export type LogRow = { date: string; shop: string; city: string; area: string; salesman: string; purpose: string; outcome: string; notes: string };
export type UnvisitedRow = { shop: string; city: string; area: string; salesman: string; last: string };
export type VisitedRow = { shop: string; city: string; area: string; salesman: string; visits: number; last: string; outcome: string };

export type ReportData = {
  show: ReturnType<typeof shownFields>;
  period: string;
  filtersText: string[];
  totals: {
    visits: number;
    made: number;
    shops: number;
    salesmen: number;
    cities: number;
    areas: number;
    days: number;
    successful: number;
    successRate: number;
    satisfactory: number;
    satisfactionLevel: number;
    complaints: number;
    recovery: number;
    shopsInScope: number;
    shopsNotVisited: number;
    coveragePct: number;
  };
  status: StatRow[];
  outcome: StatRow[];
  salesmen: SalesmanRow[];
  cities: CityRow[];
  log: LogRow[];
  visited: VisitedRow[];
  unvisited: UnvisitedRow[];
  summary: string[];
};

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function bump<K>(map: Map<K, number>, key: K, by = 1) {
  map.set(key, (map.get(key) ?? 0) + by);
}

function describeFilters(f: ReportFilters, allSalesmen: number): string[] {
  const list = (items: string[], all: string) => (items.length ? items.join(", ") : all);
  const show = shownFields(f.skip);
  return [
    `Period: ${periodText(f)}`,
    `Salesmen: ${f.salesmen.length ? f.salesmen.join(", ") : `All (${allSalesmen})`}`,
    ...(show.city ? [`Cities: ${list(f.cities, "All")}`] : []),
    ...(show.area ? [`Areas: ${list(f.areas, "All")}`] : []),
    ...(show.status ? [`Visit Status: ${list(f.kinds, "All")}`] : []),
    ...(show.outcome ? [`Outcome: ${list(f.outcomes, "All")}`] : []),
  ];
}

export function buildReport(input: { visits: Visit[]; retailers: Retailer[]; salesmen: Salesman[]; filters: ReportFilters }): ReportData {
  const { retailers, filters: f } = input;
  const shops = byId(retailers);
  const scoped = visitsInScope(input.visits, retailers, f);
  const rows = selectVisits(input.visits, retailers, f);
  const total = rows.length;

  // ---- Visit Status and Outcome ----
  const kindCount = new Map<string, number>();
  const outcomeCount = new Map<string, number>();
  rows.forEach((v) => {
    bump(kindCount, visitKind(v));
    bump(outcomeCount, statusLabel(v.outcome));
  });
  const status = VISIT_KINDS.filter((k) => (kindCount.get(k) ?? 0) > 0).map((k) => ({ label: k as string, count: kindCount.get(k) ?? 0, pct: pct(kindCount.get(k) ?? 0, total) }));
  const outcomeOrder = [...OUTCOMES.map((o) => statusLabel(o))];
  const outcome = outcomeOrder
    .filter((o, i) => outcomeOrder.indexOf(o) === i && (outcomeCount.get(o) ?? 0) > 0)
    .map((o) => ({ label: o, count: outcomeCount.get(o) ?? 0, pct: pct(outcomeCount.get(o) ?? 0, total) }));

  const success = successSummary(rows);
  const days = new Set(rows.map((v) => appDateKey(v.date)));

  // ---- Shops in scope, each one either visited or not visited ----
  // Visited means at least one visit made in the period, by anyone. Visit Status and Outcome
  // filters do not apply here: a shop is not "unvisited" just because its visit was filtered out.
  const salesmanName = new Map(input.salesmen.map((s) => [s.id, s.name]));
  const inPeriod = (v: Visit) => {
    const day = appDateKey(v.date);
    return (!f.from || day >= f.from) && (!f.to || day <= f.to);
  };
  const made = input.visits.filter(isVisitMade).sort((a, b) => a.date.localeCompare(b.date));
  const periodMade = new Map<string, Visit[]>();
  made.filter(inPeriod).forEach((v) => periodMade.set(v.retailerId, [...(periodMade.get(v.retailerId) ?? []), v]));
  /** The last chosen salesman to visit each shop in the period: covers visits to another salesman's shop. */
  const visitor = new Map(scoped.filter(isVisitMade).sort((a, b) => a.date.localeCompare(b.date)).map((v) => [v.retailerId, v.salesman]));
  const lastEver = new Map(made.map((v) => [v.retailerId, appDateKey(v.date)]));

  const inScope = retailers.flatMap((r) => {
    const city = normalizeCity(r.city) || NO_CITY;
    const area = r.area.replace(/\s+/g, " ").trim() || NO_AREA;
    if (f.cities.length && !f.cities.includes(city)) return [];
    if (f.areas.length && !f.areas.includes(area)) return [];
    let owner = (r.salesmanId && salesmanName.get(r.salesmanId)) || "Unassigned";
    if (f.salesmen.length && !f.salesmen.includes(owner)) {
      const by = visitor.get(r.id);
      if (!by) return [];
      owner = by;
    }
    return [{ id: r.id, shop: r.name, city, area, salesman: owner, visits: periodMade.get(r.id) ?? [] }];
  });
  inScope.sort((a, b) => a.salesman.localeCompare(b.salesman) || a.city.localeCompare(b.city) || a.area.localeCompare(b.area) || a.shop.localeCompare(b.shop));

  const visited: VisitedRow[] = inScope
    .filter((r) => r.visits.length > 0)
    .map(({ shop, city, area, salesman, visits }) => {
      const last = visits[visits.length - 1];
      return { shop, city, area, salesman, visits: visits.length, last: dateText(appDateKey(last.date)), outcome: statusLabel(last.outcome) };
    });
  const unvisited: UnvisitedRow[] = inScope
    .filter((r) => r.visits.length === 0)
    .map(({ id, shop, city, area, salesman }) => {
      const last = lastEver.get(id);
      return { shop, city, area, salesman, last: last ? dateText(last) : "Never" };
    });

  // ---- Per salesman ----
  const perSalesman = new Map<string, Visit[]>();
  rows.forEach((v) => perSalesman.set(v.salesman || "Unknown", [...(perSalesman.get(v.salesman || "Unknown") ?? []), v]));
  // A salesman with shops but no visit still gets a row.
  inScope.forEach((r) => perSalesman.set(r.salesman, perSalesman.get(r.salesman) ?? []));
  const salesmen: SalesmanRow[] = Array.from(perSalesman, ([name, list]) => {
    const s = successSummary(list);
    const activeDays = new Set(list.map((v) => appDateKey(v.date))).size;
    const own = inScope.filter((r) => r.salesman === name);
    const ownVisited = own.filter((r) => r.visits.length > 0).length;
    return {
      name,
      visits: list.length,
      shops: new Set(list.map((v) => v.retailerId)).size,
      days: activeDays,
      perDay: activeDays ? Math.round((list.length / activeDays) * 10) / 10 : 0,
      successful: s.successful.length,
      successRate: s.successRate,
      satisfactory: s.satisfactory.length,
      complaints: list.filter((v) => visitKind(v) === "Complaint").length,
      recovery: list.filter((v) => visitKind(v) === "Recovery").length,
      shopsTotal: own.length,
      shopsVisited: ownVisited,
      shopsNotVisited: own.length - ownVisited,
    };
  }).sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name));

  // ---- City and area ----
  type Bucket = { visits: number; total: number; visited: number };
  const bucket = (): Bucket => ({ visits: 0, total: 0, visited: 0 });
  const cityMap = new Map<string, { all: Bucket; areas: Map<string, Bucket> }>();
  const place = (city: string, area: string) => {
    const entry = cityMap.get(city) ?? { all: bucket(), areas: new Map<string, Bucket>() };
    const a = entry.areas.get(area) ?? bucket();
    entry.areas.set(area, a);
    cityMap.set(city, entry);
    return [entry.all, a];
  };
  rows.forEach((v) => place(visitCity(v, shops), visitArea(v, shops)).forEach((b) => b.visits++));
  inScope.forEach((r) =>
    place(r.city, r.area).forEach((b) => {
      b.total++;
      if (r.visits.length) b.visited++;
    })
  );
  const figures = (area: string, b: Bucket): AreaRow => ({ area, visits: b.visits, shops: b.visited, shopsTotal: b.total, notVisited: b.total - b.visited });
  const cities: CityRow[] = Array.from(cityMap, ([city, entry]) => ({
    ...figures("", entry.all),
    city,
    areas: Array.from(entry.areas, ([area, b]) => figures(area, b)).sort((x, y) => y.visits - x.visits || x.area.localeCompare(y.area)),
  })).sort((a, b) => b.visits - a.visits || a.city.localeCompare(b.city));

  // ---- Visit log ----
  const log: LogRow[] = [...rows]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((v) => ({
      date: formatAppDate(v.date, { day: "2-digit", month: "short", year: "numeric" }),
      shop: shops.get(v.retailerId)?.name ?? "(shop removed)",
      city: visitCity(v, shops),
      area: visitArea(v, shops),
      salesman: v.salesman,
      purpose: visitKind(v),
      outcome: statusLabel(v.outcome) + (v.outcomeReason ? ` (${v.outcomeReason})` : ""),
      notes: (v.notes || "").trim(),
    }));

  const totals = {
    visits: total,
    made: rows.filter(isVisitMade).length,
    shops: visited.length,
    salesmen: salesmen.filter((x) => x.visits > 0).length,
    cities: cities.filter((c) => c.city !== NO_CITY && c.visits > 0).length,
    areas: new Set(rows.map((v) => `${visitCity(v, shops)}|${visitArea(v, shops)}`)).size,
    days: days.size,
    successful: success.successful.length,
    successRate: success.successRate,
    satisfactory: success.satisfactory.length,
    satisfactionLevel: success.satisfactionLevel,
    complaints: kindCount.get("Complaint") ?? 0,
    recovery: kindCount.get("Recovery") ?? 0,
    shopsInScope: inScope.length,
    shopsNotVisited: unvisited.length,
    coveragePct: pct(visited.length, inScope.length),
  };

  const data: ReportData = {
    show: shownFields(f.skip),
    period: periodText(f),
    filtersText: describeFilters(f, input.salesmen.length),
    totals,
    status,
    outcome,
    salesmen,
    cities,
    log,
    visited,
    unvisited,
    summary: [],
  };
  data.summary = writeSummary(data, rows);
  return data;
}

/** The written summary: plain sentences derived from the numbers, most important first. */
function writeSummary(d: ReportData, rows: Visit[]): string[] {
  const t = d.totals;
  const show = d.show;
  if (t.visits === 0)
    return [
      "No visits match the chosen period and filters." +
        (t.shopsInScope ? ` ${plural(t.shopsNotVisited, "shop")} of ${t.shopsInScope} in this selection had no visit in the period.` : ""),
    ];
  const out: string[] = [];

  const active = d.salesmen.filter((s) => s.visits > 0);
  const who = active.length === 1 ? active[0].name : plural(t.salesmen, "salesman", "salesmen");
  out.push(
    `${d.period}: ${plural(t.visits, "visit")} were recorded by ${who}, covering ${plural(t.shops, "shop")}` +
      `${t.cities && (show.city || show.area) ? ` in ${[show.city && plural(t.cities, "city", "cities"), show.area && plural(t.areas, "area")].filter(Boolean).join(" and ")}` : ""}, over ${plural(t.days, "working day")}.`
  );
  if (show.outcome)
    out.push(
      `Success rate is ${t.successRate}% (${t.successful} of ${t.visits} visits Successful) and satisfaction level is ${t.satisfactionLevel}% ` +
        `(${t.satisfactory} Satisfactory). Both are measured against all visits counted.`
    );

  if (d.salesmen.length > 1) {
    const top = d.salesmen[0];
    out.push(`Most active salesman: ${top.name} with ${plural(top.visits, "visit")} (${pct(top.visits, t.visits)}% of all visits).`);
    const ranked = d.salesmen.filter((s) => s.visits >= 5).sort((a, b) => b.successRate - a.successRate || b.visits - a.visits);
    if (show.outcome && ranked.length > 1) out.push(`Highest success rate among salesmen with 5 or more visits: ${ranked[0].name} at ${ranked[0].successRate}%; lowest: ${ranked[ranked.length - 1].name} at ${ranked[ranked.length - 1].successRate}%.`);
  }

  const place = d.cities.filter((c) => c.city !== NO_CITY && c.visits > 0);
  if (show.city && place.length) {
    const c = place[0];
    const a = show.area ? c.areas.filter((x) => x.area !== NO_AREA)[0] : undefined;
    out.push(`Busiest city: ${c.city} with ${plural(c.visits, "visit")} (${pct(c.visits, t.visits)}%)${a ? `, led by the area ${a.area} with ${a.visits}` : ""}.`);
  }
  const noCity = d.cities.find((c) => c.city === NO_CITY && c.visits > 0);
  if (show.city && noCity) out.push(`${plural(noCity.visits, "visit")} have no city marked.`);

  const topKind = d.status[0];
  if (show.status && topKind) {
    const top = [...d.status].sort((a, b) => b.count - a.count)[0];
    out.push(`Most common visit purpose: ${top.label} with ${top.count} (${top.pct}%). Complaints: ${t.complaints}. Recovery visits: ${t.recovery}.`);
  }

  const notMet = d.outcome.find((o) => o.label === "Not Met");
  if (show.outcome && notMet && notMet.pct >= 20) out.push(`Attention: ${notMet.count} visits (${notMet.pct}%) ended as Not Met. Revisiting those shops may improve results.`);

  if (t.days) {
    const perDay = new Map<string, number>();
    rows.forEach((v) => bump(perDay, appDateKey(v.date)));
    const [bestDay, bestCount] = Array.from(perDay).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    out.push(`Average ${(Math.round((t.visits / t.days) * 10) / 10).toString()} visits per day; busiest day ${dateText(bestDay)} with ${bestCount}.`);
  }

  if (t.shopsInScope) {
    out.push(
      `Coverage: ${t.shops} of ${plural(t.shopsInScope, "shop")} in this selection were visited (${t.coveragePct}%); ` +
        `${plural(t.shopsNotVisited, "shop")} had no visit in the period.`
    );
    const behind = d.salesmen.filter((s) => s.shopsNotVisited > 0).sort((a, b) => b.shopsNotVisited - a.shopsNotVisited);
    if (behind.length)
      out.push(`Shops not visited by salesman: ${behind.map((s) => `${s.name} ${s.shopsNotVisited} of ${s.shopsTotal}`).join(", ")}.`);
  }
  const noNotes = rows.filter((v) => !(v.notes || "").trim()).length;
  if (noNotes > t.visits / 2) out.push(`${noNotes} of ${t.visits} visits have no notes. Adding notes makes later reviews easier.`);
  return out;
}
