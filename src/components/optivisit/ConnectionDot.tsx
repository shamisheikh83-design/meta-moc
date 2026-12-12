// The dot beside the user's name: green while data is working, red while it is not, and
// yellow, lined green or blue while Live Sync is switched off for some or all users.
// The browser's own "online" flag stays on when a phone has signal or Wi-Fi but no data left,
// so the app's server is asked as well.

import { useEffect, useState } from "react";
import { LIVE_SYNC_EVENT, liveSyncOffUsers, SYNC_DOTS, syncDot } from "@/lib/live-sync";
import { accessStore } from "@/lib/optivisit-access";
import { SYNC_EVENT } from "@/lib/optivisit-sync";

const CHECK_EVERY_MS = 15_000;
const GIVE_UP_AFTER_MS = 8_000;

async function dataWorking() {
  if (!navigator.onLine) return false;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), GIVE_UP_AFTER_MS);
  try {
    // HEAD is never answered from the offline copy, so any reply came over the internet.
    await fetch("/favicon.png", { method: "HEAD", cache: "no-store", signal: stop.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** True or false once known; null until the first answer. */
function useDataWorking() {
  const [working, setWorking] = useState<boolean | null>(null);

  useEffect(() => {
    let latest = 0;
    const check = () => {
      if (document.visibilityState === "hidden") return; // saves data while the app is not on screen
      const mine = ++latest;
      void dataWorking().then((result) => mine === latest && setWorking(result));
    };
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      latest++;
      clearInterval(timer);
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  return working;
}

export function ConnectionDot() {
  const working = useDataWorking();
  const [, redraw] = useState(0);
  useEffect(() => {
    const changed = () => redraw((n) => n + 1);
    window.addEventListener(LIVE_SYNC_EVENT, changed);
    window.addEventListener(SYNC_EVENT, changed);
    return () => {
      window.removeEventListener(LIVE_SYNC_EVENT, changed);
      window.removeEventListener(SYNC_EVENT, changed);
    };
  }, []);
  if (working === null) return null;
  const users = accessStore.getUsers().map((u) => u.id);
  const { label, className, style } = SYNC_DOTS[syncDot(users, accessStore.getCurrentUserId(), liveSyncOffUsers(), working)];
  return <span role="status" title={label} aria-label={label} style={style} className={`h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/80 ${className}`} />;
}
