// User Management (access levels) for OptiVisit (local, device-side)

import { endSession, getSessionInfo, hashPin, uid } from "./optivisit-store";
import { noteLoggedOutRemotely } from "./remote-logout";

export const ROLES = ["Super Admin", "Admin", "Agent", "Member", "Guest"] as const;
export type Role = (typeof ROLES)[number];

export const MAX_SUPER_ADMINS = 2;

export type PermissionItem = {
  id: string;
  /** The name the app shows for this tab, section, button or setting. */
  label: string;
  /** Where to find it inside the tab, when it is not the tab itself. */
  where?: string;
};
export type PermissionGroup = { id: string; label: string; items: PermissionItem[] };

/**
 * Every tab, section, action and setting, grouped by the tab it lives in and listed in
 * the order it appears on screen. Ids are stored on each user, so they never change —
 * only labels and grouping follow the app's layout.
 */
/** The Reports & Analytics tab and its actions. */
export const isReportsPermission = (permission: string) => permission === "tab.reports" || permission.startsWith("reports.");

export const PERMISSION_CATALOG: PermissionGroup[] = [
  {
    id: "home",
    label: "Home tab",
    items: [
      { id: "tab.dashboard", label: "Open the Home tab" },
      { id: "dashboard.drilldown", label: "Open the list behind a summary card", where: "Summary cards" },
      { id: "module.reports", label: "Reports", where: "Reports section" },
      { id: "report.visitStatus", label: "Visit Status report (tiles, bars and tap-to-see visits)", where: "Home › Reports section" },
      { id: "report.outcome", label: "Outcome report (tiles, bars, tap-to-see visits, success rate and satisfaction level)", where: "Home › Reports section" },
      { id: "report.city", label: "City wise Analysis report (cities, tap-to-see visits and Summary)", where: "Home › Reports section" },
      { id: "report.filters", label: "Adjust View: cards, salesmen, date range, charts", where: "Reports section" },
      { id: "report.export", label: "Export CSV", where: "Reports section and Visits › History" },
    ],
  },
  {
    id: "visits",
    label: "Visits tab",
    items: [
      { id: "tab.visits", label: "Open the Visits tab" },
      { id: "module.salesmanVisitLog", label: "Shops view and coverage numbers", where: "Shops" },
      { id: "module.visitLog", label: "History view", where: "History" },
      { id: "visit.create", label: "New visit and Record visit", where: "Header and Shops rows" },
      { id: "visit.delete", label: "Delete visit", where: "History rows" },
    ],
  },
  {
    id: "planner",
    label: "Planner tab",
    items: [
      { id: "tab.planner", label: "Open the Planner tab" },
      { id: "module.planner", label: "Visit Planner calendar and day plans", where: "Whole tab" },
    ],
  },
  {
    id: "team",
    label: "Team tab",
    items: [
      { id: "tab.retailers", label: "Open the Team tab" },
      { id: "module.retailers", label: "Retailers list", where: "Retailers" },
      { id: "retailer.create", label: "Add retailer", where: "Retailers" },
      { id: "retailer.edit", label: "Edit retailer", where: "Retailers" },
      { id: "retailer.delete", label: "Delete retailer", where: "Retailers" },
      { id: "retailer.bulkDelete", label: "Multi-select delete retailers (Super User PIN twice)", where: "Retailers" },
      { id: "retailer.assignSalesman", label: "Assign or change salesman", where: "Retailers" },
      { id: "retailer.import", label: "Import retailers (Excel / CSV)", where: "Retailers" },
      { id: "setting.salesmen", label: "Salesmen list", where: "Salesmen" },
      { id: "module.salesmen", label: "Salesman details and monthly stats", where: "Salesmen" },
      { id: "salesman.create", label: "Add salesman", where: "Salesmen" },
      { id: "salesman.delete", label: "Delete salesman", where: "Salesmen" },
    ],
  },
  {
    id: "products",
    label: "Products tab",
    items: [
      { id: "tab.products", label: "Open the Products tab" },
      { id: "module.products", label: "Product list", where: "Whole tab" },
      { id: "product.create", label: "Add product", where: "Product list" },
      { id: "product.edit", label: "Edit product", where: "Product list" },
      { id: "product.delete", label: "Delete product", where: "Product list" },
    ],
  },
  {
    id: "records",
    label: "Login Records tab",
    items: [
      { id: "records.view", label: "Open the Login Records tab (own PIN)" },
      { id: "records.dateFilter", label: "Choose the date range", where: "Login Records" },
      { id: "records.salesmanFilter", label: "Salesman and User filters", where: "Login Records" },
    ],
  },
  {
    id: "reports",
    label: "Reports & Analytics tab",
    items: [
      { id: "tab.reports", label: "Open the Reports & Analytics tab" },
      { id: "reports.pdf", label: "Create and download PDF reports", where: "Reports & Analytics" },
    ],
  },
  {
    id: "settings",
    label: "Settings tab",
    items: [
      { id: "setting.theme", label: "Color theme and icons", where: "Appearance" },
      { id: "setting.recentVisits", label: "Recent Visits Window (days / quantity)", where: "Settings › Recent Visits Window" },
      { id: "setting.pin", label: "Change PIN", where: "Settings › Security" },
      { id: "setting.erase", label: "Erase all data", where: "Settings › Danger zone" },
    ],
  },
  {
    id: "documents",
    label: "Documents (in Settings)",
    items: [
      { id: "docs.troubleshooting", label: "Troubleshooting chart", where: "Settings › Documents" },
      { id: "docs.guide", label: "User Guide", where: "Settings › Documents" },
      { id: "docs.manual", label: "User Manual", where: "Settings › Documents" },
      { id: "docs.changelog", label: "Change Log", where: "Settings › Documents" },
      { id: "docs.build", label: "Build, Version & Serialization", where: "Settings › Documents" },
    ],
  },
  {
    id: "build",
    label: "Build & Version (in Settings)",
    items: [
      { id: "build.current", label: "Current version, build and serial details", where: "Settings › Build & Version" },
      { id: "build.history", label: "Version history", where: "Settings › Build & Version" },
    ],
  },
];

