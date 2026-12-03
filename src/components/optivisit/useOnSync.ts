// When another device saves, screens stay as they are and re-read what they show.
// (Rebuilding the whole app instead would jump to the Dashboard and close half-filled forms.)

import { useEffect, useRef } from "react";
import { SYNC_EVENT } from "@/lib/optivisit-sync";

/** Runs `refresh` after data from the cloud has been saved on this device. */
export function useOnSync(refresh: () => void) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    const run = () => latest.current();
    window.addEventListener(SYNC_EVENT, run);
    return () => window.removeEventListener(SYNC_EVENT, run);
  }, []);
}
