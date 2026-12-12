// Super User monitor: what the app can really measure from the browser about this device,
// the app host and the cloud database. Server-side memory is not exposed to a web app.
// Nothing here writes anywhere, and nothing is read until the section is opened.

import { useCallback, useEffect, useState } from "react";
import { Activity, ChevronDown, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { isDeviceSyncOff } from "@/lib/live-sync";
import { isSyncOnline, pendingUploads } from "@/lib/optivisit-sync";
import { dataUsage } from "@/lib/optivisit-db";
import { getPresenceCount } from "@/lib/optivisit-presence";
import { formatAppDateTime } from "@/lib/app-time";
import { LOGIN_ROW_PREFIX } from "@/lib/login-records";

/** Light checks repeat on this timer; the full cloud size is read only on open and Refresh. */
const LIVE_MS = 15_000;
const TIMEOUT_MS = 10_000;

type Live = {
  heapUsed?: number;
  heapLimit?: number;
  deviceMemory?: number;
  saved: ReturnType<typeof dataUsage>;
  storageUsed?: number;
  storageQuota?: number;
  hostMs: number | null;
  dbMs: number | null;
  lastChange?: string;
  syncOn: boolean;
  /** Data sets saved here that the cloud does not have yet. */
  waiting: number;
  online: number;
};

type CloudSize = { bytes: number; visits: number; retailers: number; sets: number } | null;

type Row = { label: string; value: string; note: string; percent?: number };

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

const percentOf = (used: number, limit: number) => Math.min(100, Math.round((used / limit) * 100));

async function readLive(): Promise<Live> {
  const memory = (performance as unknown as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;

  const estimate = await navigator.storage?.estimate?.().catch(() => undefined);

  const hostStart = performance.now();
  const hostMs = await fetch(`/manifest.webmanifest?check=${Date.now()}`, {
    method: "HEAD",
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
    .then((res) => (res.ok ? Math.round(performance.now() - hostStart) : null))
    .catch(() => null);

  const dbStart = performance.now();
  let dbMs: number | null = null;
  let lastChange: string | undefined;
  try {
    const { data, error } = await supabase
      .from("sync_state")
      .select("updated_at")
      .not("key", "like", `${LOGIN_ROW_PREFIX}%`) // sign-in records are not app data changes
      .order("updated_at", { ascending: false })
      .limit(1)
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
    if (!error) {
      dbMs = Math.round(performance.now() - dbStart);
      lastChange = data?.[0]?.updated_at;
    }
  } catch {
    /* shown as not reachable */
  }

  return {
    heapUsed: memory?.usedJSHeapSize,
    heapLimit: memory?.jsHeapSizeLimit,
    deviceMemory: (navigator as unknown as { deviceMemory?: number }).deviceMemory,
    saved: dataUsage(),
    storageUsed: estimate?.usage,
    storageQuota: estimate?.quota,
    hostMs,
    dbMs,
    lastChange,
    syncOn: isSyncOnline() && !isDeviceSyncOff(),
    waiting: pendingUploads(),
    online: getPresenceCount(),
  };
}

async function readCloudSize(): Promise<CloudSize> {
  try {
    const { data, error } = await supabase
      .from("sync_state")
      .select("key, value")
      .not("key", "like", `${LOGIN_ROW_PREFIX}%`)
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS * 3));
    if (error || !data) return null;
    const encoder = new TextEncoder();
    const count = (key: string) => {
      const value = data.find((row) => row.key === key)?.value;
      return Array.isArray(value) ? value.length : 0;
    };
    return {
      bytes: data.reduce((sum, row) => sum + encoder.encode(JSON.stringify(row.value)).length, 0),
      visits: count("ov_visits"),
      retailers: count("ov_retailers"),
      sets: data.length,
    };
  } catch {
    return null;
  }
}

function buildRows(live: Live, cloud: CloudSize | undefined): Row[] {
  const unavailable = "Not available";
  const cloudValue = (text: (c: NonNullable<CloudSize>) => string) =>
    cloud === undefined ? "Reading…" : cloud === null ? "Not reachable" : text(cloud);

  return [
    {
      label: "App memory in use",
      value: live.heapUsed !== undefined ? formatBytes(live.heapUsed) : unavailable,
      note: live.heapLimit ? `of ${formatBytes(live.heapLimit)} allowed` : "This browser does not report it",
      percent: live.heapUsed !== undefined && live.heapLimit ? percentOf(live.heapUsed, live.heapLimit) : undefined,
    },
    {
      label: "Device memory (RAM)",
      value: live.deviceMemory ? `${live.deviceMemory >= 8 ? "8+" : live.deviceMemory} GB` : unavailable,
      note: live.deviceMemory ? "Approximate, as the browser reports it" : "This browser does not report it",
    },
    {
      label: "App data saved on device",
      value: live.saved.chars && percentOf(live.saved.chars, live.saved.limit) === 0 ? "<1%" : `${percentOf(live.saved.chars, live.saved.limit)}%`,
      note: live.saved.large
        ? `${formatBytes(live.saved.chars)} of 500 MB`
        : `${formatBytes(live.saved.chars)} of about 5 MB; this browser could not open the larger storage`,
      percent: percentOf(live.saved.chars, live.saved.limit),
    },
    {
      label: "Offline files & storage",
      value: live.storageUsed !== undefined ? formatBytes(live.storageUsed) : unavailable,
      note: live.storageQuota ? `of ${formatBytes(live.storageQuota)} the browser allows` : "This browser does not report it",
      percent: live.storageUsed !== undefined && live.storageQuota ? percentOf(live.storageUsed, live.storageQuota) : undefined,
    },
    {
      label: "App host response",
      value: live.hostMs !== null ? `${live.hostMs} ms` : "Not reachable",
      note: "Time for the app's web host to answer",
    },
    {
      label: "Cloud database response",
      value: live.dbMs !== null ? `${live.dbMs} ms` : "Not reachable",
      note: "Time for Supabase to answer",
    },
    {
      label: "Cloud data size",
      value: cloudValue((c) => formatBytes(c.bytes)),
      note: cloud ? `App data in ${cloud.sets} data sets (not the whole database)` : "App data held in the cloud",
    },
    {
      label: "Cloud records",
      value: cloudValue((c) => `${c.visits} visits`),
      note: cloud ? `${cloud.retailers} retailers` : "Visits and retailers",
    },
    {
      label: "Last cloud change",
      value: live.lastChange ? formatAppDateTime(live.lastChange, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : unavailable,
      note: "Latest data received from any device",
    },
    {
      label: "Live sync",
      value: live.syncOn && live.dbMs !== null ? "On" : "Off",
      note: `${live.waiting ? `${live.waiting} change set${live.waiting === 1 ? "" : "s"} waiting to upload` : "Everything uploaded"} · ${live.online} user${live.online === 1 ? "" : "s"} signed in now`,
    },
  ];
}

export function SystemMonitor() {
  const [open, setOpen] = useState(false);
  const [live, setLive] = useState<Live | null>(null);
  const [cloud, setCloud] = useState<CloudSize | undefined>(undefined);

  const refreshLive = useCallback(() => void readLive().then(setLive), []);
  const refreshAll = useCallback(() => {
    refreshLive();
    setCloud(undefined);
    void readCloudSize().then(setCloud);
  }, [refreshLive]);

  useEffect(() => {
    if (!open) return;
    refreshAll();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshLive();
    }, LIVE_MS);
    return () => window.clearInterval(timer);
  }, [open, refreshAll, refreshLive]);

  return (
    <section className="bg-card border rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          <Activity className="w-4 h-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">Memory &amp; System Monitor</span>
            <span className="block text-[0.6875rem] text-muted-foreground">Super Users only · live while open</span>
          </span>
          <ChevronDown className={`ml-auto w-4 h-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {open && (
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={refreshAll}>
            <RefreshCw className="mr-1 h-3.5 w-3.5" /> Refresh
          </Button>
        )}
      </div>

      {open && !live && <p className="text-xs text-muted-foreground">Measuring…</p>}
      {open && live && (
        <>
          <dl className="grid grid-cols-2 gap-2 lg:grid-cols-5">
            {buildRows(live, cloud).map((row) => (
              <div key={row.label} className="rounded-xl border px-3 py-2">
                <dt className="text-[0.6875rem] font-medium text-muted-foreground">{row.label}</dt>
                <dd className="text-base font-semibold leading-tight tabular-nums break-words">{row.value}</dd>
                {row.percent !== undefined && (
                  <dd className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-label={`${row.percent}% used`}>
                    <span
                      className={`block h-full ${row.percent >= 80 ? "bg-red-500" : row.percent >= 60 ? "bg-amber-500" : "bg-emerald-500"}`}
                      style={{ width: `${row.percent}%` }}
                    />
                  </dd>
                )}
                <dd className="mt-1 text-[0.625rem] leading-tight text-muted-foreground">{row.note}</dd>
              </div>
            ))}
          </dl>
          <p className="text-[0.625rem] text-muted-foreground">
            Device figures are for this device only. Server memory of the host and Supabase cannot be read by the app.
          </p>
        </>
      )}
    </section>
  );
}
