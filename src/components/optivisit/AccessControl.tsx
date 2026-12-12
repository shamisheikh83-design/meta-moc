import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { ShieldCheck, Trash2, UserPlus, LogOut, KeyRound, Pencil, ArrowRightLeft, Download, ArrowLeft, AlertTriangle, Mail, Lock, Layers, Plus, Copy, ChevronUp, ChevronDown, History, Info } from "lucide-react";
import { toast } from "sonner";
import {
  ROLES,
  MAX_SUPER_ADMINS,
  PERMISSION_CATALOG,
  ROLE_DEFAULTS,
  allPermissionIds,
  accessStore,
  effectivePermissions,
  isOwnerOnly,
  isReportsPermission,
  canHaveReports,
  ownerUserId,
  setOwnerGrants,
  setRecordsAccess,
  recordsPermissions,
  isRecordsPermission,
  superAdmins,
  createUser,
  changeRole,
  setPermissions,
  deleteUser,
  updateUser,
  verifyPin,
  signIn,
  requestPinReset,
  resolvePinReset,
  isScopedRole,
  setSalesmanIds,
  setAccessViewOnly,
  setSeeOnlineUsers,
  logOutUsers,
  PROFILE_BASE_ROLES,
  profileStore,
  saveProfile,
  deleteProfile,
  applyProfile,
  usersOnProfile,
  sortAccessUsers,
  moveAccessUserInOrder,
  getAccessUserManualOrder,
  setAccessUserManualOrder,
  type AccessProfile,
  type AccessUserSortMode,
  type AppUser,
  type ProfileBaseRole,
  type Role,
} from "@/lib/optivisit-access";
import { formatAppDateTime } from "@/lib/app-time";
import { LIVE_SYNC_EVENT, liveSyncOffUsers, setLiveSyncOffUsers, SYNC_DOTS, type SyncState } from "@/lib/live-sync";
import { SYNC_EVENT } from "@/lib/optivisit-sync";
import { OUTCOMES, setSessionUser, store, type Salesman, type Visibility } from "@/lib/optivisit-store";
import { statusLabel, VISIT_KINDS } from "@/lib/report-counts";
import { applyVisibility, DASHBOARD_CARDS, visibilityFor } from "@/lib/visibility";
import {
  countUserData,
  deleteUserData,
  exportUserDataCsv,
  exportUserDataJson,
  transferUserData,
  type DateRange,
} from "@/lib/optivisit-userdata";

/** A user below Super User whose view-only access details are switched off. */
export const hasNoAccessView = (user: AppUser | null) => !!user && user.role !== "Super Admin" && user.accessViewOnly === false;

export function AccessControl({
  currentUser,
  onChanged,
}: {
  currentUser: AppUser | null;
  onChanged: () => void;
}) {
  const users = accessStore.getUsers();

  if (users.length === 0) return <FirstSuperUser onChanged={onChanged} />;
  if (!currentUser) return <SignInPanel onChanged={onChanged} users={users} />;

  if (currentUser.role === "Super Admin")
    return <SuperUserSection key={currentUser.id} users={users} currentUser={currentUser} onChanged={onChanged} />;

  // With view-only access switched off there is nothing to show (see hasNoAccessView).
  return hasNoAccessView(currentUser) ? null : <OwnAccessView key={currentUser.id} currentUser={currentUser} />;
}

/** User Management for Super Users: signed out each time Settings is opened, until their PIN is entered. */
function SuperUserSection({ users, currentUser, onChanged }: { users: AppUser[]; currentUser: AppUser; onChanged: () => void }) {
  const [unlocked, setUnlocked] = useState(false);
  const pending = users.filter((u) => u.pinResetRequestedAt).length;

  if (!unlocked) {
    return (
      <SectionLock
        user={currentUser}
        hint="Enter your PIN to manage users and access levels."
        buttonLabel="Open"
        notice={pending ? `${pending} PIN reset request${pending === 1 ? "" : "s"} waiting` : undefined}
        onUnlock={() => setUnlocked(true)}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" /> User Management
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            Signed in as <span className="font-medium">{currentUser.name}</span> · {currentUser.role}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => setUnlocked(false)}>
          <Lock className="w-3.5 h-3.5 mr-1" /> Sign out
        </Button>
      </div>
      <SuperUserPanel users={users} currentUser={currentUser} onChanged={onChanged} />
    </div>
  );
}

/** The "Signed out" face of User Management. The PIN check is local to this section. */
function SectionLock({
  user,
  hint,
  buttonLabel,
  notice,
  onUnlock,
}: {
  user: AppUser;
  hint: string;
  buttonLabel: string;
  notice?: string;
  onUnlock: () => void;
}) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  const tryUnlock = async () => {
    if (pin.length !== 4 || checking) return;
    setChecking(true);
    const ok = await verifyPin(user, pin);
    setChecking(false);
    setPin("");
    if (!ok) return setError("That PIN is not correct.");
    setError("");
    onUnlock();
  };

  return (
    <div className="rounded-xl border p-4 space-y-3">
      <h3 className="text-sm font-semibold flex items-center gap-1.5">
        <ShieldCheck className="w-4 h-4" /> User Management
      </h3>
      <div className="flex flex-col items-center text-center gap-2 py-2">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
          <Lock className="w-4 h-4 text-muted-foreground" />
        </span>
        <div>
          <p className="text-sm font-medium">Signed out</p>
          <p className="text-[0.6875rem] text-muted-foreground mt-0.5">{hint}</p>
          {notice && <p className="text-[0.6875rem] font-medium text-amber-700 dark:text-amber-300 mt-1">{notice}</p>}
        </div>
        <div className="flex items-center gap-2 mt-1">
          <Input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            aria-label="PIN for User Management"
            className="w-24 text-center tracking-widest"
            placeholder="••••"
            value={pin}
            onChange={(e) => { setPin(e.target.value.replace(/\D/g, "")); setError(""); }}
            onKeyDown={(e) => e.key === "Enter" && tryUnlock()}
          />
          <Button size="sm" onClick={tryUnlock} disabled={pin.length !== 4 || checking}>
            <KeyRound className="w-3.5 h-3.5 mr-1" /> {buttonLabel}
          </Button>
        </div>
        {error && <p role="alert" className="text-[0.6875rem] text-destructive">{error}</p>}
      </div>
    </div>
  );
}

/**
 * Admin-and-below view of their own access. Signed out (hidden) by default each time this
 * section is opened — re-entering their PIN reveals a read-only, dropdown-driven permission
 * browser. This PIN check is local to this panel only; it never touches the app-wide session.
 */
function OwnAccessView({ currentUser }: { currentUser: AppUser }) {
  const [unlocked, setUnlocked] = useState(false);

  if (!unlocked) {
    return (
      <SectionLock
        user={currentUser}
        hint="Re-enter your PIN to view your own access level details."
        buttonLabel="View access"
        onUnlock={() => setUnlocked(true)}
      />
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4" /> User Management
        </h3>
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setUnlocked(false)}>
          <Lock className="w-3.5 h-3.5 mr-1" /> Sign out
        </Button>
      </div>
      <div className="rounded-xl border p-3 flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-medium">{currentUser.role}</p>
          <p className="text-[0.6875rem] text-muted-foreground">{effectivePermissions(currentUser).length} permissions</p>
        </div>
        <Badge variant="secondary" className="text-[0.625rem]">View only</Badge>
      </div>
      <PermissionChecklistByGroup value={effectivePermissions(currentUser)} />
      <p className="text-[0.625rem] text-muted-foreground">Only a Super User can change access levels.</p>
    </div>
  );
}

