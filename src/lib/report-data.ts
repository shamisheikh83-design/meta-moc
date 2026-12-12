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
  /** Visit Status parts, such as "Engagement" or "Not Visited" */
  kinds: string[];
  /** Outcomes as shown on screen, such as "Successful" */
  outcomes: string[];
};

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
  notVisited: number;
};
export type AreaRow = { area: string; visits: number; shops: number; shopsTotal: number; notVisited: number };
export type CityRow = AreaRow & { city: string; areas: AreaRow[] };
export type LogRow = { date: string; shop: string; city: string; area: string; salesman: string; purpose: string; outcome: string; notes: string };
export type UnvisitedRow = { shop: string; city: string; area: string; salesman: string; last: string };

export type ReportData = {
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
    notVisited: number;
    shopsInScope: number;
    shopsNotVisited: number;
    coveragePct: number;
  };
  status: StatRow[];
  outcome: StatRow[];
  salesmen: SalesmanRow[];
  cities: CityRow[];
  log: LogRow[];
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
  return [
    `Period: ${periodText(f)}`,
    `Salesmen: ${f.salesmen.length ? f.salesmen.join(", ") : `All (${allSalesmen})`}`,
    `Cities: ${list(f.cities, "All")}`,
    `Areas: ${list(f.areas, "All")}`,
    `Visit Status: ${list(f.kinds, "All")}`,
    `Outcome: ${list(f.outcomes, "All")}`,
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

  // ---- Shops in scope (for coverage and the not-visited list) ----
  const salesmanName = new Map(input.salesmen.map((s) => [s.id, s.name]));
  const inScope = retailers.filter((r) => {
    const owner = r.salesmanId ? (salesmanName.get(r.salesmanId) ?? "") : "";
    if (f.salesmen.length && !f.salesmen.includes(owner)) return false;
    const city = normalizeCity(r.city) || NO_CITY;
    if (f.cities.length && !f.cities.includes(city)) return false;
    const area = r.area.replace(/\s+/g, " ").trim() || NO_AREA;
    if (f.areas.length && !f.areas.includes(area)) return false;
    return true;
  });
  const visitedIds = new Set(scoped.filter(isVisitMade).map((v) => v.retailerId));
  const lastMade = new Map<string, string>();
  input.visits.filter(isVisitMade).forEach((v) => {
    const day = appDateKey(v.date);
    if (day > (lastMade.get(v.retailerId) ?? "")) lastMade.set(v.retailerId, day);
  });
  const unvisitedShops = inScope.filter((r) => !visitedIds.has(r.id));
  const unvisited: UnvisitedRow[] = unvisitedShops
    .map((r) => ({
      shop: r.name,
      city: normalizeCity(r.city) || NO_CITY,
      area: r.area.replace(/\s+/g, " ").trim() || NO_AREA,
      salesman: (r.salesmanId && salesmanName.get(r.salesmanId)) || "Unassigned",
      last: lastMade.has(r.id) ? dateText(lastMade.get(r.id) as string) : "Never",
    }))
    .sort((a, b) => a.salesman.localeCompare(b.salesman) || a.city.localeCompare(b.city) || a.area.localeCompare(b.area) || a.shop.localeCompare(b.shop));

  // ---- Per salesman ----
  const perSalesman = new Map<string, Visit[]>();
  rows.forEach((v) => perSalesman.set(v.salesman || "Unknown", [...(perSalesman.get(v.salesman || "Unknown") ?? []), v]));
  const salesmen: SalesmanRow[] = Array.from(perSalesman, ([name, list]) => {
    const s = successSummary(list);
    const activeDays = new Set(list.map((v) => appDateKey(v.date))).size;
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
      notVisited: list.filter((v) => ["Not Visited", "No Update"].includes(visitKind(v))).length,
    };
  }).sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name));

  // ---- City and area ----
  type Bucket = { visits: number; shops: Set<string> };
  const cityMap = new Map<string, { all: Bucket; areas: Map<string, Bucket> }>();
  rows.forEach((v) => {
    const city = visitCity(v, shops);
    const area = visitArea(v, shops);
    const entry = cityMap.get(city) ?? { all: { visits: 0, shops: new Set<string>() }, areas: new Map<string, Bucket>() };
    entry.all.visits++;
    entry.all.shops.add(v.retailerId);
    const a = entry.areas.get(area) ?? { visits: 0, shops: new Set<string>() };
    a.visits++;
    a.shops.add(v.retailerId);
    entry.areas.set(area, a);
    cityMap.set(city, entry);
  });
  const shopsByCity = new Map<string, number>();
  const shopsByArea = new Map<string, number>();
  const idleByCity = new Map<string, number>();
  const idleByArea = new Map<string, number>();
  inScope.forEach((r) => {
    const city = normalizeCity(r.city) || NO_CITY;
    const key = `${city}|${r.area.replace(/\s+/g, " ").trim() || NO_AREA}`;
    bump(shopsByCity, city);
    bump(shopsByArea, key);
    if (!visitedIds.has(r.id)) {
      bump(idleByCity, city);
      bump(idleByArea, key);
    }
  });
  const cities: CityRow[] = Array.from(cityMap, ([city, entry]) => ({
    city,
    area: "",
    visits: entry.all.visits,
    shops: entry.all.shops.size,
    shopsTotal: Math.max(shopsByCity.get(city) ?? 0, entry.all.shops.size),
    notVisited: idleByCity.get(city) ?? 0,
    areas: Array.from(entry.areas, ([area, b]) => ({
      area,
      visits: b.visits,
      shops: b.shops.size,
      shopsTotal: Math.max(shopsByArea.get(`${city}|${area}`) ?? 0, b.shops.size),
      notVisited: idleByArea.get(`${city}|${area}`) ?? 0,
    })).sort((x, y) => y.visits - x.visits || x.area.localeCompare(y.area)),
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
    shops: new Set(rows.map((v) => v.retailerId)).size,
    salesmen: salesmen.length,
    cities: cities.filter((c) => c.city !== NO_CITY).length,
    areas: new Set(rows.map((v) => `${visitCity(v, shops)}|${visitArea(v, shops)}`)).size,
    days: days.size,
    successful: success.successful.length,
    successRate: success.successRate,
    satisfactory: success.satisfactory.length,
    satisfactionLevel: success.satisfactionLevel,
    complaints: kindCount.get("Complaint") ?? 0,
    recovery: kindCount.get("Recovery") ?? 0,
    notVisited: (kindCount.get("Not Visited") ?? 0) + (kindCount.get("No Update") ?? 0),
    shopsInScope: inScope.length,
    shopsNotVisited: unvisited.length,
    coveragePct: pct(inScope.length - unvisited.length, inScope.length),
  };

  const data: ReportData = {
    period: periodText(f),
    filtersText: describeFilters(f, input.salesmen.length),
    totals,
    status,
    outcome,
    salesmen,
    cities,
    log,
    unvisited,
    summary: [],
  };
  data.summary = writeSummary(data, rows);
  return data;
}

/** The written summary: plain sentences derived from the numbers, most important first. */
function writeSummary(d: ReportData, rows: Visit[]): string[] {
  const t = d.totals;
  if (t.visits === 0) return ["No visits match the chosen period and filters, so there is nothing to summarise."];
  const out: string[] = [];

  const who = d.salesmen.length === 1 ? d.salesmen[0].name : plural(t.salesmen, "salesman", "salesmen");
  out.push(
    `${d.period}: ${plural(t.visits, "visit")} were recorded by ${who}, covering ${plural(t.shops, "shop")}` +
      `${t.cities ? ` in ${plural(t.cities, "city", "cities")} and ${plural(t.areas, "area")}` : ""}, over ${plural(t.days, "working day")}.`
  );
  out.push(
    `Success rate is ${t.successRate}% (${t.successful} of ${t.visits} visits Successful) and satisfaction level is ${t.satisfactionLevel}% ` +
      `(${t.satisfactory} Satisfactory). Both are measured against all visits counted.`
  );

  if (d.salesmen.length > 1) {
    const top = d.salesmen[0];
    out.push(`Most active salesman: ${top.name} with ${plural(top.visits, "visit")} (${pct(top.visits, t.visits)}% of all visits).`);
    const ranked = d.salesmen.filter((s) => s.visits >= 5).sort((a, b) => b.successRate - a.successRate || b.visits - a.visits);
    if (ranked.length > 1) out.push(`Highest success rate among salesmen with 5 or more visits: ${ranked[0].name} at ${ranked[0].successRate}%; lowest: ${ranked[ranked.length - 1].name} at ${ranked[ranked.length - 1].successRate}%.`);
  }

  const place = d.cities.filter((c) => c.city !== NO_CITY);
  if (place.length) {
    const c = place[0];
    const a = c.areas.filter((x) => x.area !== NO_AREA)[0];
    out.push(`Busiest city: ${c.city} with ${plural(c.visits, "visit")} (${pct(c.visits, t.visits)}%)${a ? `, led by the area ${a.area} with ${a.visits}` : ""}.`);
  }
  const noCity = d.cities.find((c) => c.city === NO_CITY);
  if (noCity) out.push(`${plural(noCity.visits, "visit")} have no city marked.`);

  const topKind = d.status[0];
  if (topKind) {
    const top = [...d.status].sort((a, b) => b.count - a.count)[0];
    out.push(`Most common visit purpose: ${top.label} with ${top.count} (${top.pct}%). Complaints: ${t.complaints}. Recovery visits: ${t.recovery}.`);
  }
  if (t.notVisited) out.push(`${plural(t.notVisited, "entry", "entries")} are marked Not Visited or No Update (${pct(t.notVisited, t.visits)}% of the visits counted).`);

  const notMet = d.outcome.find((o) => o.label === "Not Met");
  if (notMet && notMet.pct >= 20) out.push(`Attention: ${notMet.count} visits (${notMet.pct}%) ended as Not Met. Revisiting those shops may improve results.`);

  if (t.days) {
    const perDay = new Map<string, number>();
    rows.forEach((v) => bump(perDay, appDateKey(v.date)));
    const [bestDay, bestCount] = Array.from(perDay).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    out.push(`Average ${(Math.round((t.visits / t.days) * 10) / 10).toString()} visits per day; busiest day ${dateText(bestDay)} with ${bestCount}.`);
  }

  if (t.shopsInScope) {
    out.push(
      `Coverage: ${t.shopsInScope - t.shopsNotVisited} of ${plural(t.shopsInScope, "shop")} in this selection were visited (${t.coveragePct}%); ` +
        `${plural(t.shopsNotVisited, "shop")} had no visit in the period.`
    );
  }
  const noNotes = rows.filter((v) => !(v.notes || "").trim()).length;
  if (noNotes > t.visits / 2) out.push(`${noNotes} of ${t.visits} visits have no notes. Adding notes makes later reviews easier.`);
  return out;
}
