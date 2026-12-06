// Records who used the app and for how long.
// Each device keeps its own records and uploads them to the cloud table, one row per day:
// `ov_login:<yyyy-mm-dd>:<device>`. A device only ever writes its own rows, so nothing needs merging.

import { supabase } from "@/integrations/supabase/client";
import { addDaysToDateKey, appDateKey } from "./app-time";
import { signOutRecord, stepLog, type LoginRecord, type Who } from "./login-log";
import { accessStore, scopedSalesmanIds } from "./optivisit-access";
import { uid } from "./optivisit-store";

export const LOGIN_ROW_PREFIX = "ov_login:";
const K_LOG = "ov_login_records";
const TICK_MS = 15_000;
const UPLOAD_EVERY_MS = 5 * 60_000;
const TIMEOUT_MS = 10_000;
/** How long this device keeps its own copy once it is uploaded. The cloud keeps everything. */
const KEEP_MS = 45 * 24 * 60 * 60_000;

type Saved = {
  device: string;
  records: LoginRecord[];
  /** Days with changes the cloud does not have yet → a stamp of the latest change. */
  unsent: Record<string, string>;
};

function load(): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(K_LOG) || "null") as Saved | null;
    if (saved?.device && Array.isArray(saved.records)) return { ...saved, unsent: saved.unsent ?? {} };
  } catch {
    /* start again below */
  }
  // A new id whenever the records start empty (new device, erased data): earlier cloud rows stay untouched.
  return { device: uid(), records: [], unsent: {} };
}

function save(log: Saved) {
  try {
    localStorage.setItem(K_LOG, JSON.stringify(log));
  } catch {
    /* storage full: recording is not worth interrupting anyone's work */
  }
}

let stamps = 0;
const dayOf = (r: LoginRecord) => appDateKey(new Date(r.start));

function store(log: Saved, records: LoginRecord[], changed: LoginRecord[]) {
  const unsent = { ...log.unsent };
  changed.forEach((r) => (unsent[dayOf(r)] = `${Date.now()}-${++stamps}`));
  const oldest = Date.now() - KEEP_MS;
  save({ ...log, records: records.filter((r) => r.seen >= oldest || unsent[dayOf(r)]), unsent });
}

function deviceName() {
  const ua = navigator.userAgent;
  const kind = /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua)) ? "Tablet" : /Mobi|iPhone/i.test(ua) ? "Phone" : "Computer";
  const browser = /Edg/i.test(ua) ? "Edge" : /SamsungBrowser/i.test(ua) ? "Samsung" : /Firefox|FxiOS/i.test(ua) ? "Firefox" : /Chrome|CriOS/i.test(ua) ? "Chrome" : /Safari/i.test(ua) ? "Safari" : "Browser";
  return `${kind} · ${browser}`;
}

function whoIsHere(): Who | null {
  const users = accessStore.getUsers();
  if (users.length === 0) return { id: "owner", name: "Owner (no user accounts)" };
  const id = accessStore.getCurrentUserId();
  const user = users.find((u) => u.id === id);
  // Links are only meant for Agents, Members and Guests: others see every salesman anyway.
  return user ? { id: user.id, name: user.name, sm: scopedSalesmanIds(user) ?? [] } : null;
}

let tracking: string | null | undefined;
let pinJustEntered = false;
let wasVisible = false;
let lastUpload = 0;

function check() {
  const log = load();
  const result = stepLog(log.records, {
    tracking,
    who: whoIsHere(),
    now: Date.now(),
    count: wasVisible,
    pin: pinJustEntered,
    device: deviceName(),
    newId: uid,
  });
  const userChanged = result.tracking !== tracking;
  tracking = result.tracking;
  if (result.tracking) pinJustEntered = false;
  wasVisible = document.visibilityState === "visible";
  if (result.changed.length) store(log, result.records, result.changed);
  if (userChanged || Date.now() - lastUpload >= UPLOAD_EVERY_MS) void uploadLoginRecords();
}

