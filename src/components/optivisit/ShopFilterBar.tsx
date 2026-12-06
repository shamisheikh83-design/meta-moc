// Team › Retailers: the "Added by", "User", "Date added" and "City" drop-downs.

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { NOT_RECORDED, NO_SHOP_FILTERS, type FilterOption, type ShopFilterKey, type ShopFilters, type ShopUser } from "@/lib/retailer-filters";
import { formatAppDate } from "@/lib/app-time";

const ALL = "__all";

const FIELDS: { key: ShopFilterKey; label: string; all: string }[] = [
  { key: "addedBy", label: "Added by", all: "Anyone" },
  { key: "user", label: "User", all: "All users" },
  { key: "date", label: "Date added", all: "Any date" },
  { key: "city", label: "City", all: "All cities" },
];

export function ShopFilterBar({
  filters,
  options,
  users,
  showPeople,
  shown,
  total,
  onChange,
  onClear,
}: {
  filters: ShopFilters;
  options: Record<ShopFilterKey, FilterOption[]>;
  users: ShopUser[];
  /** Whether this person may see who added shops (Added by and User). */
  showPeople: boolean;
  shown: number;
  total: number;
  onChange: (key: ShopFilterKey, value: string) => void;
  onClear: () => void;
}) {
  const fields = FIELDS.filter((f) => showPeople || (f.key !== "addedBy" && f.key !== "user"));
  const active = (Object.keys(NO_SHOP_FILTERS) as ShopFilterKey[]).some((k) => filters[k]);

  const text = (key: ShopFilterKey, value: string) => {
    if (key === "user") return users.find((u) => u.id === value)?.name ?? "Removed user";
    if (value === NOT_RECORDED) return key === "city" ? "No city entered" : "Not recorded";
    if (key === "date") return formatAppDate(`${value}T12:00:00+05:00`, { day: "2-digit", month: "short", year: "numeric" });
    return value;
  };

  return (
    <div className="space-y-1.5">
      <div className={`grid grid-cols-2 gap-2 ${showPeople ? "md:grid-cols-4" : ""}`}>
        {fields.map((field) => {
          const value = filters[field.key];
          const list = options[field.key];
          // The picked value stays listed even when search or another filter leaves nothing under it.
          const items = value && !list.some((o) => o.value === value) ? [...list, { value, count: 0 }] : list;
          return (
            <div key={field.key} className="min-w-0 space-y-0.5">
              <span className="block text-[0.6875rem] font-medium text-muted-foreground">{field.label}</span>
              <Select value={value || ALL} onValueChange={(v) => onChange(field.key, v === ALL ? "" : v)}>
                <SelectTrigger aria-label={field.label} className={`h-9 w-full text-xs ${value ? "border-primary bg-primary/10 font-semibold" : ""}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{field.all}</SelectItem>
                  {items.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {text(field.key, o.value)} ({o.count})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          );
        })}
      </div>
      {active && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-primary">Showing {shown} of {total} shops</span>
          <button type="button" onClick={onClear} className="shrink-0 underline">Clear filters</button>
        </div>
      )}
    </div>
  );
}