export function allPermissionIds(): string[] {
  return PERMISSION_CATALOG.flatMap((g) => g.items.map((i) => i.id));
}

export function permissionLabel(id: string): string {
  for (const g of PERMISSION_CATALOG) {
    const found = g.items.find((i) => i.id === id);
    if (found) return found.label;
  }
  return id;
}

/** What each level can do by default (Super Admin always gets everything). */
export const ROLE_DEFAULTS: Record<Role, string[]> = {
  "Super Admin": allPermissionIds(),
  Admin: allPermissionIds().filter(
    (p) =>
      !["setting.erase", "setting.recentVisits", "retailer.bulkDelete"].includes(p) &&
      !p.startsWith("records.") && // Login Records tab: Super Users only until switched on
      !p.startsWith("docs.") && // Documents: the same
      !p.startsWith("build.") && // Build & Version: the same
      !isReportsPermission(p) // Reports & Analytics: the same
  ),
  Agent: [
    "tab.dashboard", "tab.visits", "tab.planner", "tab.retailers", "tab.products",
    "module.visitLog", "module.salesmanVisitLog", "module.retailers", "module.products", "module.planner", "module.reports",
    "visit.create", "retailer.create", "retailer.edit", "retailer.assignSalesman",
    "product.create", "product.edit",
    "dashboard.drilldown",
    "report.visitStatus", "report.outcome", "report.city", "report.filters",
  ],
  Member: [
    "tab.dashboard", "tab.visits", "tab.planner", "tab.products",
    "module.visitLog", "module.salesmanVisitLog", "module.products", "module.planner", "module.reports",
    "visit.create", "product.create",
    "report.visitStatus", "report.outcome", "report.city", "report.filters",
  ],
  Guest: ["tab.dashboard", "module.reports", "module.products", "report.visitStatus", "report.outcome", "report.city"],
};

export type AppUser = {
  id: string;
  name: string;
  username: string;
  email?: string;
  role: Role;
  pinHash: string;
  permissions: string[];
  /** For Agent / Member / Guest: which salesmen's data this user may see. Empty = none restricted set chosen. */
  salesmanIds?: string[];
  /**
   * Whether this user may open the User Management view-only panel (their own
   * permission browser). Super Users always can. Missing = enabled (previous behavior).
   */
  accessViewOnly?: boolean;
  /** Admins only: may see who is signed in. Super Users always can. Missing = enabled. */
  seeOnlineUsers?: boolean;
  /**
   * When a Super User last signed this account out remotely. A device signed in before
   * that stamp arrived signs out once; signing in afterwards works as usual.
   */
  logoutAt?: string;
  /** Documents and Build & Version switches turned on for this user by the first Super User. */
  ownerGrants?: string[];
  /** Login Records switches set with the Login Records button; unset = what the access level gives. */
  records?: string[];
  /** Another Super User: the first Super User has switched the Login Records tab off for them. */
  recordsOff?: boolean;
  /** The first Super User lets this user see the first Super User's own login records. */
  seeOwnerRecords?: boolean;
  /** Custom access level profile this user follows. Cleared when their access is edited by hand. */
  profileId?: string;
  createdAt: string;
  /** Set when this user submits a "forgot my PIN" request. Cleared once a Super User resolves it. */
  pinResetRequestedAt?: string;
  /** The User ID or email the requester typed in, for the Super User to cross-check against the email on file. */
  pinResetRequestIdentifier?: string;
};

