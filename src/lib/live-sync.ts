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

export const SYNC_DOTS: Record<SyncDot, { label: string; meaning: string; className: string; style?: { backgroundImage: string } }> = {
  online: { label: "Online", meaning: "Green: Live Sync is on for everyone and this device has internet.", className: "bg-green-500" },
  offline: { label: "No internet data", meaning: "Red: this device has no internet. Work is saved here and uploads later.", className: "bg-red-500" },
  "all-off": { label: "Live Sync is off for all users", meaning: "Yellow: Live Sync is off for all users, including you.", className: "bg-yellow-400" },
  "some-off": {
    label: "Live Sync is on for you, off for some users",
    meaning: "Lined green: you are on Live Sync, but it is off for one or more other users.",
    className: "bg-white",
    style: { backgroundImage: "repeating-linear-gradient(45deg, #16a34a 0 2px, #ffffff 2px 3.5px)" },
  },
  "me-off": { label: "Live Sync is off for you", meaning: "Blue: Live Sync is off for you, but on for one or more other users.", className: "bg-blue-500" },
};

/** The colour of the dot beside the user's name. `working` is whether the internet answers. */
export function syncDot(userIds: string[], me: string | null, off: string[], working: boolean): SyncDot {
  const offCount = userIds.filter((id) => off.includes(id)).length;
  if (offCount && offCount === userIds.length) return "all-off";
  if (me && off.includes(me)) return "me-off";
  if (!working) return "offline";
  return offCount ? "some-off" : "online";
}
