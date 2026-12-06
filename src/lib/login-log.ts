// The rules of Login Records: when a login starts, how long it lasted and how it ended.
// Nothing here touches storage or the network (see login-records.ts), so it can be checked on its own.

export type LoginRecord = {
  id: string;
  /** App user id, or "owner" while the app has no user accounts. */
  userId: string;
  name: string;
  device: string;
  /** Epoch ms. */
  start: number;
  /** Last time the app was seen open. */
  seen: number;
  /** Time the app was open on screen. */
  activeMs: number;
  /** True: the PIN was entered. False: the app was opened while still signed in. */
  pin: boolean;
  /** Set when the user signed out. Missing: the app was just closed or left. */
  out?: number;
  /** Salesmen the user was handling then: the record goes wherever those salesmen go. */
  sm?: string[];
};

export type Who = { id: string; name: string; sm?: string[] };

/** Away for longer than this and coming back counts as a new login. */
export const IDLE_MS = 15 * 60_000;
/** The longest stretch between two checks that still counts as time on screen (longer: the device was asleep). */
const MAX_STEP_MS = 60_000;
/** Other devices report at least every 5 minutes while open. */
const ACTIVE_WITHIN_MS = 7 * 60_000;

const addTime = (r: LoginRecord, now: number, count: boolean): LoginRecord => {
  const gap = now - r.seen;
  return { ...r, seen: now, activeMs: r.activeMs + (count && gap > 0 && gap <= MAX_STEP_MS ? gap : 0) };
};

const openRecordOf = (records: LoginRecord[], userId: string) =>
  records.filter((r) => r.userId === userId && !r.out).sort((a, b) => b.start - a.start)[0];

/** The user signed out (or someone else took over on this screen). */
export function signOutRecord(records: LoginRecord[], userId: string, now: number, count: boolean) {
  const open = openRecordOf(records, userId);
  if (!open) return { records, changed: undefined };
  const changed: LoginRecord = { ...addTime(open, now, count), out: now };
  return { records: records.map((r) => (r.id === open.id ? changed : r)), changed };
}

/**
 * One check of "who is using the app".
 * `tracking` is who this screen was recording at the last check (undefined right after opening).
 * `count` says whether the app was on screen since then. `pin` says the PIN was just entered.
 */
export function stepLog(
  records: LoginRecord[],
  input: { tracking: string | null | undefined; who: Who | null; now: number; count: boolean; pin: boolean; device: string; newId: () => string }
) {
  const { tracking, who, now, count, pin, device, newId } = input;
  const changed: LoginRecord[] = [];
  let next = records;

  if (tracking && tracking !== who?.id) {
    const closed = signOutRecord(next, tracking, now, count);
    next = closed.records;
    if (closed.changed) changed.push(closed.changed);
  }
  if (!who) return { records: next, changed, tracking: null };

  const switched = tracking !== undefined && tracking !== who.id;
  const open = openRecordOf(next, who.id);
  if (open && !pin && !switched && now - open.seen <= IDLE_MS) {
    const sm = Array.from(new Set([...(open.sm ?? []), ...(who.sm ?? [])]));
    const updated = { ...addTime(open, now, count), name: who.name, ...(sm.length ? { sm } : {}) };
    next = next.map((r) => (r.id === open.id ? updated : r));
    changed.push(updated);
  } else {
    const fresh: LoginRecord = { id: newId(), userId: who.id, name: who.name, device, start: now, seen: now, activeMs: 0, pin: pin || switched, ...(who.sm?.length ? { sm: who.sm } : {}) };
    next = [...next, fresh];
    changed.push(fresh);
  }
  return { records: next, changed, tracking: who.id };
}

export type LoginState = "Active now" | "Signed out" | "Closed without sign-out";

export function loginState(r: LoginRecord, now = Date.now()): LoginState {
  if (r.out) return "Signed out";
  return now - r.seen <= ACTIVE_WITHIN_MS ? "Active now" : "Closed without sign-out";
}

/**
 * Whose records someone who is not a Super User may see: their own, and those of the salesmen
 * linked to them now. Moving a salesman to another user moves that history with it.
 */
export function canSeeRecord(r: LoginRecord, viewerId: string, viewerSalesmen: string[]) {
  return r.userId === viewerId || !!r.sm?.some((id) => viewerSalesmen.includes(id));
}

export type LoginTotals = { userId: string; name: string; logins: number; withPin: number; activeMs: number; first: number; last: number };

/** One line per user, most time first. */
export function totalsByUser(records: LoginRecord[]): LoginTotals[] {
  const users = new Map<string, LoginTotals>();
  [...records]
    .sort((a, b) => a.start - b.start)
    .forEach((r) => {
      const t = users.get(r.userId) ?? { userId: r.userId, name: r.name, logins: 0, withPin: 0, activeMs: 0, first: r.start, last: 0 };
      t.name = r.name; // the newest spelling
      t.logins++;
      if (r.pin) t.withPin++;
      t.activeMs += r.activeMs;
      t.last = Math.max(t.last, r.out ?? r.seen);
      users.set(r.userId, t);
    });
  return Array.from(users.values()).sort((a, b) => b.activeMs - a.activeMs || a.name.localeCompare(b.name));
}

export function formatDuration(ms: number) {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return "< 1 min";
  const h = Math.floor(minutes / 60);
  return h ? `${h} h ${String(minutes % 60).padStart(2, "0")} min` : `${minutes} min`;
}
