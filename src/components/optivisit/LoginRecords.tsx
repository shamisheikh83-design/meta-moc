// The Login Records tab: who used the app, when, and for how long.
// Opens only after the signed-in person's PIN, and locks again when the tab is left.
// Super Users see everyone; others see their own logins and those of the salesmen linked to them.

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Lock, RefreshCw, Unlock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addDaysToDateKey, appDateKey, formatAppDate, formatAppTime } from "@/lib/app-time";
import { fetchLoginRecords } from "@/lib/login-records";
import { canSeeRecord, formatDuration, loginState, totalsByUser, type LoginRecord, type LoginState } from "@/lib/login-log";
import { accessStore, matchSuperUserPin, ownerUserId, scopedSalesmanIds, verifyPin, type AppUser } from "@/lib/optivisit-access";
import { store, type Salesman } from "@/lib/optivisit-store";

const ALL = "__all";
const PAGE_SIZE = 50;
const MAX_TRIES = 5;
const WAIT_MS = 30_000;

// Kept outside the component so closing the section does not reset the count.
let wrongTries = 0;
let waitUntil = 0;

const day = (ms: number) => formatAppDate(new Date(ms), { day: "2-digit", month: "short" });
const time = (ms: number) => formatAppTime(new Date(ms));
const moment = (ms: number) => `${day(ms)}, ${time(ms)}`;

const STATE_STYLE: Record<LoginState, string> = {
  "Active now": "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  "Signed out": "bg-muted text-muted-foreground",
  "Closed without sign-out": "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
};

function PinForm({ currentUser, onUnlock }: { currentUser: AppUser | null; onUnlock: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Signed out from User Management while the app stays open: only a Super User's PIN will do.
  const needsSuperUser = !currentUser && accessStore.getUsers().length > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const wait = Math.ceil((waitUntil - Date.now()) / 1000);
    if (wait > 0) return setError(`Too many wrong tries. Wait ${wait} seconds.`);
    setBusy(true);
    const ok = currentUser
      ? await verifyPin(currentUser, pin)
      : !!(await matchSuperUserPin(pin, store.getSettings().pinHash));
    setBusy(false);
    setPin("");
    if (ok) {
      wrongTries = 0;
      return onUnlock();
    }
    if (++wrongTries >= MAX_TRIES) {
      wrongTries = 0;
      waitUntil = Date.now() + WAIT_MS;
      setError("Too many wrong tries. Wait 30 seconds.");
    } else setError("That PIN is not correct.");
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Locked. Enter {needsSuperUser ? "a Super User PIN" : "your 4-digit PIN"} to open.
      </p>
      <div className="flex max-w-xs gap-2">
        <Input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          aria-label="PIN for Login Records"
          placeholder="PIN"
          value={pin}
          onChange={(e) => {
            setPin(e.target.value.replace(/\D/g, ""));
            setError("");
          }}
        />
        <Button type="submit" disabled={pin.length !== 4 || busy}>
          <Unlock className="mr-1 h-3.5 w-3.5" /> Unlock
        </Button>
      </div>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </form>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 space-y-0.5">
      <span className="block text-[0.6875rem] font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border px-3 py-2">
      <dt className="text-[0.6875rem] font-medium text-muted-foreground">{label}</dt>
      <dd className="text-base font-semibold leading-tight tabular-nums break-words">{value}</dd>
    </div>
  );
}

const TOTAL_ROW =
  "grid grid-cols-2 gap-x-3 gap-y-0.5 px-3 py-2 text-xs lg:grid-cols-[minmax(0,1.6fr)_5rem_5rem_7rem_minmax(0,1.1fr)_minmax(0,1.1fr)]";
const LOGIN_ROW =
  "grid grid-cols-2 gap-x-3 gap-y-0.5 px-3 py-2 text-xs lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_6rem_minmax(0,1.3fr)_minmax(0,1fr)]";
const HEAD = "hidden border-b bg-muted/40 font-medium text-muted-foreground lg:grid";

/** The label shown beside a value on phones, where there is no header row. */
const Tag = ({ children }: { children: string }) => <span className="text-muted-foreground lg:hidden">{children} </span>;

