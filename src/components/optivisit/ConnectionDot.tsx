// The dot beside the user's name: green while data is working, red while it is not.
// The browser's own "online" flag stays on when a phone has signal or Wi-Fi but no data left,
// so the app's server is asked as well.

import { useEffect, useState } from "react";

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
  if (working === null) return null;
  const label = working ? "Online" : "No internet data";
  return (
    <span
      role="status"
      title={label}
      aria-label={label}
      className={`h-2 w-2 shrink-0 rounded-full ring-1 ring-white/80 ${working ? "bg-green-500" : "bg-red-500"}`}
    />
  );
}
