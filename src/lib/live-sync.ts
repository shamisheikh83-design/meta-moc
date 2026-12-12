// Live Sync can be switched off for chosen users. Their devices then work offline: everything is
// saved on the device and uploaded once Live Sync is on again. Only the switch itself keeps syncing,
// so a device can always be switched back on. It is on for everyone until a Super User says otherwise.

import { accessStore } from "@/lib/optivisit-access";

export const LIVE_SYNC_KEY = "ov_live_sync";
export const LIVE_SYNC_EVENT = "ov-live-sync";
/** Who last used this device, so it stays offline while they are signed out. */
const K_DEVICE_USER = "ov_live_sync_user";

/** Ids of the users whose Live Sync is off. */
export function liveSyncOffUsers(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(LIVE_SYNC_KEY) || "null") as { off?: unknown } | null;
    return Array.isArray(saved?.off) ? saved.off.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function setLiveSyncOffUsers(ids: string[]) {
  localStorage.setItem(LIVE_SYNC_KEY, JSON.stringify({ off: ids }));
  window.dispatchEvent(new CustomEvent(LIVE_SYNC_EVENT));
}

/** Whether this device is to stay offline: Live Sync is off for the user on it. */
export function isDeviceSyncOff() {
  const current = accessStore.getCurrentUserId();
  if (current && localStorage.getItem(K_DEVICE_USER) !== current) localStorage.setItem(K_DEVICE_USER, current);
  const user = current ?? localStorage.getItem(K_DEVICE_USER);
  return !!user && liveSyncOffUsers().includes(user);
}

export type SyncDot = "online" | "offline" | "all-off" | "some-off" | "me-off";

/** Whether someone is on Live Sync, as shown in the legend table. */
export type SyncState = "On" | "Off" | "Some off" | "All off" | "Any";

type DotInfo = {
  label: string;
  className: string;
  style?: { backgroundImage: string };
  /** For the legend table: the colour's name, who is on or off, why, and the row's tint. */
  name: string;
  you: SyncState;
  others: SyncState;
  reason: string;
  tint: string;
};

const STRIPES = "repeating-linear-gradient(45deg, #16a34a 0 2px, #ffffff 2px 3.5px)";

export const SYNC_DOTS: Record<SyncDot, DotInfo> = {
  online: {
    label: "Online",
    className: "bg-green-500",
    name: "Green",
    you: "On",
    others: "On",
    reason: "Everything syncs live and the internet is working.",
    tint: "bg-green-50 dark:bg-green-950/40",
  },
  "some-off": {
    label: "Live Sync is on for you, off for some users",
    className: "bg-white",
    style: { backgroundImage: STRIPES },
    name: "Lined green",
    you: "On",
    others: "Some off",
    reason: "You sync; one or more other users are working offline.",
    tint: "bg-[repeating-linear-gradient(45deg,rgba(22,163,74,0.14)_0_4px,transparent_4px_9px)]",
  },
  "me-off": {
    label: "Live Sync is off for you",
    className: "bg-blue-500",
    name: "Blue",
    you: "Off",
    others: "On",
    reason: "Switched off for you: your work stays on this device until it is on again.",
    tint: "bg-blue-50 dark:bg-blue-950/40",
  },
  "all-off": {
    label: "Live Sync is off for all users",
    className: "bg-yellow-400",
    name: "Yellow",
    you: "Off",
    others: "All off",
    reason: "Switched off for every user, you included.",
    tint: "bg-yellow-50 dark:bg-yellow-950/40",
  },
  offline: {
    label: "No internet data",
    className: "bg-red-500",
    name: "Red",
    you: "On",
    others: "Any",
    reason: "No internet on this device: work is saved here and uploads later.",
    tint: "bg-red-50 dark:bg-red-950/40",
  },
};

/** The colour of the dot beside the user's name. `working` is whether the internet answers. */
export function syncDot(userIds: string[], me: string | null, off: string[], working: boolean): SyncDot {
  const offCount = userIds.filter((id) => off.includes(id)).length;
  if (offCount && offCount === userIds.length) return "all-off";
  if (me && off.includes(me)) return "me-off";
  if (!working) return "offline";
  return offCount ? "some-off" : "online";
}