function Records({
  currentUser,
  salesmen,
  canChooseDates,
  canChoosePeople,
}: {
  currentUser: AppUser | null;
  salesmen: Salesman[];
  canChooseDates: boolean;
  canChoosePeople: boolean;
}) {
  const today = appDateKey();
  const weekAgo = addDaysToDateKey(today, -6);
  const [fromPick, setFrom] = useState(weekAgo);
  const [toPick, setTo] = useState(today);
  const from = canChooseDates && fromPick ? fromPick : weekAgo;
  const to = canChooseDates && toPick ? toPick : today;
  const [salesmanId, setSalesmanId] = useState(ALL);
  const [userId, setUserId] = useState(ALL);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [data, setData] = useState<{ records: LoginRecord[]; complete: boolean } | null>(null);
  const latest = useRef(0);

  const load = useCallback(() => {
    const request = ++latest.current;
    setData(null);
    if (from > to) return;
    void fetchLoginRecords(from, to).then((result) => {
      if (request === latest.current) setData(result);
    });
  }, [from, to]);
  useEffect(load, [load]);

  const users = accessStore.getUsers();
  const me = currentUser?.id ?? "owner";
  const seesAll = !currentUser || currentUser.role === "Super Admin";
  // The first Super User's own records stay hidden from the other Super User unless allowed.
  const ownerId = ownerUserId(users);
  const hideOwner = !!currentUser && seesAll && currentUser.id !== ownerId && !currentUser.seeOwnerRecords;
  const mySalesmen = scopedSalesmanIds(currentUser) ?? [];
  const allowedRecords = (data?.records ?? []).filter(
    (r) => !(hideOwner && r.userId === ownerId) && (seesAll || canSeeRecord(r, me, mySalesmen))
  );

  const salesmanList = salesmen
    .filter((s) => seesAll || mySalesmen.includes(s.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  /** Users handling this salesman now, for the note under the filters. */
  const usersOf = (s: Salesman) => users.filter((u) => scopedSalesmanIds(u)?.includes(s.id) || sameName(u.name, s.name));
  const salesman = canChoosePeople ? salesmanList.find((s) => s.id === salesmanId) : undefined;
  const handlers = salesman ? usersOf(salesman) : [];

  const names = new Map<string, string>(users.map((u) => [u.id, u.name]));
  (data?.records ?? []).forEach((r) => {
    if (!names.has(r.userId)) names.set(r.userId, r.userId === "owner" ? r.name : `${r.name} (removed)`);
  });
  const userChoices = Array.from(names, ([id, name]) => ({ id, name }))
    .filter((u) => !(hideOwner && u.id === ownerId))
    .filter((u) => seesAll || u.id === me || allowedRecords.some((r) => r.userId === u.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  // A salesman's logins: those made while handling them, and those of a user bearing their name.
  const records = allowedRecords.filter(
    (r) =>
      (!salesman || !!r.sm?.includes(salesman.id) || sameName(r.name, salesman.name)) &&
      (!canChoosePeople || userId === ALL || r.userId === userId)
  );
  const totals = totalsByUser(records);
  const totalMs = totals.reduce((sum, t) => sum + t.activeMs, 0);
  const lastSeen = Math.max(0, ...totals.map((t) => t.last));
  const nameOf = (r: { userId: string; name: string }) => names.get(r.userId) ?? r.name;
  const restart = () => setLimit(PAGE_SIZE);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {canChooseDates && (
          <>
            <Field label="From date">
              <Input type="date" className="h-9 text-xs" value={fromPick} max={today} onChange={(e) => { setFrom(e.target.value); restart(); }} />
            </Field>
            <Field label="To date">
              <Input type="date" className="h-9 text-xs" value={toPick} max={today} onChange={(e) => { setTo(e.target.value); restart(); }} />
            </Field>
          </>
        )}
        {canChoosePeople && (
          <>
            <Field label="Salesman">
              <Select value={salesman ? salesmanId : ALL} onValueChange={(v) => { setSalesmanId(v); setUserId(ALL); restart(); }}>
                <SelectTrigger aria-label="Salesman" className="h-9 w-full text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All salesmen</SelectItem>
                  {salesmanList.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="User">
              <Select value={userId} onValueChange={(v) => { setUserId(v); setSalesmanId(ALL); restart(); }}>
                <SelectTrigger aria-label="User" className="h-9 w-full text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All users</SelectItem>
                  {userChoices.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-primary">
          {formatAppDate(`${from}T12:00:00+05:00`, { day: "2-digit", month: "short", year: "numeric" })} –{" "}
          {formatAppDate(`${to}T12:00:00+05:00`, { day: "2-digit", month: "short", year: "numeric" })}
          {salesman ? ` · ${salesman.name}` : ""}
          {!seesAll ? " · your own and your salesmen's records" : ""}
        </p>
        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={load}>
          <RefreshCw className="mr-1 h-3.5 w-3.5" /> Refresh
        </Button>
      </div>

      {from > to ? (
        <p role="alert" className="text-xs text-destructive">"From date" is after "To date".</p>
      ) : !data ? (
        <p className="text-xs text-muted-foreground">Reading records…</p>
      ) : (
        <>
          {!data.complete && (
            <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
              No connection: only this device's records are shown.
            </p>
          )}
          {salesman && handlers.length === 0 && records.length === 0 ? (
            <p className="rounded-lg border px-3 py-2 text-xs">
              No app user is linked to {salesman.name}, so there are no logins to count. Link one in User Management
              (the "Salesmen" button beside the user).
            </p>
          ) : (
            <>
              {salesman && handlers.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Now linked to {salesman.name}: {handlers.map((u) => u.name).join(", ")}.
                </p>
              )}
              <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
                <Stat label="Logins" value={records.length} />
                <Stat label="Total duration" value={records.length ? formatDuration(totalMs) : "0 min"} />
                <Stat label="Users" value={totals.length} />
                <Stat label="Last activity" value={lastSeen ? moment(lastSeen) : "—"} />
              </dl>

              {records.length === 0 ? (
                <p className="rounded-xl border p-4 text-center text-xs text-muted-foreground">No logins recorded for this choice.</p>
              ) : (
                <>
                  <div className="overflow-hidden rounded-xl border">
                    <h4 className="border-b bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary">Summary by user</h4>
                    <div className={`${TOTAL_ROW} ${HEAD}`}>
                      <span>User</span><span>Logins</span><span>With PIN</span><span>Total duration</span><span>First login</span><span>Last activity</span>
                    </div>
                    <ul className="divide-y">
                      {totals.map((t) => (
                        <li key={t.userId} className={TOTAL_ROW}>
                          <span className="col-span-2 truncate font-semibold lg:col-span-1">{nameOf(t)}</span>
                          <span className="tabular-nums"><Tag>Logins</Tag>{t.logins}</span>
                          <span className="tabular-nums"><Tag>With PIN</Tag>{t.withPin}</span>
                          <span className="col-span-2 tabular-nums font-medium lg:col-span-1"><Tag>Total</Tag>{formatDuration(t.activeMs)}</span>
                          <span className="tabular-nums"><Tag>First</Tag>{moment(t.first)}</span>
                          <span className="tabular-nums"><Tag>Last</Tag>{moment(t.last)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="overflow-hidden rounded-xl border">
                    <h4 className="border-b bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary">Each login (newest first)</h4>
                    <div className={`${LOGIN_ROW} ${HEAD}`}>
                      <span>User</span><span>Login</span><span>Last seen / out</span><span>Duration</span><span>Status</span><span>Device</span>
                    </div>
                    <ul className="divide-y">
                      {records.slice(0, limit).map((r) => {
                        const state = loginState(r);
                        const end = r.out ?? r.seen;
                        return (
                          <li key={r.id} className={LOGIN_ROW}>
                            <span className="col-span-2 truncate font-semibold lg:col-span-1">{nameOf(r)}</span>
                            <span className="tabular-nums">
                              <Tag>In</Tag>{moment(r.start)}
                              <span className="block text-[0.625rem] text-muted-foreground">{r.pin ? "PIN entered" : "Already signed in"}</span>
                            </span>
                            <span className="tabular-nums"><Tag>Until</Tag>{appDateKey(new Date(end)) === appDateKey(new Date(r.start)) ? time(end) : moment(end)}</span>
                            <span className="tabular-nums font-medium"><Tag>Duration</Tag>{formatDuration(r.activeMs)}</span>
                            <span>
                              <span className={`inline-block rounded-full px-2 py-0.5 text-[0.625rem] font-semibold ${STATE_STYLE[state]}`}>{state}</span>
                            </span>
                            <span className="col-span-2 text-muted-foreground lg:col-span-1">{r.device}</span>
                          </li>
                        );
                      })}
                    </ul>
                    {records.length > limit && (
                      <button type="button" onClick={() => setLimit((n) => n + PAGE_SIZE)} className="w-full border-t py-2 text-xs underline">
                        Show more ({records.length - limit} left)
                      </button>
                    )}
                  </div>
                </>
              )}
            </>
          )}
          <p className="text-[0.625rem] text-muted-foreground">
            Duration is the time the app was open on screen. Coming back after more than 15 minutes counts as a new login.
            Records start from this version of the app. Times are PKT.
          </p>
        </>
      )}
    </div>
  );
}

export function LoginRecords({
  currentUser,
  canChooseDates,
  canChoosePeople,
}: {
  currentUser: AppUser | null;
  canChooseDates: boolean;
  canChoosePeople: boolean;
}) {
  const [unlocked, setUnlocked] = useState(false);

  // Lock again when someone else signs in, or the app is put away. Leaving the tab removes this screen.
  useEffect(() => setUnlocked(false), [currentUser?.id]);
  useEffect(() => {
    if (!unlocked) return;
    const lock = () => {
      if (document.visibilityState === "hidden") setUnlocked(false);
    };
    document.addEventListener("visibilitychange", lock);
    return () => document.removeEventListener("visibilitychange", lock);
  }, [unlocked]);

  return (
    <div className="space-y-3 pt-2">
      <div className="flex min-h-9 items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Login Records</h2>
        {unlocked && (
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setUnlocked(false)}>
            <Lock className="mr-1 h-3.5 w-3.5" /> Lock
          </Button>
        )}
      </div>
      <section className="space-y-3 rounded-2xl border bg-card p-4">
        {unlocked ? (
          <Records
            currentUser={currentUser}
            salesmen={store.getSalesmen()}
            canChooseDates={canChooseDates}
            canChoosePeople={canChoosePeople}
          />
        ) : (
          <PinForm currentUser={currentUser} onUnlock={() => setUnlocked(true)} />
        )}
      </section>
    </div>
  );
}
