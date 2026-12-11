// Settings › Build & Version: the version in use, how this copy was built and every release.

import { useState } from "react";
import { ChevronDown, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildStamp, versionHistory } from "@/lib/build-info";
import { formatAppDateTime } from "@/lib/app-time";
import { longDate } from "@/lib/docs/changelog";

const PAGE = 5;

export function BuildVersion({ allowed }: { allowed: (permission: string) => boolean }) {
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const showCurrent = allowed("build.current");
  const showHistory = allowed("build.history");
  if (!showCurrent && !showHistory) return null;

  const history = versionHistory();
  const now = history[0];
  const stamp = buildStamp();
  const rows: [string, string][] = [
    ["Version", now.version],
    ["Build", String(now.build)],
    ["Serial number", now.serial],
    ["Release date", longDate(now.date)],
    ["Built on", stamp.time ? `${formatAppDateTime(new Date(stamp.time), { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })} PKT` : "Not recorded"],
    ["Source commit", stamp.commit || "Not recorded"],
    ["This device ID", localStorage.getItem("ov_device_id") || "Not created yet"],
  ];

  return (
    <section className="rounded-2xl border bg-card p-4">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 text-left">
        <Package className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Build &amp; Version</span>
          <span className="block text-[0.6875rem] text-muted-foreground">Version {now.version} · build {now.build}</span>
        </span>
        <ChevronDown className={`ml-auto h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          {showCurrent && (
            <dl className="divide-y rounded-xl border text-xs">
              {rows.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-3 px-3 py-1.5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 break-all text-right font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {showHistory && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold">Version history ({history.length} releases)</h4>
              <ol className="space-y-2">
                {history.slice(0, limit).map((r) => (
                  <li key={r.serial} className="rounded-xl border px-3 py-2">
                    <details>
                      <summary className="cursor-pointer text-xs">
                        <b>Version {r.version}</b> · build {r.build} · {longDate(r.date)}
                        <span className="block text-[0.6875rem] text-muted-foreground">{r.title}</span>
                      </summary>
                      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[0.6875rem]">
                        {r.changes.map((c) => (
                          <li key={c.area + c.text}>
                            <b>{c.type} · {c.area}:</b> {c.text}
                          </li>
                        ))}
                      </ul>
                    </details>
                  </li>
                ))}
              </ol>
              {history.length > limit && (
                <Button variant="outline" size="sm" className="w-full text-xs" onClick={() => setLimit((l) => l + PAGE * 2)}>
                  Show older ({history.length - limit} more)
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
