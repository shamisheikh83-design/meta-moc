// Display preferences: app view (spacing), font, text size and menu size.
// Open to every user, kept per user on this device only, so a phone and a desktop can differ.

export const APP_VIEWS = [
  { id: "compact", label: "Compact", spacing: "0.215rem" },
  { id: "standard", label: "Standard", spacing: "" },
  { id: "comfortable", label: "Comfortable", spacing: "0.28rem" },
] as const;

export const APP_FONTS = [
  { id: "default", label: "Default (Inter)", stack: "" },
  { id: "system", label: "Device font", stack: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
  { id: "verdana", label: "Wide (Verdana)", stack: "Verdana, Tahoma, sans-serif" },
  { id: "serif", label: "Serif (Georgia)", stack: "Georgia, 'Times New Roman', serif" },
] as const;

export const TEXT_SIZES = [
  { id: "small", label: "Small", root: "90%" },
  { id: "default", label: "Default", root: "" },
  { id: "large", label: "Large", root: "112.5%" },
  { id: "xlarge", label: "Extra large", root: "125%" },
] as const;

/** Size of the main menu: the phone's bottom bar and the side panel on bigger screens. */
export const MENU_SIZES = [
  { id: "small", label: "Small" },
  { id: "medium", label: "Medium" },
  { id: "large", label: "Large" },
] as const;

export type MenuSize = (typeof MENU_SIZES)[number]["id"];

export type DisplayPrefs = {
  view: (typeof APP_VIEWS)[number]["id"];
  font: (typeof APP_FONTS)[number]["id"];
  textSize: (typeof TEXT_SIZES)[number]["id"];
  menuSize: MenuSize;
  /** Side panel: set by its arrow or by picking a menu size. Unset: it depends on the screen. */
  panel?: "icons" | "names";
};

export const defaultDisplay: DisplayPrefs = { view: "standard", font: "default", textSize: "default", menuSize: "medium" };

/** Until the user has picked, tablets and small screens start with icons only, to leave room for the page. */
export const panelShowsNames = (prefs: DisplayPrefs, roomy: boolean) =>
  prefs.panel ? prefs.panel === "names" : roomy && prefs.menuSize !== "small";

/** Fired on `window`, with the preferences as detail, whenever they are applied. */
export const DISPLAY_EVENT = "ov-display";

const storageKey = (userId?: string | null) => `ov_display_${userId || "owner"}`;

export function getDisplay(userId?: string | null): DisplayPrefs {
  if (typeof window === "undefined") return defaultDisplay;
  try {
    const raw = localStorage.getItem(storageKey(userId));
    return raw ? { ...defaultDisplay, ...(JSON.parse(raw) as Partial<DisplayPrefs>) } : defaultDisplay;
  } catch {
    return defaultDisplay;
  }
}

export function applyDisplay(prefs: DisplayPrefs) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const set = (name: string, value: string | undefined) =>
    value ? root.style.setProperty(name, value) : root.style.removeProperty(name);

  // Text sizes are written in rem, so the root size scales all of them.
  set("font-size", TEXT_SIZES.find((s) => s.id === prefs.textSize)?.root);
  // Tailwind derives every padding, gap and control height from --spacing.
  set("--spacing", APP_VIEWS.find((v) => v.id === prefs.view)?.spacing);
  set("--ov-font", APP_FONTS.find((f) => f.id === prefs.font)?.stack);
  // The menu is drawn by React, so it is told rather than styled.
  window.dispatchEvent(new CustomEvent<DisplayPrefs>(DISPLAY_EVENT, { detail: prefs }));
}

export function setDisplay(userId: string | null | undefined, prefs: DisplayPrefs) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(prefs));
  } catch {
    /* the choice just won't be remembered */
  }
  applyDisplay(prefs);
}
