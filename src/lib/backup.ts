// Settings › Backup & Restore: what goes into each kind of backup file, and putting one back.
// A file holds each saved set exactly as the app stores it.

import { getData, setData } from "./optivisit-db";

export type BackupKind = "settings" | "data";

/** Shared with every device. */
const SHARED: Record<BackupKind, { key: string; label: string }[]> = {
  settings: [
    { key: "ov_users", label: "User accounts" },
    { key: "ov_access_profiles", label: "Access level profiles" },
    { key: "ov_settings", label: "App settings" },
    { key: "ov_theme", label: "Themes" },
    { key: "ov_products", label: "Products" },
    { key: "ov_custom_categories", label: "Product categories" },
    { key: "ov_plans", label: "Visit plans" },
  ],
  data: [
    { key: "ov_visits", label: "Visits" },
    { key: "ov_retailers", label: "Retailers" },
    { key: "ov_salesmen", label: "Salesmen" },
    { key: "ov_shop_acks", label: "Shop acknowledgements" },
    { key: "ov_report_log", label: "Report history" },
  ],
};

/** Choices kept on this device only: part of a settings backup. */
const DEVICE_KEYS = ["ov_report_range", "ov_report_salesmen", "ov_report_cities", "ov_report_chart_views", "ov_recent_salesmen", "ov_access_user_manual_order"];
const DEVICE_PREFIXES = ["ov_display_", "ov_dash_cards_", "ov_visits_period_"];
const isDeviceKey = (key: string) => DEVICE_KEYS.includes(key) || DEVICE_PREFIXES.some((p) => key.startsWith(p));

export type Backup = { app: "meta-opti-connect"; kind: BackupKind; version: 1; createdAt: string; items: Record<string, string> };

export function makeBackup(kind: BackupKind): Backup {
  const items: Record<string, string> = {};
  SHARED[kind].forEach(({ key }) => {
    const value = getData(key);
    // An empty list is recorded as such, so restoring data gives exactly what was there.
    if (value !== null) items[key] = value;
    else if (kind === "data") items[key] = "[]";
  });
  if (kind === "settings") {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i) ?? "";
      const value = isDeviceKey(key) ? localStorage.getItem(key) : null;
      if (value !== null) items[key] = value;
    }
  }
  return { app: "meta-opti-connect", kind, version: 1, createdAt: new Date().toISOString(), items };
}

function json(text: string | null | undefined): unknown {
  try {
    return text ? (JSON.parse(text) as unknown) : undefined;
  } catch {
    return undefined;
  }
}

const sizeOf = (value: unknown) => (Array.isArray(value) ? value.length : value && typeof value === "object" ? Object.keys(value).length : 0);
const hasIds = (value: unknown) => Array.isArray(value) && value.every((r) => typeof (r as { id?: unknown } | null)?.id === "string");

/** One line per list: how many records the file holds and how many are here now. */
export function compareBackup(backup: Backup) {
  return SHARED[backup.kind]
    .filter(({ key }) => key !== "ov_settings" && key !== "ov_theme" && backup.items[key] !== undefined)
    .map(({ key, label }) => ({ label, inFile: sizeOf(json(backup.items[key])), now: sizeOf(json(getData(key))) }));
}

export type Opened = { ok: true; backup: Backup; notes: string[] } | { ok: false; error: string };

/** Check a chosen file before anything is changed. */
export function openBackup(text: string, kind: BackupKind): Opened {
  const file = json(text) as Partial<Backup> | undefined;
  if (!file || file.app !== "meta-opti-connect" || !file.items || typeof file.items !== "object")
    return { ok: false, error: "This is not a Meta Opti Connect backup file." };
  if (file.kind !== kind)
    return { ok: false, error: file.kind === "data" ? "This is a Data backup. Use Restore data." : "This is a Settings backup. Use Restore settings." };
  if (file.version !== 1) return { ok: false, error: "This backup was made by a newer version of the app." };

  // Only the sets a backup of this kind may hold are ever taken from a file.
  const items: Record<string, string> = {};
  const shared = new Set(SHARED[kind].map((s) => s.key));
  for (const [key, value] of Object.entries(file.items)) {
    if (typeof value === "string" && (shared.has(key) || (kind === "settings" && isDeviceKey(key)))) items[key] = value;
  }
  const damaged: Opened = { ok: false, error: "The file is damaged or incomplete. Nothing was changed." };
  const notes: string[] = [];
  if (kind === "data") {
    if (!["ov_visits", "ov_retailers", "ov_salesmen"].every((key) => hasIds(json(items[key])))) return damaged;
  } else {
    if (!Object.keys(items).length) return damaged;
    if ([...shared].some((key) => key in items && json(items[key]) === undefined)) return damaged;
    if ("ov_users" in items) {
      const users = json(items.ov_users) as { role?: string; pinHash?: string }[];
      if (!hasIds(users)) return damaged;
      if (!users.length) {
        delete items.ov_users;
        notes.push("The file has no user accounts, so the accounts here are kept.");
      } else if (!users.some((u) => u.role === "Super Admin" && u.pinHash)) {
        return { ok: false, error: "The file has no Super User, so nobody could manage the app after restoring it." };
      }
    }
  }
  return {
    ok: true,
    notes,
    backup: { app: "meta-opti-connect", kind, version: 1, createdAt: String(file.createdAt ?? ""), items },
  };
}

/** Ids of the user accounts in a settings backup; null when it leaves accounts alone. */
export function backupUserIds(backup: Backup): string[] | null {
  const users = json(backup.items.ov_users) as { id: string }[] | undefined;
  return users ? users.map((u) => u.id) : null;
}

/** Replace what is here with the file's copy. The usual sync then sends it to the other devices. */
export function restoreBackup(backup: Backup) {
  Object.entries(backup.items)
    .sort(([a], [b]) => Number(a === "ov_users") - Number(b === "ov_users")) // accounts last
    .forEach(([key, value]) => setData(key, value));
}