/* --------------- first-run bootstrap --------------- */
function FirstSuperUser({ onChanged }: { onChanged: () => void }) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");

  const create = async () => {
    const res = await createUser({ name, username, role: "Super Admin", pin, permissions: allPermissionIds() });
    if (!res.ok) return toast.error(res.error);
    accessStore.setCurrentUserId(res.user.id);
    setSessionUser(res.user.id);
    toast.success("Super User created — all features linked");
    onChanged();
  };

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold flex items-center gap-1.5">
        <ShieldCheck className="w-4 h-4" /> User Management
      </h3>
      <p className="text-xs text-muted-foreground">
        Create the first Super User. Super Users are automatically linked to every tab, module, feature, status,
        report and setting.
      </p>
      <div className="grid gap-2">
        <Row label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" /></Row>
        <Row label="User ID"><Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. superuser" /></Row>
        <Row label="4-digit PIN">
          <Input type="password" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="••••" />
        </Row>
      </div>
      <Button size="sm" onClick={create}>Create Super User</Button>
    </div>
  );
}

/* --------------- sign in --------------- */
function SignInPanel({ users, onChanged }: { users: AppUser[]; onChanged: () => void }) {
  const [mode, setMode] = useState<"signin" | "forgot" | "requested">("signin");
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [identifier, setIdentifier] = useState("");

  const submit = async () => {
    const user = await signIn(username, pin);
    if (!user) return toast.error("Invalid user ID/email or PIN");
    setSessionUser(user.id, user.logoutAt);
    toast.success(`Welcome ${user.name}`);
    onChanged();
  };

  const submitReset = () => {
    const res = requestPinReset(identifier);
    if (!res.ok) return toast.error(res.error);
    setMode("requested");
  };

  if (mode === "forgot" || mode === "requested") {
    return (
      <div className="space-y-3">
        <h3 className="text-sm font-semibold flex items-center gap-1.5">
          <Mail className="w-4 h-4" /> Forgot your PIN?
        </h3>
        {mode === "forgot" ? (
          <>
            <p className="text-xs text-muted-foreground">
              Enter your User ID or the email your Super User has on file. This sends a reset request — a Super
              User will verify it's you and set a new PIN.
            </p>
            <Row label="User ID or email">
              <Input value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="e.g. jdoe or jdoe@company.com" />
            </Row>
            <div className="flex gap-2">
              <Button size="sm" onClick={submitReset}>Send request</Button>
              <Button size="sm" variant="outline" onClick={() => setMode("signin")}><ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back</Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              Request sent. A Super User will confirm it's you and set a new PIN — ask them directly once you expect it's done.
            </p>
            <Button size="sm" variant="outline" onClick={() => setMode("signin")}><ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back to sign in</Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold flex items-center gap-1.5">
        <ShieldCheck className="w-4 h-4" /> User Management
      </h3>
      <p className="text-xs text-muted-foreground">Sign in to continue · {users.length} user{users.length === 1 ? "" : "s"} registered on this device.</p>
      <Row label="User ID or email"><Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="User ID or email" /></Row>
      <Row label="PIN">
        <Input type="password" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="••••" />
      </Row>
      <div className="flex items-center justify-between">
        <Button size="sm" onClick={submit}>Sign in</Button>
        <Button size="sm" variant="link" className="h-auto p-0 text-xs" onClick={() => setMode("forgot")}>Forgot your PIN?</Button>
      </div>
    </div>
  );
}

/* --------------- documents and build & version --------------- */
const OWNER_ITEMS = PERMISSION_CATALOG.flatMap((g) => g.items).filter((i) => isOwnerOnly(i.id));
const REPORT_ITEMS = OWNER_ITEMS.filter((i) => isReportsPermission(i.id));
const DOC_ITEMS = OWNER_ITEMS.filter((i) => !isReportsPermission(i.id));
/** Login Records has its own button, so its switches are not in the access checklists. */
const RECORD_ITEMS = PERMISSION_CATALOG.flatMap((g) => g.items).filter((i) => isRecordsPermission(i.id));

/** The first Super User's switches: who else may open Documents and Build & Version. */
function OwnerAccessDialog({ user, onChanged, reports = false }: { user: AppUser; onChanged: () => void; reports?: boolean }) {
  const items = reports ? REPORT_ITEMS : DOC_ITEMS;
  const name = reports ? "Reports & Analytics" : "Documents & Version";
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState<string[]>([]);

  const openChange = (next: boolean) => {
    if (next) setOn((user.ownerGrants ?? []).filter((p) => items.some((i) => i.id === p)));
    setOpen(next);
  };

  const save = () => {
    setOwnerGrants(user.id, on, (p) => items.some((i) => i.id === p));
    toast.success(`${name} updated for ${user.name}`);
    setOpen(false);
    onChanged();
  };

  const count = (user.ownerGrants ?? []).filter((p) => items.some((i) => i.id === p)).length;

  return (
    <Dialog open={open} onOpenChange={openChange}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="h-8 text-xs">
          <Lock className="mr-1 h-3.5 w-3.5" /> {reports ? "Reports" : "Documents & Version"}{count ? ` (${count})` : ""}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-md overflow-y-auto rounded-xl p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>{name} · {user.name}</DialogTitle>
        </DialogHeader>
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>Only you can change these. Off means hidden for this user.</span>
          <button type="button" className="shrink-0 underline" onClick={() => setOn(on.length === items.length ? [] : items.map((i) => i.id))}>
            toggle all
          </button>
        </div>
        <div className="divide-y rounded-xl border">
          {items.map((item) => (
            <label key={item.id} className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm">
              <span>
                {item.label}
                <span className="block text-[0.6875rem] text-muted-foreground">{item.where}</span>
              </span>
              <Switch checked={on.includes(item.id)} onCheckedChange={(v) => setOn((list) => (v ? [...list, item.id] : list.filter((id) => id !== item.id)))} />
            </label>
          ))}
        </div>
        <DialogFooter><Button className="w-full" onClick={save}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** All Login Records switches for one user. Only the first Super User decides who sees their own logins. */
function RecordsAccessDialog({ user, byOwner, onChanged }: { user: AppUser; byOwner: boolean; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState<string[]>([]);
  const [owner, setOwner] = useState(false);
  const tab = on.includes("records.view");

  const openChange = (next: boolean) => {
    if (next) {
      setOn(recordsPermissions(user));
      setOwner(!!user.seeOwnerRecords);
    }
    setOpen(next);
  };

  const save = () => {
    setRecordsAccess(user.id, on, byOwner ? tab && owner : undefined);
    toast.success(`Login Records access updated for ${user.name}`);
    setOpen(false);
    onChanged();
  };

  const count = recordsPermissions(user).length;

  return (
    <Dialog open={open} onOpenChange={openChange}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="h-8 text-xs">
          <History className="mr-1 h-3.5 w-3.5" /> Login Records{count ? ` (${count})` : ""}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-md overflow-y-auto rounded-xl p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>Login Records · {user.name}</DialogTitle>
        </DialogHeader>
        <div className="divide-y rounded-xl border">
          {RECORD_ITEMS.map((item) => {
            const main = item.id === "records.view";
            return (
              <label key={item.id} className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm">
                <span>
                  {main ? "Login Records tab" : item.label}
                  <span className="block text-[0.6875rem] text-muted-foreground">
                    {main ? "Off hides the tab for this user. It opens with their own PIN." : "In the Login Records tab"}
                  </span>
                </span>
                <Switch
                  checked={on.includes(item.id)}
                  disabled={!main && !tab}
                  onCheckedChange={(v) => setOn((list) => (v ? [...list, item.id] : main ? [] : list.filter((id) => id !== item.id)))}
                />
              </label>
            );
          })}
          {byOwner && (
            <label className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm">
              <span>
                Show my login records
                <span className="block text-[0.6875rem] text-muted-foreground">Lets this user see the owner account's own logins.</span>
              </span>
              <Switch checked={tab && owner} disabled={!tab} onCheckedChange={setOwner} />
            </label>
          )}
        </div>
        <DialogFooter><Button className="w-full" onClick={save}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* --------------- live sync --------------- */
/** On, off or mixed, each with its own colour so the legend table reads at a glance. */
const BADGE: Record<SyncState, string> = {
  On: "bg-green-600 text-white",
  Off: "bg-red-600 text-white",
  "All off": "bg-red-600 text-white",
  "Some off": "border border-amber-600 bg-amber-100 text-amber-900",
  Any: "border bg-background text-muted-foreground",
};
const SyncBadge = ({ state }: { state: SyncState }) => (
  <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[0.625rem] font-semibold ${BADGE[state]}`}>{state}</span>
);

/** Switch Live Sync off for chosen users, so their devices work offline, or back on for everyone. */
function LiveSyncControl({ users, currentUser }: { users: AppUser[]; currentUser: AppUser }) {
  const [, redraw] = useState(0);
  const [picking, setPicking] = useState(false);
  const [legend, setLegend] = useState(false);
  const [targets, setTargets] = useState<string[]>([]);
  useEffect(() => {
    const changed = () => redraw((n) => n + 1);
    window.addEventListener(LIVE_SYNC_EVENT, changed);
    window.addEventListener(SYNC_EVENT, changed);
    return () => {
      window.removeEventListener(LIVE_SYNC_EVENT, changed);
      window.removeEventListener(SYNC_EVENT, changed);
    };
  }, []);

  const off = liveSyncOffUsers().filter((id) => users.some((u) => u.id === id));
  const listed = [currentUser, ...users.filter((u) => u.id !== currentUser.id)];

  const pick = () => {
    setTargets(off);
    setPicking(true);
  };
  const apply = (ids: string[]) => {
    setLiveSyncOffUsers(ids);
    toast.success(ids.length ? `Live Sync is off for ${ids.length} user${ids.length === 1 ? "" : "s"}` : "Live Sync is on for all users");
    setPicking(false);
  };

  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border p-3">
      <div className="min-w-0">
        <div className="flex items-center gap-1">
          <p className="text-xs font-medium">Live Sync</p>
          <Button type="button" size="icon" variant="ghost" className="h-6 w-6 rounded-full" aria-label="What the dot colours mean" title="What the dot colours mean" onClick={() => setLegend(true)}>
            <Info className="h-4 w-4" />
          </Button>
        </div>
        <p className="text-[0.625rem] text-muted-foreground">
          {off.length ? `Off for ${off.length} of ${users.length} users. They work offline until it is on again.` : "On for all users."}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {off.length > 0 && (
          <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={pick}>
            Change users
          </Button>
        )}
        <Switch checked={off.length === 0} onCheckedChange={(on) => (on ? apply([]) : pick())} aria-label="Live Sync" />
      </div>

      <Dialog open={picking} onOpenChange={setPicking}>
        <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-md overflow-y-auto rounded-xl p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>Turn Live Sync off for</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            Ticked users work offline: they can still add visits, which upload when Live Sync is on again. Unticked users stay on.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setTargets(users.map((u) => u.id))}>Select All</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setTargets([])}>Clear Selection</Button>
          </div>
          <ul className="divide-y rounded-xl border">
            {listed.map((u) => (
              <li key={u.id}>
                <label className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm">
                  <Checkbox checked={targets.includes(u.id)} onCheckedChange={(on) => setTargets((t) => (on === true ? [...t, u.id] : t.filter((id) => id !== u.id)))} />
                  <span className="min-w-0 flex-1 truncate">{u.name}{u.id === currentUser.id ? " (you)" : ""}</span>
                  <span className="text-xs text-muted-foreground">{u.role}</span>
                </label>
              </li>
            ))}
          </ul>
          {targets.includes(currentUser.id) && (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              You are selected: your own changes, including user management, stay on this device until Live Sync is on again.
            </p>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setPicking(false)}>Cancel</Button>
            <Button type="button" onClick={() => apply(targets)}>
              {targets.length ? `Turn off for ${targets.length}` : "Keep on for all"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={legend} onOpenChange={setLegend}>
        <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-xl p-3 sm:p-6">
          <DialogHeader>
            <DialogTitle>Dot colours beside your name</DialogTitle>
          </DialogHeader>
          <div className="overflow-hidden rounded-xl border">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b bg-muted text-[0.6875rem]">
                  <th className="px-2 py-2 font-semibold">Dot</th>
                  <th className="px-1 py-2 text-center font-semibold">You</th>
                  <th className="px-1 py-2 text-center font-semibold">Other users</th>
                  <th className="px-2 py-2 font-semibold">Reason</th>
                </tr>
              </thead>
              <tbody>
                {Object.values(SYNC_DOTS).map((d) => (
                  <tr key={d.name} className={`border-b last:border-0 ${d.tint}`}>
                    <th scope="row" className="px-2 py-2 align-middle font-medium">
                      <span className="flex flex-col items-center gap-1 text-center">
                        <span aria-hidden style={d.style} className={`h-5 w-5 rounded-full ring-1 ring-border ${d.className}`} />
                        <span className="text-[0.625rem] leading-tight">{d.name}</span>
                      </span>
                    </th>
                    <td className="px-1 py-2 text-center"><SyncBadge state={d.you} /></td>
                    <td className="px-1 py-2 text-center"><SyncBadge state={d.others} /></td>
                    <td className="px-2 py-2 leading-snug">{d.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DialogFooter><Button className="w-full" onClick={() => setLegend(false)}>OK</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* --------------- statuses visibility --------------- */
/** Which Visit Status parts, outcomes and cards Home shows: for all users, for me, or for chosen users. */
function StatusVisibilityDialog({ users, currentUser }: { users: AppUser[]; currentUser: AppUser }) {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [targets, setTargets] = useState<string[]>([]);
  const [hidden, setHidden] = useState<Required<Visibility>>({ visit: [], outcome: [], cards: [] });

  const openChange = (next: boolean) => {
    if (next) setHidden(visibilityFor(currentUser.id));
    setPicking(false);
    setOpen(next);
  };

  const apply = (to: "all" | string[], message: string) => {
    applyVisibility(hidden, to);
    toast.success(message);
    openChange(false);
  };

  const startPicking = () => {
    setTargets([currentUser.id]);
    setPicking(true);
  };

  const others = users.filter((u) => u.id !== currentUser.id);
  const allPicked = others.every((u) => targets.includes(u.id));

  const group = (key: keyof Visibility, title: string, items: { id: string; label: string }[]) => (
    <fieldset className={`min-w-0 rounded-xl border p-2 sm:p-3 ${key === "cards" ? "col-span-2 sm:col-span-1" : ""}`}>
      <legend className="px-1 text-xs font-semibold">{title}</legend>
      {items.map((item) => (
        <label key={item.id} className="flex cursor-pointer items-center gap-2 py-1 text-sm">
          <Checkbox
            checked={!hidden[key].includes(item.id)}
            onCheckedChange={(on) =>
              setHidden((h) => ({ ...h, [key]: on === true ? h[key].filter((v) => v !== item.id) : [...h[key], item.id] }))
            }
          />
          {item.label}
        </label>
      ))}
    </fieldset>
  );
  const parts = (values: readonly string[]) => values.map((v) => ({ id: v, label: statusLabel(v) }));

  return (
    <Dialog open={open} onOpenChange={openChange}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="h-8 text-xs">Statuses Visibility</Button>
      </DialogTrigger>
      <DialogContent className={`max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] overflow-y-auto rounded-xl p-4 sm:p-6 ${picking ? "max-w-md" : "max-w-3xl"}`}>
        <DialogHeader>
          <DialogTitle>{picking ? "Apply to Selection" : "Statuses Visibility"}</DialogTitle>
        </DialogHeader>
        {!picking ? (
          <>
            <p className="text-xs text-muted-foreground">
              Ticked items are shown on Home. Hiding one removes no visits and changes no totals.
            </p>
            <div className="grid grid-cols-2 items-start gap-2 sm:grid-cols-3 sm:gap-3">
              {group("visit", "Visit Status", parts(VISIT_KINDS))}
              {group("outcome", "Outcome", parts(OUTCOMES))}
              {group("cards", "Home Cards", DASHBOARD_CARDS)}
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <Button variant="outline" onClick={() => apply([currentUser.id], "Applied for you")}>Apply For Me</Button>
              <Button variant="outline" onClick={startPicking}>Apply to Selection</Button>
              <Button onClick={() => apply("all", "Applied for all users")}>Apply for all users</Button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>{targets.length} of {users.length} users selected</span>
              {others.length > 0 && (
                <button type="button" className="underline" onClick={() => setTargets(allPicked ? [currentUser.id] : users.map((u) => u.id))}>
                  {allPicked ? "Only me" : "Select all"}
                </button>
              )}
            </div>
            <ul className="divide-y rounded-xl border">
              {[currentUser, ...others].map((u) => {
                const me = u.id === currentUser.id;
                return (
                  <li key={u.id}>
                    <label className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm">
                      <Checkbox
                        checked={me || targets.includes(u.id)}
                        disabled={me}
                        onCheckedChange={(on) => setTargets((t) => (on === true ? [...t, u.id] : t.filter((id) => id !== u.id)))}
                      />
                      <span className="min-w-0 flex-1">{u.name}{me ? " (you)" : ""}</span>
                      <span className="text-xs text-muted-foreground">{u.role}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setPicking(false)}><ArrowLeft className="mr-1 h-3.5 w-3.5" /> Back</Button>
              <Button onClick={() => apply(targets, `Applied to ${targets.length} user${targets.length === 1 ? "" : "s"}`)}>Apply</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* --------------- super user management --------------- */
function SuperUserPanel({
  users,
  currentUser,
  onChanged,
}: {
  users: AppUser[];
  currentUser: AppUser;
  onChanged: () => void;
}) {
  const supers = superAdmins(users);
  const [sortMode, setSortMode] = useState<AccessUserSortMode>("role");
  const [manualOrder, setManualOrder] = useState<string[]>([]);
  useEffect(() => setManualOrder(getAccessUserManualOrder()), []);
  const sorted = useMemo(() => sortAccessUsers(users, sortMode, manualOrder), [users, sortMode, manualOrder]);
  const pending = users.filter((u) => u.pinResetRequestedAt);
  const profiles = profileStore.getProfiles();

  const moveUser = (userId: string, direction: -1 | 1) => {
    const next = moveAccessUserInOrder(sorted.map((user) => user.id), userId, direction);
    setManualOrder(next);
    setAccessUserManualOrder(next);
  };

  /** One dropdown covers built-in levels and custom profiles. */
  const changeLevel = (u: AppUser, value: string) => {
    if (value.startsWith("profile:")) {
      const profile = profiles.find((p) => p.id === value.slice(8));
      const res = applyProfile(u.id, value.slice(8));
      if (!res.ok) return toast.error(res.error);
      toast.success(`${u.name} now follows ${profile?.name ?? "the profile"}`);
    } else {
      const role = value.slice(5) as Role;
      const res = changeRole(u.id, role);
      if (!res.ok) return toast.error(res.error);
      toast.success(`${u.name} is now ${role}`);
    }
    onChanged();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {supers.length}/{MAX_SUPER_ADMINS} Super Users · {users.length} total · {profiles.length} custom profile{profiles.length === 1 ? "" : "s"}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={sortMode} onValueChange={(value) => setSortMode(value as AccessUserSortMode)}>
            <SelectTrigger className="h-8 w-[145px] text-xs" aria-label="Sort users">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="role">Sort by role</SelectItem>
              <SelectItem value="name">A–Z</SelectItem>
              <SelectItem value="manual">Manual order</SelectItem>
            </SelectContent>
          </Select>
          <StatusVisibilityDialog users={users} currentUser={currentUser} />
          <ProfilesDialog onChanged={onChanged} />
          <AddUserDialog onChanged={onChanged} supersCount={supers.length} />
        </div>
      </div>

      {pending.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950 p-3 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <p className="text-xs text-amber-800 dark:text-amber-300">
            {pending.length} PIN reset request{pending.length === 1 ? "" : "s"} waiting — look for the badge below.
          </p>
        </div>
      )}

      <LiveSyncControl users={users} currentUser={currentUser} />

      <div className="flex items-center justify-between gap-2 rounded-xl border p-3">
        <div className="min-w-0">
          <p className="text-xs font-medium">Logout all users</p>
          <p className="text-[0.625rem] text-muted-foreground">
            Signs every other account out once, so they sign in again on the latest version. You stay signed in.
          </p>
        </div>
        <LogoutDialog users={users.filter((u) => u.id !== currentUser.id && u.id !== ownerUserId(users))} all onChanged={onChanged} />
      </div>

      <div className="space-y-2">
        {sorted.map((u, index) => (
          <div key={u.id} className={`rounded-xl border p-3 space-y-2 ${u.pinResetRequestedAt ? "border-amber-300 dark:border-amber-800" : ""}`}>
            {/* Phones: the buttons get their own line, so the name is never squeezed. */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <div className="text-sm font-medium truncate">{u.name}</div>
                  {u.pinResetRequestedAt && (
                    <Badge className="text-[0.625rem] bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-300">
                      <AlertTriangle className="w-3 h-3 mr-1" /> Reset requested
                    </Badge>
                  )}
                </div>
                <div className="text-[0.6875rem] text-muted-foreground">@{u.username}{u.email ? ` · ${u.email}` : ""}</div>
                {u.logoutAt && (
                  <div className="text-[0.625rem] text-muted-foreground">Logout sent {formatAppDateTime(u.logoutAt, { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" })}</div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1 sm:justify-end">
                {sortMode === "manual" && (
                  <>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      aria-label={`Move ${u.name} up`}
                      title="Move up"
                      disabled={index === 0}
                      onClick={() => moveUser(u.id, -1)}
                    >
                      <ChevronUp className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      aria-label={`Move ${u.name} down`}
                      title="Move down"
                      disabled={index === sorted.length - 1}
                      onClick={() => moveUser(u.id, 1)}
                    >
                      <ChevronDown className="h-4 w-4" />
                    </Button>
                  </>
                )}
                {u.pinResetRequestedAt && <PinResetRequestDialog user={u} onChanged={onChanged} />}
                {u.id !== ownerUserId(users) && u.id !== currentUser.id && <LogoutDialog users={[u]} onChanged={onChanged} />}
                <PermissionsDialog user={u} onChanged={onChanged} />
                {currentUser.id === ownerUserId(users) && u.id !== currentUser.id && <OwnerAccessDialog user={u} onChanged={onChanged} />}
                {currentUser.id === ownerUserId(users) && u.id !== currentUser.id && canHaveReports(u.role) && <OwnerAccessDialog user={u} onChanged={onChanged} reports />}
                {u.id !== ownerUserId(users) && u.id !== currentUser.id && (currentUser.id === ownerUserId(users) || u.role !== "Super Admin") && (
                  <RecordsAccessDialog user={u} byOwner={currentUser.id === ownerUserId(users)} onChanged={onChanged} />
                )}
                {isScopedRole(u.role) && <SalesmenDialog user={u} onChanged={onChanged} />}
                <EditUserDialog user={u} onChanged={onChanged} />
                <TransferDataDialog user={u} users={users} onChanged={onChanged} />
                <DeleteUserDialog user={u} users={users} currentUser={currentUser} onChanged={onChanged} />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Select
                value={u.profileId && profiles.some((p) => p.id === u.profileId) ? `profile:${u.profileId}` : `role:${u.role}`}
                onValueChange={(v) => changeLevel(u, v)}
              >
                <SelectTrigger className="h-8 text-xs w-[170px]" aria-label={`Access level for ${u.name}`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <LevelOptions profiles={profiles} />
                </SelectContent>
              </Select>
              <Badge variant="secondary" className="text-[0.625rem]">
                {effectivePermissions(u).length} permissions
              </Badge>
              {u.profileId && profiles.some((p) => p.id === u.profileId) && (
                <Badge variant="outline" className="text-[0.625rem]">Custom profile · {u.role} data scope</Badge>
              )}
            </div>
            {u.role !== "Super Admin" && (
              <div className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5">
                <div className="min-w-0">
                  <p className="text-[0.6875rem] font-medium leading-tight">Access view-only mode</p>
                  <p className="text-[0.625rem] text-muted-foreground">
                    Let this user view their own access details (PIN-gated).
                  </p>
                </div>
                <Switch
                  checked={u.accessViewOnly !== false}
                  onCheckedChange={(v) => {
                    setAccessViewOnly(u.id, v);
                    toast.success(v ? `${u.name} can now view their access details` : `${u.name}'s view-only access is off`);
                    onChanged();
                  }}
                  aria-label="Access view-only mode"
                />
              </div>
            )}
            {u.role === "Admin" && (
              <div className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5">
                <div className="min-w-0">
                  <p className="text-[0.6875rem] font-medium leading-tight">See who is signed in</p>
                  <p className="text-[0.625rem] text-muted-foreground">
                    Show this Admin the signed-in count and names on the top bar.
                  </p>
                </div>
                <Switch
                  checked={u.seeOnlineUsers !== false}
                  onCheckedChange={(v) => {
                    setSeeOnlineUsers(u.id, v);
                    toast.success(v ? `${u.name} can now see who is signed in` : `${u.name} can no longer see who is signed in`);
                    onChanged();
                  }}
                  aria-label={`Let ${u.name} see who is signed in`}
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Confirms, then signs one account (or all the others) out on every device, once. */
function LogoutDialog({ users, all = false, onChanged }: { users: AppUser[]; all?: boolean; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const who = all ? "all other users" : users[0]?.name;

  const send = () => {
    logOutUsers(users.map((u) => u.id));
    toast.success(`Logout sent to ${who}`, {
      description: navigator.onLine ? undefined : "It goes out when this device is online.",
    });
    setOpen(false);
    onChanged();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {all ? (
          <Button size="sm" variant="destructive" className="shrink-0" disabled={users.length === 0}>
            <LogOut className="w-3.5 h-3.5 mr-1" /> Logout all
          </Button>
        ) : (
          <Button size="sm" variant="outline" className="h-8 text-xs" aria-label={`Logout ${who}`}>
            <LogOut className="w-3.5 h-3.5 mr-1" /> Logout
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Logout {who}?</DialogTitle></DialogHeader>
        <p className="text-xs text-muted-foreground">
          {all ? `${users.length} account${users.length === 1 ? " is" : "s are"}` : "This account is"} signed out once on
          every device, as soon as the device is online with the latest version of the app. Signing in again works
          straight away. Saved work is kept; anything typed but not yet saved is lost.
        </p>
        <DialogFooter className="gap-2">
          <Button size="sm" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button size="sm" variant="destructive" onClick={send}>Logout</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PinResetRequestDialog({ user, onChanged }: { user: AppUser; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [newPin, setNewPin] = useState("");

  const identifier = (user.pinResetRequestIdentifier ?? "").trim().toLowerCase();
  const onFileEmail = (user.email ?? "").trim().toLowerCase();
  const matchesEmail = !!onFileEmail && identifier === onFileEmail;
  const matchesUsername = identifier === user.username.trim().toLowerCase();

  const setPin = async () => {
    const res = await resolvePinReset(user.id, newPin);
    if (!res.ok) return toast.error(res.error);
    toast.success(`${user.name}'s PIN updated`);
    setOpen(false);
    setNewPin("");
    onChanged();
  };

  const dismiss = async () => {
    await resolvePinReset(user.id);
    toast.success("Request dismissed");
    setOpen(false);
    onChanged();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="h-8 text-xs border-amber-300 text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300">
          <AlertTriangle className="w-3.5 h-3.5 mr-1" /> Reset request
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>PIN reset request · {user.name}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="rounded-lg border p-3 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Requested</span>
              <span>{user.pinResetRequestedAt ? formatAppDateTime(user.pinResetRequestedAt) : "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Submitted as</span>
              <span className="font-medium">{user.pinResetRequestIdentifier || "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Email on file</span>
              <span className="font-medium">{user.email || "None on file"}</span>
            </div>
            <div className={`flex items-center gap-1.5 pt-1 ${matchesEmail || matchesUsername ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
              {matchesEmail ? (
                <>✓ Matches the email on file.</>
              ) : matchesUsername ? (
                <>✓ Matches their User ID — no email on file to cross-check, verify identity yourself.</>
              ) : (
                <>⚠ Doesn't match what's on file — verify this is really {user.name} before resetting.</>
              )}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Confirm this person's identity (in person or by another channel), then set their new PIN below.
          </p>
          <Row label="New 4-digit PIN">
            <Input type="password" inputMode="numeric" maxLength={4} value={newPin} autoFocus onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))} placeholder="••••" />
          </Row>
        </div>
        <DialogFooter className="gap-2">
          <Button size="sm" variant="outline" onClick={dismiss}>Dismiss request</Button>
          <Button size="sm" onClick={setPin} disabled={newPin.length !== 4}>Set PIN &amp; resolve</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddUserDialog({ onChanged, supersCount }: { onChanged: () => void; supersCount: number }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [role, setRole] = useState<Role>("Member");
  const [profileId, setProfileId] = useState<string | undefined>(undefined);
  const [perms, setPerms] = useState<string[]>(ROLE_DEFAULTS["Member"]);
  const [linkedSalesmen, setLinkedSalesmen] = useState<string[]>([]);
  const salesmenList = useMemo(
    () => store.getSalesmen().slice().sort((a, b) => a.name.localeCompare(b.name)),
    [open]
  );
  const profiles = useMemo(() => profileStore.getProfiles(), [open]);

  const pickRole = (r: Role) => {
    setRole(r);
    setProfileId(undefined);
    setPerms(ROLE_DEFAULTS[r]);
  };
  const pickLevel = (value: string) => {
    if (!value.startsWith("profile:")) return pickRole(value.slice(5) as Role);
    const profile = profiles.find((p) => p.id === value.slice(8));
    if (!profile) return;
    setRole(profile.baseRole);
    setProfileId(profile.id);
    setPerms(profile.permissions);
  };
  /** Hand-editing the checklist turns the user into a one-off setup, no longer tied to the profile. */
  const editPerms = (next: string[]) => {
    setPerms(next);
    setProfileId(undefined);
  };

  const save = async () => {
    if (isScopedRole(role) && linkedSalesmen.length === 0)
      return toast.error("Select at least one salesman for this user");
    const res = await createUser({ name, username, email, role, pin, permissions: perms, salesmanIds: linkedSalesmen, profileId });
    if (!res.ok) return toast.error(res.error);
    toast.success("User created");
    setName(""); setUsername(""); setEmail(""); setPin(""); setLinkedSalesmen([]); pickRole("Member");
    setOpen(false);
    onChanged();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><UserPlus className="w-4 h-4 mr-1" /> Add user</Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Create user</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Row label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Row>
          <Row label="User ID"><Input value={username} onChange={(e) => setUsername(e.target.value)} /></Row>
          <Row label="Email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" /></Row>
          <Row label="4-digit PIN">
            <Input type="password" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="••••" />
          </Row>
          <Row label="Access level">
            <Select value={profileId ? `profile:${profileId}` : `role:${role}`} onValueChange={pickLevel}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <LevelOptions profiles={profiles} superLimitReached={supersCount >= MAX_SUPER_ADMINS} />
              </SelectContent>
            </Select>
          </Row>
          {role === "Super Admin" ? (
            <p className="text-xs text-muted-foreground">Super Users are linked to every feature automatically, apart from Documents, Build &amp; Version and Reports &amp; Analytics.</p>
          ) : (
            <>
              {profileId && (
                <p className="text-[0.6875rem] text-muted-foreground">
                  Follows this custom profile. Changing any box below makes it a one-off setup for this user.
                </p>
              )}
              <PermissionChecklist value={perms} onChange={editPerms} />
              {isScopedRole(role) && (
              <div className="space-y-1">
                <Label className="text-xs">Salesmen data access</Label>
                <p className="text-[0.625rem] text-muted-foreground">
                  This user will only see data of the selected salesmen.
                </p>
                <SalesmenChecklist salesmen={salesmenList} value={linkedSalesmen} onChange={setLinkedSalesmen} />
              </div>
              )}
            </>
          )}
        </div>
        <DialogFooter>
          <Button size="sm" onClick={save}>Create user</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PermissionsDialog({ user, onChanged }: { user: AppUser; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [perms, setPerms] = useState<string[]>(effectivePermissions(user));
  const isSuper = user.role === "Super Admin";

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setPerms(effectivePermissions(user)); }}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="h-8 text-xs">Access</Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{user.name} · {user.role}</DialogTitle></DialogHeader>
        {isSuper ? (
          <p className="text-xs text-muted-foreground">
            Super Users have every tab, module, feature, status, report and setting. Documents, Build &amp; Version and Reports &amp; Analytics are switched on by the first Super User.
          </p>
        ) : (
          <PermissionChecklist value={perms} onChange={setPerms} />
        )}
        {!isSuper && (
          <DialogFooter>
            <Button
              size="sm"
              onClick={() => {
                setPermissions(user.id, perms);
                toast.success("Access updated");
                setOpen(false);
                onChanged();
              }}
            >
              Save access
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SalesmenDialog({ user, onChanged }: { user: AppUser; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [ids, setIds] = useState<string[]>(user.salesmanIds ?? []);
  const salesmen = useMemo(
    () => store.getSalesmen().slice().sort((a, b) => a.name.localeCompare(b.name)),
    [open]
  );

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setIds(user.salesmanIds ?? []); }}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="h-8 text-xs">Salesmen</Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{user.name} · linked salesmen</DialogTitle></DialogHeader>
        <p className="text-xs text-muted-foreground">
          Only the selected salesmen's retailers, visits, logs and reports will be visible to this user.
        </p>
        <SalesmenChecklist salesmen={salesmen} value={ids} onChange={setIds} />
        <DialogFooter>
          <Button
            size="sm"
            onClick={() => {
              setSalesmanIds(user.id, ids);
              toast.success("Linked salesmen updated");
              setOpen(false);
              onChanged();
            }}
          >
            Save salesmen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SalesmenChecklist({
  salesmen,
  value,
  onChange,
}: {
  salesmen: Salesman[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  if (salesmen.length === 0)
    return <p className="text-xs text-muted-foreground">No salesmen registered yet. Add them in Settings first.</p>;
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="rounded-lg border p-2 space-y-1">
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs font-semibold">Registered salesmen</span>
        <button
          type="button"
          className="text-[0.625rem] underline text-muted-foreground"
          onClick={() => onChange(value.length === salesmen.length ? [] : salesmen.map((s) => s.id))}
        >
          toggle all
        </button>
      </div>
      {salesmen.map((s) => (
        <label key={s.id} className="flex items-center gap-2 text-xs">
          <Checkbox checked={value.includes(s.id)} onCheckedChange={() => toggle(s.id)} />
          <span>{s.name}{s.city ? ` · ${s.city}` : ""}</span>
        </label>
      ))}
    </div>
  );
}

/** Dropdown options shared by "Add user" and each user row: built-in levels, then custom profiles. */
function LevelOptions({ profiles, superLimitReached = false }: { profiles: AccessProfile[]; superLimitReached?: boolean }) {
  return (
    <>
      <SelectGroup>
        <SelectLabel className="text-[0.625rem] uppercase tracking-wide text-muted-foreground">Built-in levels</SelectLabel>
        {ROLES.map((r) => (
          <SelectItem key={r} value={`role:${r}`} disabled={r === "Super Admin" && superLimitReached}>
            {r}{r === "Super Admin" && superLimitReached ? " (limit reached)" : ""}
          </SelectItem>
        ))}
      </SelectGroup>
      {profiles.length > 0 && (
        <SelectGroup>
          <SelectLabel className="text-[0.625rem] uppercase tracking-wide text-muted-foreground">Custom profiles</SelectLabel>
          {[...profiles].sort((a, b) => a.name.localeCompare(b.name)).map((p) => (
            <SelectItem key={p.id} value={`profile:${p.id}`}>{p.name}</SelectItem>
          ))}
        </SelectGroup>
      )}
    </>
  );
}

/* --------------- custom access level profiles --------------- */
type ProfileDraft = { id?: string; name: string; description: string; baseRole: ProfileBaseRole; permissions: string[] };

const BASE_ROLE_HINT: Record<ProfileBaseRole, string> = {
  Admin: "Sees every salesman's data",
  Agent: "Sees only linked salesmen's data",
  Member: "Sees only linked salesmen's data",
  Guest: "Sees only linked salesmen's data",
};

function ProfilesDialog({ onChanged }: { onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [version, setVersion] = useState(0);
  const profiles = useMemo(
    () => profileStore.getProfiles().slice().sort((a, b) => a.name.localeCompare(b.name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, version]
  );

  const startNew = (from?: AccessProfile) =>
    setDraft({
      name: from ? `${from.name} copy` : "",
      description: from?.description ?? "",
      baseRole: from?.baseRole ?? "Member",
      permissions: from ? from.permissions : ROLE_DEFAULTS["Member"],
    });

  const save = () => {
    if (!draft) return;
    const res = saveProfile(draft);
    if (!res.ok) return toast.error(res.error);
    toast.success(
      draft.id
        ? `Profile updated${res.usersUpdated ? ` · ${res.usersUpdated} user${res.usersUpdated === 1 ? "" : "s"} updated` : ""}`
        : "Profile created"
    );
    setDraft(null);
    setVersion((v) => v + 1);
    onChanged();
  };

  const remove = (p: AccessProfile) => {
    const using = usersOnProfile(p.id).length;
    const note = using
      ? ` ${using} user${using === 1 ? "" : "s"} on it will keep their current access as a one-off setup.`
      : "";
    if (!confirm(`Delete the profile "${p.name}"?${note}`)) return;
    deleteProfile(p.id);
    toast.success("Profile deleted");
    setVersion((v) => v + 1);
    onChanged();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setDraft(null); }}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline"><Layers className="w-4 h-4 mr-1" /> Custom profiles</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-6xl overflow-y-auto rounded-xl p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>{draft ? (draft.id ? "Edit profile" : "New profile") : "Custom access level profiles"}</DialogTitle>
        </DialogHeader>

        {!draft ? (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              A profile is a reusable access setup for one type of user, such as an area manager or a data-entry
              clerk. Make as many as you need, then pick one in a user's access level dropdown.
            </p>
            {profiles.length === 0 ? (
              <div className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                No custom profiles yet.
              </div>
            ) : (
              <ul className="divide-y rounded-lg border">
                {profiles.map((p) => {
                  const using = usersOnProfile(p.id).length;
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2">
                      <div className="min-w-0">
                        <div className="break-words text-sm font-medium">{p.name}</div>
                        <div className="break-words text-[0.6875rem] text-muted-foreground">
                          {p.baseRole} data scope · {p.permissions.filter((id) => allPermissionIds().includes(id)).length} permissions · {using} user{using === 1 ? "" : "s"}
                          {p.description ? ` · ${p.description}` : ""}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Duplicate ${p.name}`} title="Duplicate" onClick={() => startNew(p)}>
                          <Copy className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          aria-label={`Edit ${p.name}`}
                          title="Edit"
                          onClick={() => setDraft({ id: p.id, name: p.name, description: p.description ?? "", baseRole: p.baseRole, permissions: p.permissions })}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" aria-label={`Delete ${p.name}`} title="Delete" onClick={() => remove(p)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <Button size="sm" onClick={() => startNew()}><Plus className="w-4 h-4 mr-1" /> New profile</Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid items-start gap-3 md:grid-cols-3">
            <Row label="Profile name">
              <Input value={draft.name} autoFocus onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. Area manager" />
            </Row>
            <Row label="Description (optional)">
              <Textarea rows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="Who this profile is for" />
            </Row>
            <Row label="Data scope">
              <Select value={draft.baseRole} onValueChange={(v) => setDraft({ ...draft, baseRole: v as ProfileBaseRole })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PROFILE_BASE_ROLES.map((r) => (
                    <SelectItem key={r} value={r}>{r} · {BASE_ROLE_HINT[r]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Row>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[0.6875rem] text-muted-foreground">Start from</span>
              {PROFILE_BASE_ROLES.map((r) => (
                <Button key={r} type="button" size="sm" variant="outline" className="h-7 text-[0.6875rem]" onClick={() => setDraft({ ...draft, permissions: ROLE_DEFAULTS[r] })}>
                  {r} defaults
                </Button>
              ))}
              <Button type="button" size="sm" variant="outline" className="h-7 text-[0.6875rem]" onClick={() => setDraft({ ...draft, permissions: [] })}>
                Nothing
              </Button>
            </div>
            <PermissionChecklist wide value={draft.permissions} onChange={(permissions) => setDraft({ ...draft, permissions })} />
            {draft.id && usersOnProfile(draft.id).length > 0 && (
              <p className="text-[0.6875rem] text-muted-foreground">
                Saving updates the {usersOnProfile(draft.id).length} user{usersOnProfile(draft.id).length === 1 ? "" : "s"} on this profile straight away.
              </p>
            )}
            <DialogFooter className="gap-2">
              <Button size="sm" variant="outline" onClick={() => setDraft(null)}><ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back</Button>
              <Button size="sm" onClick={save}>{draft.id ? "Save profile" : "Create profile"}</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PermissionChecklist({ value, onChange, wide }: { value: string[]; onChange: (v: string[]) => void; wide?: boolean }) {
  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((p) => p !== id) : [...value, id]);

  return (
    <div className={wide ? "gap-3 sm:columns-2 lg:columns-3 [&>div]:mb-3 [&>div]:break-inside-avoid" : "space-y-3"}>
      {PERMISSION_CATALOG.filter((group) => !group.items.every((i) => isOwnerOnly(i.id) || isRecordsPermission(i.id))).map((group) => (
        <div key={group.id} className="rounded-lg border p-2">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold">
              {group.label}
              <span className="ml-1.5 font-normal text-muted-foreground tabular-nums">
                {group.items.filter((i) => value.includes(i.id)).length}/{group.items.length}
              </span>
            </span>
            <button
              type="button"
              className="text-[0.625rem] underline text-muted-foreground"
              onClick={() => {
                const ids = group.items.map((i) => i.id);
                const allOn = ids.every((i) => value.includes(i));
                onChange(allOn ? value.filter((p) => !ids.includes(p)) : [...new Set([...value, ...ids])]);
              }}
            >
              toggle all
            </button>
          </div>
          <div className="space-y-1">
            {group.items.map((item) => (
              <label key={item.id} className="flex items-center gap-2 text-xs cursor-pointer">
                <Checkbox checked={value.includes(item.id)} onCheckedChange={() => toggle(item.id)} />
                <span>{item.label}{item.where && <span className="text-muted-foreground"> · {item.where}</span>}</span>
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Read-only, dropdown-driven view of one user's permissions — shown to Admin and below for their own access. */
function PermissionChecklistByGroup({ value }: { value: string[] }) {
  const [groupId, setGroupId] = useState(PERMISSION_CATALOG[0].id);
  const group = PERMISSION_CATALOG.find((g) => g.id === groupId) ?? PERMISSION_CATALOG[0];
  const onCount = group.items.filter((i) => value.includes(i.id)).length;

  return (
    <div className="rounded-lg border p-2 space-y-2">
      <div className="flex items-center gap-2">
        <Select value={groupId} onValueChange={setGroupId}>
          <SelectTrigger className="h-8 text-xs flex-1"><SelectValue /></SelectTrigger>
          <SelectContent>
            {PERMISSION_CATALOG.map((g) => <SelectItem key={g.id} value={g.id} className="text-xs">{g.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Badge variant="secondary" className="text-[0.625rem] shrink-0">{onCount}/{group.items.length}</Badge>
      </div>
      <div className="space-y-1">
        {group.items.map((item) => (
          <label
            key={item.id}
            className={`flex items-center gap-2 text-xs ${value.includes(item.id) ? "" : "opacity-50"}`}
          >
            <Checkbox checked={value.includes(item.id)} disabled />
            <span>{item.label}{item.where && <span className="text-muted-foreground"> · {item.where}</span>}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

/* --------------- edit profile / credentials --------------- */
function EditUserDialog({ user, onChanged }: { user: AppUser; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username);
  const [email, setEmail] = useState(user.email ?? "");
  const [pin, setPin] = useState("");

  const reset = () => {
    setName(user.name);
    setUsername(user.username);
    setEmail(user.email ?? "");
    setPin("");
  };

  const save = async () => {
    const res = await updateUser(user.id, { name, username, email, pin });
    if (!res.ok) return toast.error(res.error);
    toast.success("User updated");
    setOpen(false);
    onChanged();
  };

  const resetPin = async () => {
    const fresh = String(Math.floor(1000 + Math.random() * 9000));
    const res = await updateUser(user.id, { pin: fresh });
    if (!res.ok) return toast.error(res.error);
    toast.success(`New PIN for ${user.name}: ${fresh}`, { duration: 12000 });
    setOpen(false);
    onChanged();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) reset(); }}>
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" className="h-8 w-8" title="Edit user">
          <Pencil className="w-4 h-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Edit {user.name}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Row label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Row>
          <Row label="User ID"><Input value={username} onChange={(e) => setUsername(e.target.value)} /></Row>
          <Row label="Email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" /></Row>
          <Row label="New PIN (optional)">
          <Input type="password" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="Leave blank to keep" />
          </Row>
          <Button size="sm" variant="outline" className="w-full" onClick={resetPin}>
            <KeyRound className="w-3.5 h-3.5 mr-1" /> Reset PIN to a random code
          </Button>
        </div>
        <DialogFooter>
          <Button size="sm" onClick={save}>Save changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* --------------- date range helper --------------- */
function RangeFields({ range, onChange }: { range: DateRange; onChange: (r: DateRange) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Row label="From"><Input type="date" value={range.from} onChange={(e) => onChange({ ...range, from: e.target.value })} /></Row>
      <Row label="To"><Input type="date" value={range.to} onChange={(e) => onChange({ ...range, to: e.target.value })} /></Row>
    </div>
  );
}

/* --------------- shift data to another user --------------- */
function TransferDataDialog({ user, users, onChanged }: { user: AppUser; users: AppUser[]; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState("");
  const [range, setRange] = useState<DateRange>({ from: "", to: "" });
  const counts = open ? countUserData(user.id, range) : { visits: 0, retailers: 0 };
  const others = users.filter((u) => u.id !== user.id);

  const run = () => {
    const to = others.find((u) => u.id === target);
    if (!to) return toast.error("Select the user to receive this data");
    const moved = transferUserData(user.id, to.id, to.name, range);
    toast.success(`Moved ${moved.visits} visits and ${moved.retailers} retailers to ${to.name}`);
    setOpen(false);
    onChanged();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setTarget(""); setRange({ from: "", to: "" }); } }}>
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" className="h-8 w-8" title="Shift data to another user">
          <ArrowRightLeft className="w-4 h-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Shift {user.name}'s data</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Row label="Move to user">
            <Select value={target} onValueChange={setTarget}>
              <SelectTrigger><SelectValue placeholder="Select user" /></SelectTrigger>
              <SelectContent>
                {others.map((u) => <SelectItem key={u.id} value={u.id}>{u.name} · {u.role}</SelectItem>)}
              </SelectContent>
            </Select>
          </Row>
          <RangeFields range={range} onChange={setRange} />
          <p className="text-[0.6875rem] text-muted-foreground">
            Leave dates blank for all data. In range: {counts.visits} visits · {counts.retailers} retailers.
          </p>
        </div>
        <DialogFooter>
          <Button size="sm" onClick={run}>Shift data</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* --------------- Super-User-only deletion, dual PIN --------------- */
function DeleteUserDialog({
  user,
  users,
  currentUser,
  onChanged,
}: {
  user: AppUser;
  users: AppUser[];
  currentUser: AppUser;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [pin1, setPin1] = useState("");
  const [pin2, setPin2] = useState("");
  const [keepData, setKeepData] = useState(true);
  const [transferTo, setTransferTo] = useState("");
  const [range, setRange] = useState<DateRange>({ from: "", to: "" });
  const counts = open ? countUserData(user.id) : { visits: 0, retailers: 0 };
  const others = users.filter((u) => u.id !== user.id);
  const label = user.username || user.name;

  const reset = () => {
    setStep(1); setPin1(""); setPin2(""); setKeepData(true); setTransferTo(""); setRange({ from: "", to: "" });
  };

  const checkFirst = async () => {
    if (!(await verifyPin(currentUser, pin1))) return toast.error("Incorrect Super User PIN");
    setStep(2);
  };

  const checkSecond = async () => {
    if (!(await verifyPin(currentUser, pin2))) return toast.error("Second confirmation failed");
    setStep(3);
  };

  const finish = () => {
    if (!keepData) {
      deleteUserData(user.id);
    } else if (transferTo) {
      const to = others.find((u) => u.id === transferTo);
      if (to) transferUserData(user.id, to.id, to.name, range);
    }
    const res = deleteUser(user.id);
    if (!res.ok) return toast.error(res.error);
    if (user.id === currentUser.id) accessStore.setCurrentUserId(null);
    toast.success(keepData ? "User deleted · data kept" : "User and their data deleted");
    setOpen(false);
    onChanged();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) reset(); }}>
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" title="Delete user">
          <Trash2 className="w-4 h-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Delete {user.name}</DialogTitle></DialogHeader>

        {step === 1 && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Only a Super User can delete an account, and it needs your own PIN twice. Step 1 of 2.
            </p>
            <Row label="Your Super User PIN">
              <Input type="password" inputMode="numeric" maxLength={4} value={pin1} autoFocus onChange={(e) => setPin1(e.target.value.replace(/\D/g, ""))} placeholder="••••" />
            </Row>
            <DialogFooter><Button size="sm" variant="destructive" onClick={checkFirst}>Continue</Button></DialogFooter>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">Confirm once more — enter your PIN again. Step 2 of 2.</p>
            <Row label="Re-enter your PIN">
              <Input type="password" inputMode="numeric" maxLength={4} value={pin2} autoFocus onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))} placeholder="••••" />
            </Row>
            <DialogFooter><Button size="sm" variant="destructive" onClick={checkSecond}>Verify</Button></DialogFooter>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              {user.name} has {counts.visits} visits and {counts.retailers} retailers. Keep this data or remove it?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" variant={keepData ? "default" : "outline"} onClick={() => setKeepData(true)}>Keep data</Button>
              <Button size="sm" variant={!keepData ? "destructive" : "outline"} onClick={() => setKeepData(false)}>Delete data</Button>
            </div>

            {keepData && (
              <div className="space-y-3 rounded-lg border p-2">
                <p className="text-[0.6875rem] text-muted-foreground">Access or export the data before the account goes:</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="flex-1 text-xs" onClick={() => exportUserDataCsv(label, user.id)}>
                    <Download className="w-3.5 h-3.5 mr-1" /> CSV
                  </Button>
                  <Button size="sm" variant="outline" className="flex-1 text-xs" onClick={() => exportUserDataJson(label, user.id)}>
                    <Download className="w-3.5 h-3.5 mr-1" /> JSON
                  </Button>
                </div>
                <Row label="Optionally hand data to">
                  <Select value={transferTo} onValueChange={setTransferTo}>
                    <SelectTrigger><SelectValue placeholder="Nobody — leave as is" /></SelectTrigger>
                    <SelectContent>
                      {others.map((u) => <SelectItem key={u.id} value={u.id}>{u.name} · {u.role}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Row>
                {transferTo && <RangeFields range={range} onChange={setRange} />}
              </div>
            )}

            {!keepData && (
              <p className="text-[0.6875rem] text-destructive">
                All visits and retailers created by this user will be permanently removed.
              </p>
            )}

            <DialogFooter className="gap-2">
              <Button size="sm" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button size="sm" variant="destructive" onClick={finish}>Delete user</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
