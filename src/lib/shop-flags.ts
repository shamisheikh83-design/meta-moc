// New and edited shops. Every change is written on the shop and kept; a flag shows until the
// person looking has acknowledged it. Each user acknowledges for themselves.

import { normalizeCity } from "./report-counts";
import { store, type Retailer, type ShopChange } from "./optivisit-store";

const MAX_LOG = 20;

const FIELDS: [keyof Retailer, string][] = [
  ["name", "Name"],
  ["owner", "Owner"],
  ["city", "City"],
  ["area", "Area"],
  ["phone", "Phone"],
  ["address", "Address"],
  ["category", "Category"],
  ["notes", "Notes"],
];

const text = (value: unknown) => String(value ?? "").trim();
const areaKey = (r: Retailer) => `${normalizeCity(r.city || "")}|${text(r.area).toLowerCase()}`;

/** The areas already used by shops, to tell a brand new area from a known one. */
export const knownAreas = (shops: Retailer[]) => new Set(shops.filter((r) => text(r.area)).map(areaKey));

function append(shop: Retailer, change: ShopChange): Retailer {
  const log = [...(shop.log ?? []), change];
  // The "added" entry stays however long the history grows.
  const kept = log.length <= MAX_LOG ? log : [...log.slice(0, 1), ...log.slice(1 - MAX_LOG)];
  return { ...shop, log: kept };
}

export function markAdded(shop: Retailer, by: string | undefined, known: Set<string>): Retailer {
  const newArea = text(shop.area) && !known.has(areaKey(shop)) ? text(shop.area) : undefined;
  return append(shop, { at: new Date().toISOString(), by, type: "added", fields: [], newArea });
}

/** `next` with what differs from `before` written on it; unchanged shops come back as they are. */
export function markChanged(before: Retailer, next: Retailer, by: string | undefined, known: Set<string>): Retailer {
  const fields = FIELDS.filter(([key]) => text(before[key]) !== text(next[key])).map(([, label]) => label);
  const moved = (before.salesmanId ?? "") !== (next.salesmanId ?? "");
  if (!fields.length && !moved) return next;
  const newArea = fields.includes("Area") && text(next.area) && !known.has(areaKey(next)) ? text(next.area) : undefined;
  return append(next, {
    at: new Date().toISOString(),
    by,
    type: moved && !fields.length ? "assigned" : "edited",
    fields: moved ? [...fields, "Salesman"] : fields,
    newArea,
  });
}

/* ---------- Acknowledging ---------- */

export type AckMap = Map<string, string>;

/** For one user: shop id → time of the newest change they have acknowledged. */
export function acksFor(userId: string): AckMap {
  const prefix = `${userId}|`;
  return new Map(store.getShopAcks().filter((a) => a.id.startsWith(prefix)).map((a) => [a.id.slice(prefix.length), a.at]));
}

/** The changes this user has not acknowledged yet. */
export const pendingChanges = (shop: Retailer, acks: AckMap) =>
  (shop.log ?? []).filter((c) => c.at > (acks.get(shop.id) ?? ""));

export function acknowledge(userId: string, shops: Retailer[]) {
  const all = new Map(store.getShopAcks().map((a) => [a.id, a]));
  shops.forEach((shop) => {
    const last = shop.log?.[shop.log.length - 1];
    if (last) all.set(`${userId}|${shop.id}`, { id: `${userId}|${shop.id}`, at: last.at });
  });
  store.setShopAcks(Array.from(all.values()));
}

export type ShopFlagKind = "New" | "Newly assigned" | "Updated";

export function flagOf(pending: ShopChange[]): ShopFlagKind | null {
  if (!pending.length) return null;
  if (pending.some((c) => c.type === "added")) return "New";
  return pending.some((c) => c.fields.includes("Salesman")) ? "Newly assigned" : "Updated";
}

/* ---------- Team › Retailers "Show" filter ---------- */

export const CHANGE_VIEWS = [
  { id: "all", label: "All shops" },
  { id: "pending", label: "Needs my acknowledgement" },
  { id: "added", label: "Newly added" },
  { id: "edited", label: "Edited" },
  { id: "assigned", label: "Newly assigned" },
  { id: "newArea", label: "New area" },
  { id: "unassigned", label: "Unassigned" },
  { id: "noArea", label: "Missing area" },
] as const;
export type ChangeView = (typeof CHANGE_VIEWS)[number]["id"];

export function matchesView(shop: Retailer, view: ChangeView, acks: AckMap): boolean {
  const log = shop.log ?? [];
  switch (view) {
    case "pending":
      return pendingChanges(shop, acks).length > 0;
    case "added":
      return log.some((c) => c.type === "added");
    case "edited":
      return log.some((c) => c.type === "edited");
    case "assigned":
      return log.some((c) => c.type !== "added" && c.fields.includes("Salesman"));
    case "newArea":
      return log.some((c) => c.newArea);
    case "unassigned":
      return !shop.salesmanId;
    case "noArea":
      return !text(shop.area);
    default:
      return true;
  }
}