export type AccessUserSortMode = "role" | "name" | "manual";

/** Sorts the User Management user list without changing the saved user records. */
export function sortAccessUsers(
  users: AppUser[],
  mode: AccessUserSortMode,
  manualOrder: string[] = [],
): AppUser[] {
  const byName = (a: AppUser, b: AppUser) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) ||
    a.username.localeCompare(b.username, undefined, { sensitivity: "base" });

  if (mode === "name") return [...users].sort(byName);
  if (mode === "role") {
    return [...users].sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || byName(a, b));
  }

  const availableIds = new Set(users.map((user) => user.id));
  const orderedIds: string[] = [];
  const seenIds = new Set<string>();
  for (const id of manualOrder) {
    if (availableIds.has(id) && !seenIds.has(id)) {
      orderedIds.push(id);
      seenIds.add(id);
    }
  }
  for (const user of users) {
    if (!seenIds.has(user.id)) {
      orderedIds.push(user.id);
      seenIds.add(user.id);
    }
  }
  const rank = new Map(orderedIds.map((id, index) => [id, index]));
  return [...users].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
}

export function moveAccessUserInOrder(userIds: string[], userId: string, direction: -1 | 1): string[] {
  const from = userIds.indexOf(userId);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= userIds.length) return [...userIds];

  const next = [...userIds];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return next;
  next.splice(to, 0, moved);
  return next;
}


/** Roles whose data visibility is limited to their linked salesmen. */
export const SCOPED_ROLES: Role[] = ["Agent", "Member", "Guest"];

export function isScopedRole(role: Role) {
  return SCOPED_ROLES.includes(role);
}

/** Returns the salesman ids this user is limited to, or null when unrestricted. */
export function scopedSalesmanIds(user: AppUser | null): string[] | null {
  if (!user) return null;
  if (!isScopedRole(user.role)) return null;
  return user.salesmanIds ?? [];
}

const K_USERS = "ov_users";
const K_PROFILES = "ov_access_profiles";
const K_CURRENT = "ov_current_user";
const K_USER_MANUAL_ORDER = "ov_access_user_manual_order";
/** Per tab: the signed-in account's remote-logout stamp as known at sign-in. */
const K_KNOWN_LOGOUT = "ov_current_logout";

function read<T>(k: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const accessStore = {
  getUsers: () => read<AppUser[]>(K_USERS, []),
  setUsers: (u: AppUser[]) => {
    if (typeof window !== "undefined") localStorage.setItem(K_USERS, JSON.stringify(u));
  },
  getCurrentUserId: () => (typeof window !== "undefined" ? sessionStorage.getItem(K_CURRENT) : null),
  setCurrentUserId: (id: string | null) => {
    if (typeof window === "undefined") return;
    if (id) {
      sessionStorage.setItem(K_CURRENT, id);
      sessionStorage.setItem(K_KNOWN_LOGOUT, accessStore.getUsers().find((u) => u.id === id)?.logoutAt ?? "");
    } else {
      sessionStorage.removeItem(K_CURRENT);
      sessionStorage.removeItem(K_KNOWN_LOGOUT);
    }
  },
};

/**
 * True when a Super User has signed this account out since it signed in here. Stamps are
 * only compared for being the same, so a device with a wrong clock cannot get stuck.
 */
export function wasLoggedOut(user: AppUser, known: string | null | undefined = sessionStorage.getItem(K_KNOWN_LOGOUT)) {
  return !!user.logoutAt && user.logoutAt !== (known ?? "");
}

/** Sign these accounts out on all their devices, once. */
export function logOutUsers(userIds: string[], at = new Date().toISOString()) {
  accessStore.setUsers(accessStore.getUsers().map((u) => (userIds.includes(u.id) ? { ...u, logoutAt: at } : u)));
}

export function getAccessUserManualOrder(): string[] {
  const saved = read<unknown>(K_USER_MANUAL_ORDER, []);
  return Array.isArray(saved) && saved.every((id): id is string => typeof id === "string") ? saved : [];
}

export function setAccessUserManualOrder(userIds: string[]) {
  if (typeof window !== "undefined") localStorage.setItem(K_USER_MANUAL_ORDER, JSON.stringify(userIds));
}

/**
 * Documents, Build & Version and Reports & Analytics belong to the first Super User. Everyone
 * else, the other Super User included, has only what that account switches on for them.
 * Reports & Analytics can only be switched on for Super Users and Admins.
 */
export const isOwnerOnly = (permission: string) =>
  permission.startsWith("docs.") || permission.startsWith("build.") || isReportsPermission(permission);

/** Levels that may be given the Reports & Analytics tab. */
export const canHaveReports = (role: Role) => role === "Super Admin" || role === "Admin";

/** The Super User account made first. */
export function ownerUserId(users: AppUser[] = accessStore.getUsers()): string | undefined {
  return superAdmins(users).sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]?.id;
}

