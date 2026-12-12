// Where the app's large data sets live. localStorage stops at about 5 MB, so these are kept
// in IndexedDB and mirrored in memory, which lets the rest of the app keep reading them
// directly. Call openData() once before anything reads. Everything else stays in localStorage.

/** The data sets that grow with use. */
export const DB_KEYS = ["ov_visits", "ov_retailers", "ov_salesmen", "ov_products", "ov_plans", "ov_shop_acks", "ov_report_log"] as const;

/** The app's storage allowance, and the old one that still applies if IndexedDB is unusable. */
export const DATA_LIMIT = 500 * 1024 * 1024;
const LOCAL_LIMIT = 5 * 1024 * 1024;

export const SAVE_FAILED_EVENT = "ov-save-failed";

const DB_NAME = "ov_data";
const STORE = "sets";
/** When the sets moved out of localStorage (epoch ms). */
const K_MOVED = "ov_data_moved";
/** The old copies stay this long, so a tab still running the previous version never sees empty lists. */
const KEEP_OLD_COPY_MS = 7 * 24 * 60 * 60 * 1000;
/** Sync times, kept apart for moved sets so a rolled-back version downloads them afresh. */
const K_META = "ov_sync_meta";
const K_META_DB = "ov_sync_meta_db";

let mode: "closed" | "db" | "local" = "closed";
let connection: IDBDatabase | null = null;
let opening: Promise<void> | null = null;
let channel: BroadcastChannel | null = null;
const cache = new Map<string, string>();
const writeListeners = new Set<(key: string) => void>();

const isLargeKey = (key: string) => (DB_KEYS as readonly string[]).includes(key);

/** Whether this key is held in IndexedDB (as opposed to localStorage). */
export const inDatabase = (key: string) => mode === "db" && isLargeKey(key);

export const syncMetaStore = (key: string) => (inDatabase(key) ? K_META_DB : K_META);

function connect(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Storage did not answer")), 8000);
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      clearTimeout(timer);
      const db = request.result;
      db.onclose = db.onversionchange = () => {
        db.close();
        if (connection === db) connection = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      clearTimeout(timer);
      reject(request.error);
    };
  });
}

/** One transaction, retried once on a fresh connection (phones drop it in the background). */
async function run(access: IDBTransactionMode, work: (store: IDBObjectStore) => void): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      // No await when already connected, so writes are queued in the order they are made.
      if (!connection) connection = await connect();
      const db = connection;
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, access, { durability: "strict" });
        tx.oncomplete = () => resolve();
        tx.onerror = tx.onabort = () => reject(tx.error);
        work(tx.objectStore(STORE));
      });
      return;
    } catch (error) {
      connection?.close();
      connection = null;
      if (attempt > 0) throw error;
    }
  }
}

function readSyncMeta(name: string): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(name) || "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

/** First run: copy the large sets from localStorage, and check them before relying on the copy. */
async function moveIntoDatabase() {
  const old = DB_KEYS.flatMap((key) => {
    const value = localStorage.getItem(key);
    return value === null ? [] : [[key, value] as const];
  });
  await run("readwrite", (store) => old.forEach(([key, value]) => store.put(value, key)));
  const check = new Map<string, unknown>();
  await run("readonly", (store) =>
    old.forEach(([key]) => {
      const request = store.get(key);
      request.onsuccess = () => check.set(key, request.result);
    })
  );
  if (old.some(([key, value]) => check.get(key) !== value)) throw new Error("Copied data does not match");
  old.forEach(([key, value]) => cache.set(key, value));

  const meta = readSyncMeta(K_META);
  const metaDb: Record<string, string> = {};
  DB_KEYS.forEach((key) => {
    if (meta[key]) metaDb[key] = meta[key];
    delete meta[key];
  });
  try {
    localStorage.setItem(K_META_DB, JSON.stringify(metaDb));
    localStorage.setItem(K_META, JSON.stringify(meta));
    localStorage.setItem(K_MOVED, String(Date.now()));
  } catch {
    // localStorage is completely full: make room now instead of keeping the old copies.
    DB_KEYS.forEach((key) => localStorage.removeItem(key));
    localStorage.setItem(K_META_DB, JSON.stringify(metaDb));
    localStorage.setItem(K_META, JSON.stringify(meta));
    localStorage.setItem(K_MOVED, String(Date.now()));
  }
}

async function load() {
  const moved = Number(localStorage.getItem(K_MOVED)) || 0;
  try {
    await run("readonly", (store) =>
      DB_KEYS.forEach((key) => {
        const request = store.get(key);
        request.onsuccess = () => {
          if (typeof request.result === "string") cache.set(key, request.result);
        };
      })
    );
    if (!moved) await moveIntoDatabase();
    else if (Date.now() - moved > KEEP_OLD_COPY_MS) DB_KEYS.forEach((key) => localStorage.removeItem(key));
  } catch (error) {
    // Once moved, the data is only here: never carry on with empty lists that could be synced.
    if (moved) throw error;
    cache.clear();
    mode = "local";
    return;
  }
  mode = "db";
  if (typeof BroadcastChannel !== "undefined") {
    // Other open tabs of this browser share the data, so keep their copies current.
    channel = new BroadcastChannel(DB_NAME);
    channel.onmessage = (event: MessageEvent<{ key: string; value: string }>) =>
      cache.set(event.data.key, event.data.value);
  }
}

export function openData(): Promise<void> {
  opening ??= load().catch((error) => {
    opening = null;
    throw error;
  });
  return opening;
}

export function getData(key: string): string | null {
  if (!isLargeKey(key) || mode === "local") return localStorage.getItem(key);
  if (mode === "closed") throw new Error("App data is not open yet");
  return cache.get(key) ?? null;
}

/** Save without announcing it: for data that has just arrived from the cloud. */
export function putData(key: string, value: string) {
  cache.set(key, value);
  channel?.postMessage({ key, value });
  run("readwrite", (store) => store.put(cache.get(key), key)).catch(() => {
    window.dispatchEvent(new CustomEvent(SAVE_FAILED_EVENT));
  });
}

/** Save a change made on this device. */
export function setData(key: string, value: string) {
  if (isLargeKey(key) && mode === "closed") throw new Error("App data is not open yet");
  // localStorage writes are picked up by the sync module itself.
  if (!inDatabase(key)) return localStorage.setItem(key, value);
  putData(key, value);
  writeListeners.forEach((listener) => listener(key));
}

/** Called after each local change to a set held in IndexedDB. */
export function onDataWrite(listener: (key: string) => void) {
  writeListeners.add(listener);
}

/** Empty the database, for "Erase all data". */
export async function eraseData() {
  cache.clear();
  if (mode === "db") await run("readwrite", (store) => store.clear());
}

/** Characters of app data saved on this device, and the allowance they count against. */
export function dataUsage() {
  const large = mode === "db";
  let chars = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i) ?? "";
    // The temporary old copies of moved sets are not counted twice.
    if (large && isLargeKey(key)) continue;
    chars += key.length + (localStorage.getItem(key)?.length ?? 0);
  }
  cache.forEach((value, key) => (chars += key.length + value.length));
  return { chars, limit: large ? DATA_LIMIT : LOCAL_LIMIT, large };
}
