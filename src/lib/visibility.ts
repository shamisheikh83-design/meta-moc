// What each user sees on the Dashboard, as chosen by a Super User in Statuses Visibility.
// A choice made for particular users comes first; otherwise the choice for all users applies.

import { store, type Visibility } from "@/lib/optivisit-store";

export const DASHBOARD_CARDS = [
  { id: "visits-today", label: "Visits today" },
  { id: "this-week", label: "This week" },
  { id: "this-month", label: "This month" },
  { id: "period-visits", label: "Selected period" },
  { id: "cities-areas", label: "Cities / Areas" },
  { id: "retailers", label: "Retailers" },
  { id: "recovery-visits", label: "Recovery visits" },
  { id: "complaints", label: "Complaints" },
  { id: "needs-attention", label: "Needs attention" },
  { id: "success-rate", label: "Success rate" },
  { id: "satisfactory", label: "Satisfaction level" },
  { id: "not-met-visit-again", label: "Not Met / Visit Again" },
];

/** The hidden parts and cards for one user (empty when nothing is hidden). */
export function visibilityFor(userId: string | null | undefined): Required<Visibility> {
  const settings = store.getSettings();
  const chosen = (userId ? settings.visibilityByUser?.[userId] : undefined) ?? settings.hiddenStatuses;
  return { visit: chosen?.visit ?? [], outcome: chosen?.outcome ?? [], cards: chosen?.cards ?? [] };
}

/** Save a choice for everyone (replacing individual ones), or only for the users listed. */
export function applyVisibility(choice: Visibility, userIds: "all" | string[]) {
  const settings = store.getSettings();
  if (userIds === "all") {
    store.setSettings({ ...settings, hiddenStatuses: choice, visibilityByUser: {} });
    return;
  }
  const visibilityByUser = { ...settings.visibilityByUser };
  userIds.forEach((id) => (visibilityByUser[id] = choice));
  store.setSettings({ ...settings, visibilityByUser });
}