export const isRecordsPermission = (permission: string) => permission.startsWith("records.");

/** The Login Records switches a user has now. Nothing works without the tab itself. */
export function recordsPermissions(user: AppUser): string[] {
  const own =
    user.records ??
    (user.role === "Super Admin"
      ? user.recordsOff
        ? []
        : allPermissionIds().filter(isRecordsPermission)
      : user.permissions.filter(isRecordsPermission));
  return own.includes("records.view") ? own.filter(isRecordsPermission) : [];
}

/** Save one user's Login Records switches. `owner` is left as it was when not given. */
export function setRecordsAccess(userId: string, records: string[], owner?: boolean) {
  accessStore.setUsers(
    accessStore.getUsers().map((u) =>
      u.id === userId
        ? { ...u, records, recordsOff: !records.includes("records.view"), ...(owner === undefined ? {} : { seeOwnerRecords: owner }) }
        : u
    )
  );
}

/** Sets the switches within `scope` and leaves the user's other owner switches as they were. */
export function setOwnerGrants(userId: string, grants: string[], scope: (permission: string) => boolean = isOwnerOnly) {
  accessStore.setUsers(
    accessStore
      .getUsers()
      .map((u) =>
        u.id === userId ? { ...u, ownerGrants: [...(u.ownerGrants ?? []).filter((p) => !scope(p)), ...grants.filter(scope)] } : u
      )
  );
}

/** Super Admins are synced to every feature, apart from the first Super User's own sections. */
export function effectivePermissions(user: AppUser | null): string[] {
  if (!user) return allPermissionIds(); // no users configured yet → owner mode
  if (user.id === ownerUserId()) return allPermissionIds();
  // Accounts saved earlier may still list switches that have since been removed.
  const known = new Set(allPermissionIds());
  const own = user.role === "Super Admin" ? allPermissionIds() : user.permissions.filter((p) => known.has(p));
  const grants = (user.ownerGrants ?? []).filter((p) => known.has(p) && isOwnerOnly(p) && (!isReportsPermission(p) || canHaveReports(user.role)));
  const records = recordsPermissions(user).filter((p) => known.has(p));
  return [...own.filter((p) => !isOwnerOnly(p) && !isRecordsPermission(p)), ...records, ...grants];
}

export function can(user: AppUser | null, permission: string): boolean {
  return effectivePermissions(user).includes(permission);
}

export function superAdmins(users: AppUser[]): AppUser[] {
  return users.filter((u) => u.role === "Super Admin");
}