/** The sign-in screen accepted a PIN: the next check starts a new login. */
export function noteSignIn() {
  pinJustEntered = true;
}

/** Call when the app is locked by signing out. */
export function noteSignOut() {
  if (tracking) {
    const log = load();
    const result = signOutRecord(log.records, tracking, Date.now(), wasVisible);
    if (result.changed) store(log, result.records, [result.changed]);
  }
  tracking = undefined;
  void uploadLoginRecords();
}

/** Check straight away, e.g. after someone else signs in from inside the app. */
export function checkLoginUser() {
  if (tracking === undefined) return;
  // In the background (e.g. data arriving from another device) only a change of person matters:
  // anything else would make an app nobody is looking at seem in use.
  if (document.visibilityState !== "visible" && (whoIsHere()?.id ?? null) === tracking) return;
  check();
}

/** Record while the app is unlocked. Returns how to stop (stopping is not signing out). */
export function startLoginTracking() {
  wasVisible = false;
  check();
  // Hidden pages are not on screen: nothing to add until they are shown again.
  const timer = window.setInterval(() => {
    if (document.visibilityState === "visible") check();
  }, TICK_MS);
  const onVisibility = () => {
    if (document.visibilityState === "visible") {
      wasVisible = false; // the time away does not count
      check();
    } else {
      check();
      void uploadLoginRecords();
    }
  };
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

let uploading: Promise<void> = Promise.resolve();

/** Send this device's unsent days to the cloud. Without internet they wait for the next try. */
export function uploadLoginRecords(): Promise<void> {
  lastUpload = Date.now();
  uploading = uploading.then(async () => {
    const log = load();
    for (const [day, stamp] of Object.entries(log.unsent)) {
      try {
        const { error } = await supabase
          .from("sync_state")
          .upsert(
            {
              key: `${LOGIN_ROW_PREFIX}${day}:${log.device}`,
              value: log.records.filter((r) => dayOf(r) === day) as never,
              device_id: log.device,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "key" }
          )
          .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
        if (error) return;
      } catch {
        return;
      }
      const latest = load();
      if (latest.device === log.device && latest.unsent[day] === stamp) {
        delete latest.unsent[day];
        save(latest);
      }
    }
  });
  return uploading;
}

if (typeof window !== "undefined") window.addEventListener("online", () => void uploadLoginRecords());

const PAGE = 1000;

/**
 * Every device's logins that started between two app-clock days (inclusive).
 * `complete` is false when the cloud could not be reached, leaving only this device's.
 */
export async function fetchLoginRecords(from: string, to: string): Promise<{ records: LoginRecord[]; complete: boolean }> {
  checkLoginUser();
  // Known to be offline: show this device's records at once instead of waiting for tries to fail.
  const offline = !navigator.onLine;
  if (!offline) await uploadLoginRecords();
  const byId = new Map<string, LoginRecord>();
  const take = (r: LoginRecord) => {
    const day = dayOf(r);
    const known = byId.get(r.id);
    if (day >= from && day <= to && (!known || r.seen > known.seen)) byId.set(r.id, r);
  };
  let complete = !offline;
  try {
    for (let page = 0; !offline; page++) {
      const { data, error } = await supabase
        .from("sync_state")
        .select("key, value")
        .gte("key", `${LOGIN_ROW_PREFIX}${from}`)
        .lt("key", `${LOGIN_ROW_PREFIX}${addDaysToDateKey(to, 1)}`)
        .order("key")
        .range(page * PAGE, page * PAGE + PAGE - 1)
        .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
      if (error) throw error;
      data.forEach((row) => {
        if (row.key.startsWith(LOGIN_ROW_PREFIX) && Array.isArray(row.value)) (row.value as unknown as LoginRecord[]).forEach(take);
      });
      if (data.length < PAGE) break;
    }
  } catch {
    complete = false;
  }
  load().records.forEach(take);
  return { records: Array.from(byId.values()).sort((a, b) => b.start - a.start), complete };
}
