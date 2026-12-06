// The main menu: a bar along the bottom on phones, a side panel on tablets and computers.

import { ChevronsLeft, ChevronsRight, MoreHorizontal, type LucideIcon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { MenuSize } from "@/lib/optivisit-display";

export type MenuItem<T extends string = string> = {
  id: T;
  label: string;
  /** Used in the side panel, where there is room for more than on the phone bar. */
  longLabel?: string;
  icon: LucideIcon;
};

type MenuProps<T extends string> = {
  items: MenuItem<T>[];
  current: T;
  onOpen: (id: T) => void;
  size: MenuSize;
};

/** The phone bar has room for five buttons: all of them, or four and "More". */
const BAR_SLOTS = 5;

// Letter sizes are fixed in pixels: the menu size is chosen separately from the text size.
const BAR = {
  small: { height: "h-14", icon: "h-6 w-6", label: "" },
  medium: { height: "h-[4.25rem]", icon: "h-6 w-6", label: "text-[12px]" },
  large: { height: "h-20", icon: "h-8 w-8", label: "text-[14px]" },
} as const;

export function BottomMenu<T extends string>({ items, current, onOpen, size }: MenuProps<T>) {
  const look = BAR[size] ?? BAR.medium;
  const shown = items.length > BAR_SLOTS ? items.slice(0, BAR_SLOTS - 1) : items;
  const more = items.slice(shown.length);
  const inMore = more.some((item) => item.id === current);

  const button = (active: boolean) =>
    `relative flex min-w-0 flex-col items-center justify-center gap-1 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring after:absolute after:top-0 after:h-0.5 after:w-8 after:rounded-full ${
      active ? "bg-accent/60 text-primary after:bg-primary" : "text-muted-foreground"
    }`;
  const face = (Icon: LucideIcon, label: string) => (
    <>
      <Icon className={look.icon} aria-hidden />
      {size !== "small" && <span className={`max-w-full truncate font-bold leading-tight ${look.label}`}>{label}</span>}
    </>
  );

  return (
    <nav aria-label="Main menu" className="md:hidden fixed bottom-0 inset-x-0 z-20 border-t bg-card/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
      <div
        className={`mx-auto grid w-full max-w-3xl ${look.height}`}
        style={{ gridTemplateColumns: `repeat(${shown.length + (more.length ? 1 : 0)}, minmax(0, 1fr))` }}
      >
        {shown.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-label={item.label}
            aria-current={current === item.id ? "page" : undefined}
            onClick={() => onOpen(item.id)}
            className={button(current === item.id)}
          >
            {face(item.icon, item.label)}
          </button>
        ))}
        {more.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger aria-label="More" className={button(inMore)}>
              {face(MoreHorizontal, "More")}
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" className="min-w-48">
              {more.map((item) => (
                <DropdownMenuItem
                  key={item.id}
                  aria-current={current === item.id ? "page" : undefined}
                  onSelect={() => onOpen(item.id)}
                  className={`gap-3 py-3 font-semibold ${size === "large" ? "text-[16px]" : "text-[14px]"} ${
                    current === item.id ? "bg-accent/60 text-primary" : ""
                  }`}
                >
                  <item.icon className="!h-5 !w-5" aria-hidden />
                  {item.longLabel ?? item.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </nav>
  );
}

const PANEL = {
  small: { open: "w-44", closed: "w-14", row: "h-10", icon: "h-5 w-5", label: "text-[13px]" },
  medium: { open: "w-48", closed: "w-16", row: "h-11", icon: "h-5 w-5", label: "text-[14px]" },
  large: { open: "w-56", closed: "w-[4.5rem]", row: "h-14", icon: "h-7 w-7", label: "text-[16px]" },
} as const;

export function SidePanel<T extends string>({
  items,
  current,
  onOpen,
  size,
  showNames,
  onToggle,
}: MenuProps<T> & { showNames: boolean; onToggle: () => void }) {
  const look = PANEL[size] ?? PANEL.medium;
  const row = `flex w-full shrink-0 items-center gap-3 rounded-xl font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${look.row} ${
    showNames ? "px-3" : "justify-center"
  }`;
  const Arrow = showNames ? ChevronsLeft : ChevronsRight;
  const arrowLabel = showNames ? "Show icons only" : "Show names";

  return (
    // Stays in place below the top bar (h-16) while the page scrolls.
    <nav
      aria-label="Main menu"
      className={`hidden md:flex sticky top-16 h-[calc(100dvh-var(--spacing)*16)] shrink-0 flex-col gap-1 overflow-y-auto border-r bg-card p-2 ${
        showNames ? look.open : look.closed
      }`}
    >
      <button
        type="button"
        aria-label={arrowLabel}
        aria-expanded={showNames}
        title={arrowLabel}
        onClick={onToggle}
        className={`${row} text-muted-foreground hover:bg-muted ${showNames ? "justify-end" : ""}`}
      >
        <Arrow className="h-5 w-5" aria-hidden />
      </button>
      {items.map((item) => {
        const name = item.longLabel ?? item.label;
        const active = current === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-label={name}
            aria-current={active ? "page" : undefined}
            title={showNames ? undefined : name}
            onClick={() => onOpen(item.id)}
            className={`${row} ${active ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground hover:bg-muted"}`}
          >
            <item.icon className={`shrink-0 ${look.icon}`} aria-hidden />
            {showNames && <span className={`truncate ${look.label}`}>{name}</span>}
          </button>
        );
      })}
    </nav>
  );
}