export async function createUser(input: {
  name: string;
  username: string;
  email?: string;
  role: Role;
  pin: string;
  permissions: string[];
  salesmanIds?: string[];
  profileId?: string;
}): Promise<{ ok: true; user: AppUser } | { ok: false; error: string }> {
  const users = accessStore.getUsers();
  const name = input.name.trim();
  const username = input.username.trim().toLowerCase();
  if (!name) return { ok: false, error: "Enter a name" };
  if (!username) return { ok: false, error: "Enter a user ID" };
  if (users.some((u) => u.username === username)) return { ok: false, error: "User ID already exists" };
  if (!/^\d{4}$/.test(input.pin)) return { ok: false, error: "Enter a 4-digit PIN" };
  if (input.role === "Super Admin" && superAdmins(users).length >= MAX_SUPER_ADMINS)
    return { ok: false, error: `Maximum ${MAX_SUPER_ADMINS} Super Users allowed` };

  const user: AppUser = {
    id: uid(),
    name,
    username,
    email: input.email?.trim() || undefined,
    role: input.role,
    pinHash: await hashPin(input.pin),
    permissions: input.role === "Super Admin" ? allPermissionIds() : input.permissions,
    salesmanIds: isScopedRole(input.role) ? (input.salesmanIds ?? []) : undefined,
    profileId: input.role === "Super Admin" ? undefined : input.profileId,
    createdAt: new Date().toISOString(),
  };
  accessStore.setUsers([...users, user]);
  return { ok: true, user };
}

export function changeRole(userId: string, role: Role): { ok: true } | { ok: false; error: string } {
  const users = accessStore.getUsers();
  const target = users.find((u) => u.id === userId);
  if (!target) return { ok: false, error: "User not found" };
  const supers = superAdmins(users);
  if (role === "Super Admin" && target.role !== "Super Admin" && supers.length >= MAX_SUPER_ADMINS)
    return { ok: false, error: `Maximum ${MAX_SUPER_ADMINS} Super Users allowed` };
  if (target.role === "Super Admin" && role !== "Super Admin" && supers.length <= 1)
    return { ok: false, error: "At least one Super User must remain" };

  accessStore.setUsers(
    users.map((u) =>
      u.id === userId
        ? {
            ...u,
            role,
            profileId: undefined,
            permissions: role === "Super Admin" ? allPermissionIds() : ROLE_DEFAULTS[role],
            salesmanIds: isScopedRole(role) ? (u.salesmanIds ?? []) : undefined,
          }
        : u
    )
  );
  return { ok: true };
}

export function setPermissions(userId: string, permissions: string[]) {
  accessStore.setUsers(
    accessStore.getUsers().map((u) => (u.id === userId ? { ...u, permissions, profileId: undefined } : u))
  );
}

export function setSalesmanIds(userId: string, salesmanIds: string[]) {
  accessStore.setUsers(
    accessStore.getUsers().map((u) => (u.id === userId ? { ...u, salesmanIds } : u))
  );
}

/* ---------------- Custom access level profiles ---------------- */

/** Levels a custom profile can be built on. Super User is never a custom profile. */
export const PROFILE_BASE_ROLES = ["Admin", "Agent", "Member", "Guest"] as const;
export type ProfileBaseRole = (typeof PROFILE_BASE_ROLES)[number];

/**
 * A named, reusable set of permissions for one type of user (e.g. "Area manager").
 * There is no limit on how many exist. The base level decides data visibility:
 * Admin sees every salesman's data, the others only their linked salesmen.
 */
export type AccessProfile = {
  id: string;
  name: string;
  description?: string;
  baseRole: ProfileBaseRole;
  permissions: string[];
  createdAt: string;
  updatedAt: string;
};

export const profileStore = {
  getProfiles: () => read<AccessProfile[]>(K_PROFILES, []),
  setProfiles: (p: AccessProfile[]) => {
    if (typeof window !== "undefined") localStorage.setItem(K_PROFILES, JSON.stringify(p));
  },
};

export function usersOnProfile(profileId: string): AppUser[] {
  return accessStore.getUsers().filter((u) => u.profileId === profileId);
}

