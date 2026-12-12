// Live cross-device sync for OptiVisit.
// Mirrors the app's local data keys to a shared cloud table and keeps every
// installed device up to date in realtime. Changes made here and elsewhere are combined
// record by record (see sync-merge.ts), so saving on one device never drops another's work.

import { supabase } from "@/integrations/supabase/client";
import { isDeviceSyncOff, LIVE_SYNC_KEY } from "@/lib/live-sync";
import { getData, inDatabase, onDataWrite, putData, syncMetaStore } from "@/lib/optivisit-db";
import { marksOf, mergeData, sameData, type Marks } from "@/lib/sync-merge";

/** Data sets that are shared between devices. */
export const SYNC_KEYS = [
  "ov_visits",
  "ov_retailers",
  "ov_salesmen",
  "ov_products",
  "ov_custom_categories",
  "ov_plans",
  "ov_shop_acks",
  "ov_report_log",
  "ov_settings",
  "ov_users",
  "ov_access_profiles",
  "ov_theme",
  LIVE_SYNC_KEY,
] as const;

const K_DEVICE = "ov_device_id";
/** Sets changed here that the cloud does not have yet (survives closing the app). */
const K_DIRTY = "ov_sync_dirty";
/** Fingerprints of each set as it was at the last sync. */
const K_MARKS = "ov_sync_marks:";
const RETRY_MS = 30_000;
export const SYNC_EVENT = "ov-sync";

type Meta = Record<string, string>;

let started = false;
let originalSetItem: ((k: string, v: string) => void) | null = null;
let online = false;
let wasOff = false;

function deviceId(): string {
  let id = localStorage.getItem(K_DEVICE);
  if (!id) {
    id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem(K_DEVICE, id);
  }
  return id;
}

function readMeta(key: string): Meta {
  try {
    return JSON.parse(localStorage.getItem(syncMetaStore(key)) || "{}") as Meta;
  } catch {
    return {};
  }
}

function writeMeta(key: string, at: string) {
  const meta = readMeta(key);
  meta[key] = at;
  setRaw(syncMetaStore(key), JSON.stringify(meta));
}

/** Save without uploading it again. */
function setRaw(key: string, value: string) {
  if (inDatabase(key)) putData(key, value);
  else if (originalSetItem) originalSetItem.call(localStorage, key, value);
  else localStorage.setItem(key, value);
}

function notify() {
  window.dispatchEvent(new CustomEvent(SYNC_EVENT));
}

export function isSyncOnline() {
  return online;
}

