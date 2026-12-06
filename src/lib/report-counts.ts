// The counting rules behind the Dashboard cards and Reports, in one place so that
// every screen agrees on what a city, a complaint or a successful visit is.

import type { Retailer, Visit } from "@/lib/optivisit-store";

export const PERMANENT_CITIES = ["Karachi", "Lahore", "Islamabad", "Rawalpindi", "Peshawar", "Hyderabad"];

/** City short forms that stay in capitals. */
const CITY_SHORT_FORMS = new Set(["AJK", "DG", "DI", "MBD", "DMJ", "MPK", "HB"]);

/**
 * One spelling per city: "KARACHI", "karachi " and "Karachi" are the same city.
 * Blank and symbol-only entries such as "-" mean no city.
 */
export function normalizeCity(city: string) {
  const clean = city.replace(/\s+/g, " ").trim();
  if (!/[\p{L}\p{N}]/u.test(clean)) return "";
  return clean
    .split(" ")
    .map((word) => {
      const upper = word.toUpperCase();
      if (CITY_SHORT_FORMS.has(upper)) return upper;
      return word.toLowerCase().replace(/(^|[^\p{L}\p{N}'])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
    })
    .join(" ");
}

/* ---------- Visit rules ---------- */

/** A holiday, sickness etc. recorded instead of a visit. */
export function isUnavailableEntry(v: Visit) {
  return !!v.unavailableReason || v.activity === "Others Reasons" || v.visitStatus === "Holiday";
}

/** A visit that actually took place. */
export function isVisitMade(v: Visit) {
  return !isUnavailableEntry(v) && v.visitStatus !== "Not Visited" && v.visitStatus !== "No Update";
}

const mentions = (v: Visit, word: string) => `${v.purpose || ""} ${v.activity || ""}`.toLowerCase().includes(word);

export function isComplaintVisit(v: Visit) {
  return v.outcome === "Complaints" || mentions(v, "complaint");
}

export function isRecoveryVisit(v: Visit) {
  return mentions(v, "recovery");
}

export type VisitKind = "regular" | "recovery" | "complaint" | "others" | "notVisited" | "noUpdate";

/** Exactly one kind per entry, so the Visit Status parts always add up to the total. */
export function visitKind(v: Visit): VisitKind {
  if (isUnavailableEntry(v)) return "others";
  if (v.visitStatus === "Not Visited") return "notVisited";
  if (v.visitStatus === "No Update") return "noUpdate";
  if (isComplaintVisit(v)) return "complaint";
  if (isRecoveryVisit(v)) return "recovery";
  return "regular";
}

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

/**
 * Every outcome is measured against ALL visits counted (the same total the Outcome section shows),
 * and Successful and Satisfactory are two separate outcomes:
 * Success rate = Successful outcomes / total visits. Satisfaction level = Satisfactory outcomes / total visits.
 */
export function successSummary(visits: Visit[]) {
  const total = visits.length;
  const successful = visits.filter((v) => v.outcome === "Successful");
  const satisfactory = visits.filter((v) => v.outcome === "Satisfactory");
  return {
    total,
    successful,
    satisfactory,
    successRate: percent(successful.length, total),
    satisfactionLevel: percent(satisfactory.length, total),
  };
}

/* ---------- City wise Analysis ---------- */

export type CityTotals = { retailers: number; single: number; multiple: number; notVisited: number; visits: number };

export const emptyCityTotals = (): CityTotals => ({ retailers: 0, single: 0, multiple: 0, notVisited: 0, visits: 0 });

/**
 * Shops and visits per city.
 * - Shops counted: those in scope (e.g. assigned to the picked salesmen) plus any shop visited in `visits`,
 *   so a visit to somebody else's or an unassigned shop is never dropped.
 * - A visit counts under its shop's city; if the shop has none or is no longer in the list,
 *   under the city written on the visit.
 * Every shop and every visit lands in exactly one place, so the totals always add up.
 */
export function buildCityReport(retailers: Retailer[], visits: Visit[], inScope: (r: Retailer) => boolean = () => true) {
  const byId = new Map(retailers.map((r) => [r.id, r]));
  const perShop = new Map<string, number>();
  visits.forEach((v) => perShop.set(v.retailerId, (perShop.get(v.retailerId) || 0) + 1));

  const cities = new Map<string, CityTotals>();
  const row = (city: string) => {
    let totals = cities.get(city);
    if (!totals) cities.set(city, (totals = emptyCityTotals()));
    return totals;
  };

  let shops = 0;
  let shopsWithoutCity = 0;
  let duplicateShops = 0;
  retailers.forEach((r) => {
    const n = perShop.get(r.id) || 0;
    if (!inScope(r) && n === 0) return;
    shops++;
    if (r.duplicateOf) duplicateShops++;
    const city = normalizeCity(r.city || "");
    if (!city) {
      shopsWithoutCity++;
      return;
    }
    const totals = row(city);
    totals.retailers++;
    if (n === 0) totals.notVisited++;
    else if (n === 1) totals.single++;
    else totals.multiple++;
  });

  const visitsByCity = new Map<string, Visit[]>();
  let visitsWithoutCity = 0;
  let visitsShopMissing = 0;
  let missingShopTotal = 0;
  visits.forEach((v) => {
    const shop = byId.get(v.retailerId);
    if (!shop) missingShopTotal++;
    const city = normalizeCity(shop?.city || "") || normalizeCity(v.city || "");
    if (city) {
      row(city).visits++;
      const list = visitsByCity.get(city);
      if (list) list.push(v);
      else visitsByCity.set(city, [v]);
    } else if (shop) visitsWithoutCity++;
    else visitsShopMissing++;
  });

  return {
    cities,
    /** The visits counted under each city, for drilling into a city. */
    visitsByCity,
    shops,
    shopsWithoutCity,
    duplicateShops,
    visits: visits.length,
    /** Visits whose shop exists but neither it nor the visit names a city. */
    visitsWithoutCity,
    /** Visits that can't be placed in a city because their shop is no longer in the list. */
    visitsShopMissing,
    /** All visits whose shop is no longer in the list, placed in a city or not. */
    missingShopTotal,
  };
}