/** Create a profile, or update one and push the change to every user following it. */
export function saveProfile(input: {
  id?: string;
  name: string;
  description?: string;
  baseRole: ProfileBaseRole;
  permissions: string[];
}): { ok: true; profile: AccessProfile; usersUpdated: number } | { ok: false; error: string } {
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Enter a profile name" };
  if ((ROLES as readonly string[]).some((r) => r.toLowerCase() === name.toLowerCase()))
    return { ok: false, error: "That name is a built-in access level. Choose another name." };
  const profiles = profileStore.getProfiles();
  if (profiles.some((p) => p.id !== input.id && p.name.trim().toLowerCase() === name.toLowerCase()))
    return { ok: false, error: "A profile with this name already exists" };

  const known = new Set(allPermissionIds());
  const permissions = [...new Set(input.permissions)].filter((p) => known.has(p));
  const now = new Date().toISOString();
  const existing = input.id ? profiles.find((p) => p.id === input.id) : undefined;
  const profile: AccessProfile = {
    id: existing?.id ?? uid(),
    name,
    description: input.description?.trim() || undefined,
    baseRole: input.baseRole,
    permissions,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  profileStore.setProfiles(existing ? profiles.map((p) => (p.id === profile.id ? profile : p)) : [...profiles, profile]);

  let usersUpdated = 0;
  if (existing) {
    const users = accessStore.getUsers();
    const next = users.map((u) => {
      if (u.profileId !== profile.id || u.role === "Super Admin") return u;
      usersUpdated++;
      return {
        ...u,
        role: profile.baseRole,
        permissions,
        salesmanIds: isScopedRole(profile.baseRole) ? (u.salesmanIds ?? []) : undefined,
      };
    });
    if (usersUpdated > 0) accessStore.setUsers(next);
  }
  return { ok: true, profile, usersUpdated };
}

/** Remove a profile. Users who followed it keep their current access as a one-off setup. */
export function deleteProfile(profileId: string): { usersDetached: number } {
  profileStore.setProfiles(profileStore.getProfiles().filter((p) => p.id !== profileId));
  const users = accessStore.getUsers();
  const usersDetached = users.filter((u) => u.profileId === profileId).length;
  if (usersDetached > 0) accessStore.setUsers(users.map((u) => (u.profileId === profileId ? { ...u, profileId: undefined } : u)));
  return { usersDetached };
}

/** Put a user on a custom profile: they take its base level and permissions. */
export function applyProfile(userId: string, profileId: string): { ok: true } | { ok: false; error: string } {
  const profile = profileStore.getProfiles().find((p) => p.id === profileId);
  if (!profile) return { ok: false, error: "Profile not found" };
  const users = accessStore.getUsers();
  const target = users.find((u) => u.id === userId);
  if (!target) return { ok: false, error: "User not found" };
  if (target.role === "Super Admin" && superAdmins(users).length <= 1)
    return { ok: false, error: "At least one Super User must remain" };
  accessStore.setUsers(
    users.map((u) =>
      u.id === userId
        ? {
            ...u,
            role: profile.baseRole,
            profileId: profile.id,
            permissions: profile.permissions,
            salesmanIds: isScopedRole(profile.baseRole) ? (u.salesmanIds ?? []) : undefined,
          }
        : u
    )
  );
  return { ok: true };
}

/** Super User toggle: whether a user may see their own view-only access details. */
export function setAccessViewOnly(userId: string, enabled: boolean) {
  accessStore.setUsers(
    accessStore.getUsers().map((u) => (u.id === userId ? { ...u, accessViewOnly: enabled } : u))
  );
}

/** Who is signed in: Super Users always, Admins unless a Super User turned it off, nobody else. */
export function canSeeOnlineUsers(user: AppUser | null): boolean {
  if (user?.role === "Super Admin") return true;
  return user?.role === "Admin" && user.seeOnlineUsers !== false;
}

/** Super User toggle: whether an Admin may see who is signed in. */
export function setSeeOnlineUsers(userId: string, enabled: boolean) {
  accessStore.setUsers(
    accessStore.getUsers().map((u) => (u.id === userId ? { ...u, seeOnlineUsers: enabled } : u))
  );
}

/**
 * The signed-in user is remembered per browser tab, but "keep me logged in" outlives the tab.
 * Call once at app start to bring them back together. Returns whether the app may stay unlocked.
 */
export function restoreSignedInUser(): boolean {
  const session = getSessionInfo();
  if (!session) return false;
  const users = accessStore.getUsers();
  const current = accessStore.getCurrentUserId();
  if (!session.userId || users.length === 0) return true;
  const user = users.find((u) => u.id === (current ?? session.userId));
  if (!current && !user) {
    endSession(); // the account was deleted
    return false;
  }
  if (user && wasLoggedOut(user, current ? undefined : session.logoutAt)) {
    endSession(); // signed out remotely while the app was closed
    accessStore.setCurrentUserId(null);
    noteLoggedOutRemotely();
    return false;
  }
  if (!current) accessStore.setCurrentUserId(session.userId);
  return true;
}

export function deleteUser(userId: string): { ok: true } | { ok: false; error: string } {
  const users = accessStore.getUsers();
  const target = users.find((u) => u.id === userId);
  if (!target) return { ok: false, error: "User not found" };
  if (target.role === "Super Admin" && superAdmins(users).length <= 1)
    return { ok: false, error: "At least one Super User must remain" };
  accessStore.setUsers(users.filter((u) => u.id !== userId));
  return { ok: true };
}

/** Finds a user by their User ID first, falling back to a case-insensitive email match. */
export function findUserByIdentifier(identifier: string): AppUser | null {
  const id = identifier.trim().toLowerCase();
  if (!id) return null;
  const users = accessStore.getUsers();
  return (
    users.find((u) => u.username === id) ??
    users.find((u) => (u.email ?? "").trim().toLowerCase() === id) ??
    null
  );
}

export async function signIn(identifier: string, pin: string): Promise<AppUser | null> {
  const user = findUserByIdentifier(identifier);
  if (!user) return null;
  const hash = await hashPin(pin);
  if (hash !== user.pinHash) return null;
  accessStore.setCurrentUserId(user.id);
  return user;
}

/** A user (signed out) submits a "forgot my PIN" request by their User ID or email. */
export function requestPinReset(identifier: string): { ok: true } | { ok: false; error: string } {
  const user = findUserByIdentifier(identifier);
  if (!user) return { ok: false, error: "No account matches that User ID or email." };
  accessStore.setUsers(
    accessStore.getUsers().map((u) =>
      u.id === user.id
        ? { ...u, pinResetRequestedAt: new Date().toISOString(), pinResetRequestIdentifier: identifier.trim() }
        : u
    )
  );
  return { ok: true };
}

/** Super User resolves a pending reset request: optionally sets a new PIN, always clears the flag. */
export async function resolvePinReset(
  userId: string,
  newPin?: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const users = accessStore.getUsers();
  const target = users.find((u) => u.id === userId);
  if (!target) return { ok: false, error: "User not found" };
  let pinHash = target.pinHash;
  if (newPin) {
    if (!/^\d{4}$/.test(newPin)) return { ok: false, error: "Enter a 4-digit PIN" };
    pinHash = await hashPin(newPin);
  }
  accessStore.setUsers(
    users.map((u) =>
      u.id === userId ? { ...u, pinHash, pinResetRequestedAt: undefined, pinResetRequestIdentifier: undefined } : u
    )
  );
  return { ok: true };
}

/** Verify a user's own PIN (used for sensitive Super User actions). */
export async function verifyPin(user: AppUser, pin: string): Promise<boolean> {
  if (!/^\d{4}$/.test(pin)) return false;
  return (await hashPin(pin)) === user.pinHash;
}

/**
 * Finds the Super User whose PIN matches. With no users configured (owner mode) the
 * device PIN from settings is checked instead. Returns a stable id for the match so a
 * second prompt can be required to come from the same Super User.
 */
export async function matchSuperUserPin(pin: string, devicePinHash: string | null): Promise<string | null> {
  if (!/^\d{4}$/.test(pin)) return null;
  const hash = await hashPin(pin);
  const users = accessStore.getUsers();
  if (users.length === 0) return devicePinHash && hash === devicePinHash ? "device" : null;
  return superAdmins(users).find((u) => u.pinHash === hash)?.id ?? null;
}

/** Update profile fields, user ID and/or PIN of an existing user. */
export async function updateUser(
  userId: string,
  patch: { name?: string; username?: string; email?: string; pin?: string }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const users = accessStore.getUsers();
  const target = users.find((u) => u.id === userId);
  if (!target) return { ok: false, error: "User not found" };

  const next: AppUser = { ...target };

  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) return { ok: false, error: "Enter a name" };
    next.name = name;
  }
  if (patch.username !== undefined) {
    const username = patch.username.trim().toLowerCase();
    if (!username) return { ok: false, error: "Enter a user ID" };
    if (users.some((u) => u.id !== userId && u.username === username))
      return { ok: false, error: "User ID already exists" };
    next.username = username;
  }
  if (patch.email !== undefined) {
    const email = patch.email.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email" };
    next.email = email || undefined;
  }
  if (patch.pin !== undefined && patch.pin !== "") {
    if (!/^\d{4}$/.test(patch.pin)) return { ok: false, error: "Enter a 4-digit PIN" };
    next.pinHash = await hashPin(patch.pin);
    next.pinResetRequestedAt = undefined;
    next.pinResetRequestIdentifier = undefined;
  }

  accessStore.setUsers(users.map((u) => (u.id === userId ? next : u)));
  return { ok: true };
}
