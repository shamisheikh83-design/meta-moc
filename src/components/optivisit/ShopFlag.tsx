// The flag beside a shop's name: what is new about it, its change history and "Acknowledge".

import { History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatAppDateTime } from "@/lib/app-time";
import type { Retailer, ShopChange } from "@/lib/optivisit-store";
import { flagOf, pendingChanges, type AckMap, type ShopFlagKind } from "@/lib/shop-flags";

export const FLAG_TONE: Record<ShopFlagKind, string> = {
  New: "bg-emerald-600 text-white",
  "Newly assigned": "bg-violet-600 text-white",
  Updated: "bg-sky-600 text-white",
};

const when = (c: ShopChange) => formatAppDateTime(new Date(c.at), { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
const what = (c: ShopChange) => (c.type === "added" ? "Shop added" : `Changed: ${c.fields.join(", ")}`);

export function ShopFlag({ shop, acks, onAcknowledge }: { shop: Retailer; acks: AckMap; onAcknowledge: (shop: Retailer) => void }) {
  const log = shop.log ?? [];
  if (!log.length) return null;
  const pending = pendingChanges(shop, acks);
  const flag = flagOf(pending);
  const newArea = pending.find((c) => c.newArea)?.newArea;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="flex shrink-0 items-center gap-1" aria-label={`${flag ?? "Change history"}: ${shop.name}`}>
          {flag ? (
            <span className={`rounded-full px-1.5 py-0.5 text-[0.625rem] font-semibold ${FLAG_TONE[flag]}`}>{flag}</span>
          ) : (
            <History className="h-3.5 w-3.5 text-muted-foreground" />
          )}
          {newArea && <span className="rounded-full border border-amber-500 px-1.5 py-0.5 text-[0.625rem] font-semibold text-amber-700 dark:text-amber-300">New area</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-2 p-3">
        <p className="text-xs font-semibold">{shop.name}: change history</p>
        <ul className="max-h-48 space-y-1.5 overflow-y-auto">
          {[...log].reverse().map((c) => (
            <li key={c.at + c.type} className={`rounded-lg border px-2 py-1 text-[0.6875rem] ${pending.includes(c) ? "border-primary bg-primary/5" : ""}`}>
              <span className="block font-medium">{what(c)}{c.newArea ? ` · new area ${c.newArea}` : ""}</span>
              <span className="block text-muted-foreground">{when(c)}{c.by ? ` · ${c.by}` : ""}</span>
            </li>
          ))}
        </ul>
        {pending.length > 0 ? (
          <Button size="sm" className="h-8 w-full text-xs" onClick={() => onAcknowledge(shop)}>Acknowledge</Button>
        ) : (
          <p className="text-center text-[0.6875rem] text-muted-foreground">You have acknowledged all changes.</p>
        )}
      </PopoverContent>
    </Popover>
  );
}
