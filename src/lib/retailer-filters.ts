// The "Added by" filters of Team › Retailers.

import type { Retailer } from "@/lib/optivisit-store";
import { appDateKey } from "./app-time";
import { normalizeCity } from "./report-counts";

/** Filter value for shops that don't say (no name recorded, no city entered, no readable date). */
export const NOT_RECORDED = "-";

export type ShopFilterKey = "addedBy" | "user" | "date" | "city";
export type ShopFilters = Record<ShopFilterKey, string>;
export const NO_SHOP_FILTERS: ShopFilters = { addedBy: "", user: "", date: "", city: "" };

/** Just enough of an app user to know which shops are theirs. */
export type ShopUser = { id: string; name: string; salesmanIds?: string[] };

const FIRST_POSSIBLE = Date.UTC(2024, 0, 1);

const dayById = new Map<string, string>(); // dates are slow to format and never change

/**
 * The day (app clock) a shop was added. Shop ids end in the moment they were made
 * (see `uid`), so this works for shops saved before anyone thought to ask.
 */
export function shopAddedDate(shop: Pick<Retailer, "id">, now = Date.now()): string {
  let day = dayById.get(shop.id);
  if (day === undefined) {
    const made = shop.id.length > 12 ? parseInt(shop.id.slice(-8), 36) : NaN;
    day = made > FIRST_POSSIBLE && made < now + 86_400_000 ? appDateKey(new Date(made)) : NOT_RECORDED;
    dayById.set(shop.id, day);
  }
  return day;
}

/** A user's shops: those they added, and those of the salesmen linked to them. */
export function isUsersShop(shop: Retailer, user: ShopUser) {
  return shop.addedByUserId === user.id || (!!shop.salesmanId && !!user.salesmanIds?.includes(shop.salesmanId));
}

function matches(shop: Retailer, key: ShopFilterKey, value: string, users: Map<string, ShopUser>) {
  if (!value) return true;
  if (key === "addedBy") return (shop.addedByName?.trim() || NOT_RECORDED) === value;
  if (key === "date") return shopAddedDate(shop) === value;
  if (key === "city") return (normalizeCity(shop.city || "") || NOT_RECORDED) === value;
  const user = users.get(value);
  return !!user && isUsersShop(shop, user);
}

export function filterShops(shops: Retailer[], filters: ShopFilters, users: ShopUser[], skip?: ShopFilterKey) {
  const byId = new Map(users.map((u) => [u.id, u]));
  const active = (Object.keys(filters) as ShopFilterKey[]).filter((k) => k !== skip && filters[k]);
  return active.length ? shops.filter((s) => active.every((k) => matches(s, k, filters[k], byId))) : shops;
}

export type FilterOption = { value: string; count: number };

/**
 * What each drop-down offers: only values found among the shops, counted with the
 * other filters applied, so a choice never leads to an unexpected empty list.
 */
export function shopFilterOptions(shops: Retailer[], filters: ShopFilters, users: ShopUser[]): Record<ShopFilterKey, FilterOption[]> {
  const tally = (key: ShopFilterKey, valueOf: (s: Retailer) => string) => {
    const counts = new Map<string, number>();
    shops.forEach((s) => counts.set(valueOf(s), 0));
    filterShops(shops, filters, users, key).forEach((s) => counts.set(valueOf(s), (counts.get(valueOf(s)) || 0) + 1));
    return Array.from(counts, ([value, count]) => ({ value, count }));
  };
  // "Not recorded" always goes last.
  const order = (compare: (a: string, b: string) => number) => (a: FilterOption, b: FilterOption) =>
    a.value === NOT_RECORDED ? 1 : b.value === NOT_RECORDED ? -1 : compare(a.value, b.value);
  const byName = (a: string, b: string) => a.localeCompare(b);

  const others = filterShops(shops, filters, users, "user");
  return {
    addedBy: tally("addedBy", (s) => s.addedByName?.trim() || NOT_RECORDED).sort(order(byName)),
    date: tally("date", (s) => shopAddedDate(s)).sort(order((a, b) => b.localeCompare(a))),
    city: tally("city", (s) => normalizeCity(s.city || "") || NOT_RECORDED).sort(order(byName)),
    user: users
      .filter((u) => shops.some((s) => isUsersShop(s, u)))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((u) => ({ value: u.id, count: others.filter((s) => isUsersShop(s, u)).length })),
  };
}