function readDirty(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(K_DIRTY) || "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

let writes = 0;
function setDirty(key: string, on: boolean) {
  const dirty = readDirty();
  // A fresh stamp on every change shows whether more was saved while an upload was running.
  if (on) dirty[key] = `${Date.now()}-${++writes}`;
  else delete dirty[key];
  try {
    setRaw(K_DIRTY, JSON.stringify(dirty));
  } catch {
    /* storage full: the change still uploads from the pending timer */
  }
}

/** How many data sets still wait to be uploaded. */
export function pendingUploads() {
  return Object.keys(readDirty()).length;
}

const sameTime = (a: string, b: string) => new Date(a).getTime() === new Date(b).getTime();

function readMarks(key: string, at: string | undefined): Marks | null {
  try {
    const saved = JSON.parse(localStorage.getItem(K_MARKS + key) || "null") as { at: string; marks: Marks } | null;
    return saved && at && sameTime(saved.at, at) ? saved.marks : null;
  } catch {
    return null;
  }
}

/** Record that this device is in step with the cloud copy saved at `at`. */
function remember(key: string, value: unknown, at: string) {
  writeMeta(key, at);
  const marks = marksOf(value);
  try {
    if (marks) setRaw(K_MARKS + key, JSON.stringify({ at, marks }));
  } catch {
    /* without marks a later merge keeps everything from both sides */
  }
}

function readLocal(key: string): unknown {
  const raw = getData(key);
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Upload this device's copy. `expected` is the cloud version it was built on: if another device
 * has saved since, nothing is written and false is returned so the two can be combined first.
 */
async function upload(key: string, expected: string | undefined): Promise<boolean> {
  const value = readLocal(key);
  if (value === undefined) return true;
  const stamp = readDirty()[key];
  const at = new Date().toISOString();
  const row = { key, value: value as never, device_id: deviceId(), updated_at: at };
  if (expected === undefined) {
    const { error } = await supabase.from("sync_state").upsert(row, { onConflict: "key" });
    if (error) throw error;
  } else {
    const { data, error } = await supabase.from("sync_state").update(row).eq("key", key).eq("updated_at", expected).select("key");
    if (error) throw error;
    if (!data.length) return false;
  }
  remember(key, value, at);
  if (readDirty()[key] === stamp) setDirty(key, false);
  return true;
}

/** Bring one data set into step with the cloud, in both directions. Returns whether it changed here. */
async function reconcile(key: string): Promise<boolean> {
  let changedHere = false;
  for (let attempt = 0; attempt < 4; attempt++) {
    const head = await supabase.from("sync_state").select("updated_at").eq("key", key).limit(1);
    if (head.error) throw head.error;
    const cloudAt = head.data[0]?.updated_at;

    if (cloudAt === undefined) {
      // First sign-in on the cloud: upload what this device already has.
      await upload(key, undefined);
      return changedHere;
    }

    const synced = readMeta(key)[key];
    const cloudMoved = !synced || !sameTime(synced, cloudAt) || getData(key) === null;
    if (cloudMoved || !readMarks(key, synced)) {
      const { data, error } = await supabase.from("sync_state").select("value, updated_at").eq("key", key).limit(1);
      if (error) throw error;
      const row = data[0];
      if (!row) continue;
      const remote = row.value as unknown;
      const local = readLocal(key); // read after the download: something may have been saved meanwhile
      let next = remote;
      // A device that has never synced takes the cloud's copy.
      if (local !== undefined && synced) {
        if (!cloudMoved) next = local; // nobody else saved, so any difference was made here
        else if (readDirty()[key]) next = mergeData(readMarks(key, synced), local, remote);
      }
      if (local === undefined || !sameData(local, next)) {
        setRaw(key, JSON.stringify(next));
        changedHere = true;
      }
      remember(key, remote, row.updated_at);
      setDirty(key, !sameData(next, remote));
    }

    if (!readDirty()[key]) return changedHere;
    if (await upload(key, readMeta(key)[key])) return changedHere;
    // Someone else saved in between: go round again and combine.
  }
  throw new Error("Sync kept colliding");
}

// One at a time per data set, so an upload and a download never cross.
const queues = new Map<string, Promise<void>>();
const retries = new Map<string, ReturnType<typeof setTimeout>>();

function sync(key: string): Promise<void> {
  const next = (queues.get(key) ?? Promise.resolve()).then(async () => {
    const theSwitch = key === LIVE_SYNC_KEY;
    if (!theSwitch) {
      // Let a running check of the Live Sync switch finish first. While off, changes stay marked.
      await queues.get(LIVE_SYNC_KEY);
      if (isDeviceSyncOff()) return;
    }
    try {
      if (await reconcile(key)) notify();
      online = true;
      if (theSwitch) checkLiveSync();
    } catch {
      // No connection or the cloud refused: the change stays marked and is tried again.
      if (!retries.has(key)) {
        retries.set(
          key,
          setTimeout(() => {
            retries.delete(key);
            void sync(key);
          }, RETRY_MS)
        );
      }
    }
  });
  queues.set(key, next);
  return next;
}

const pending = new Map<string, ReturnType<typeof setTimeout>>();
/** Catch up when this device comes back onto Live Sync (switched on, or another user signed in). */
export function checkLiveSync() {
  const off = isDeviceSyncOff();
  const resumed = wasOff && !off;
  wasOff = off;
  if (resumed) void initialSync();
}

/** A change saved on this device: remember it at once, upload shortly. */
function localChange(key: string) {
  setDirty(key, true);
  if (key === LIVE_SYNC_KEY) checkLiveSync();
  const existing = pending.get(key);
  if (existing) clearTimeout(existing);
  pending.set(
    key,
    setTimeout(() => {
      pending.delete(key);
      void sync(key);
    }, 400)
  );
}

const isShared = (key: string) => (SYNC_KEYS as readonly string[]).includes(key);

/** Start syncing. Safe to call once, from the browser only. */
export function startSync() {
  if (started || typeof window === "undefined") return;
  started = true;

  // Capture every local write to a shared data set and mirror it to the cloud.
  originalSetItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = function patchedSetItem(key: string, value: string) {
    originalSetItem!.call(localStorage, key, value);
    if (isShared(key)) localChange(key);
  } as typeof localStorage.setItem;
  // The large data sets are not in localStorage, so they report their own changes.
  onDataWrite((key) => {
    if (isShared(key)) localChange(key);
  });

  wasOff = isDeviceSyncOff();
  void initialSync();

  const channel = supabase
    .channel("ov_sync_state")
    .on("postgres_changes", { event: "*", schema: "public", table: "sync_state" }, (payload) => {
      const row = payload.new as { key?: string; device_id?: string | null; updated_at?: string } | null;
      if (!row?.key || !isShared(row.key)) return;
      if (row.device_id === deviceId()) return;
      const synced = readMeta(row.key)[row.key];
      if (synced && row.updated_at && sameTime(synced, row.updated_at)) return;
      void sync(row.key);
    })
    .subscribe((status) => {
      online = status === "SUBSCRIBED";
    });

  window.addEventListener("online", () => void initialSync());
  // Phones pause the live connection in the background: catch up on return.
  let lastCatchUp = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || Date.now() - lastCatchUp < 15_000) return;
    lastCatchUp = Date.now();
    void initialSync();
  });

  return () => {
    supabase.removeChannel(channel);
  };
}

/** Check every data set against the cloud, the Live Sync switch first. */
export async function initialSync() {
  await sync(LIVE_SYNC_KEY);
  await Promise.all(SYNC_KEYS.filter((key) => key !== LIVE_SYNC_KEY).map(sync));
}
