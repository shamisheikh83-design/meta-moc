// Change Log: everything that has changed in the app since it was started.
// ADD AN ENTRY HERE WITH EVERY CHANGE TO THE APP, newest date first.
// Entries up to 4 December 2026 were written from the project's history.

import type { DocData } from "./types";

export const CHANGE_TYPES = ["New", "Improved", "Fixed"] as const;
export type ChangeType = (typeof CHANGE_TYPES)[number];

export type Change = { type: ChangeType; area: string; text: string };
export type Release = { /** yyyy-mm-dd */ date: string; title: string; changes: Change[] };

const New = (area: string, text: string): Change => ({ type: "New", area, text });
const Improved = (area: string, text: string): Change => ({ type: "Improved", area, text });
const Fixed = (area: string, text: string): Change => ({ type: "Fixed", area, text });

export const RELEASES: Release[] = [
  {
    date: "2026-12-13",
    title: "Reports & Analytics, Live Sync, Logout for Super Users and City wise Summary",
    changes: [
      New("Reports", "Reports & Analytics tab for Super Users and Admins: period, salesmen, city, area, Visit Status and Outcome filters with live figures and a written summary."),
      New("Reports", "PDF reports with a popup to choose parts (summary, salesman performance, city and area, visit log), elements, colour scheme and page layout."),
      New("Reports", "Every PDF report gets a number (RPT-year/month-user code-running number), used as the file name and printed on the cover and each footer; Report history lists them with Make again."),
      Improved("Reports", "Shop tables also offers Do not Add this, which leaves both shop tables out of the screen and the report."),
      Improved("Access", "All Login Records switches are in one Login Records button beside each user, instead of being split between Access and a separate button."),
      Improved("Settings", "With view-only access off, a user sees no User Management section instead of a message."),
      Improved("Access", "The Live Sync dot colour information is a colour-coded table: dot, you, other users and reason."),
      New("Access", "Live Sync switch in User Management: Super Users turn syncing off for chosen users, who keep working offline. On for everyone by default."),
      New("Access", "The dot beside your name also shows the Live Sync state (yellow, lined green, blue), with an i button explaining the colours."),
      Improved("Storage", "App data saved on a device may now grow to 500 MB (was 50 MB)."),
      New("Visits", "New Visit: Retailer, Purpose and Outcome are compulsory, and a message names anything missing. The visit date always holds a day, returning to today if cleared."),
      Improved("Visits", "The Not Visited, No Update and No Purpose visit statuses are removed, including from Statuses Visibility."),
      Improved("Home", "The first screen is called Home everywhere, including under the app name."),
      Improved("Reports", "Cities, Areas, Visit Status and Outcome lists offer only what the chosen salesmen recorded in the chosen dates."),
      Improved("Reports", "Every report list has All and Uncheck All in place of Clear; Do not Add this leaves a field out of the report."),
      New("Reports", "Separate Visited shops and Not visited shops tables, on screen, in the report options and in the PDF, with a Shop tables choice."),
      Fixed("Reports", "Salesmen table counts every shop of each salesman as Visited or Not visited, including salesmen with no visit, instead of counting only entries marked Not Visited."),
      New("Access", "The owner account switches the Reports & Analytics tab and PDF creation on for each Super User and Admin; both are off by default."),
      New("Access", "Logout is available beside the other Super User, and Logout all now signs that account out too. The owner account is never signed out by another user."),
      Improved("Home", "The Summary under City wise Analysis is closed until you tap it."),
    ],
  },
  {
    date: "2026-12-12",
    title: "Login Records access and accurate report bars",
    changes: [
      Fixed("Home", "Visit Status and Outcome bars are now measured against all visits counted, not against the largest part, and update when the period or salesmen change."),
      Improved("Home", "Each bar shows its count out of the total beside its percentage."),
      New("Access", "The owner account can switch the Login Records tab on or off for the other Super User."),
      New("Access", "The owner account decides whether the other Super User may see the owner account's own login records."),
    ],
  },
  {
    date: "2026-12-11",
    title: "Shop change flags, area search and Build & Version",
    changes: [
      Fixed("Visits", "New Visit finds shops without a saved area by the area written on their visits, and by salesman."),
      Improved("Visits", "An area typed for a shop that has none is now saved on the shop."),
      New("Team", "New, Newly assigned, Updated and New area flags, each cleared when you acknowledge it."),
      New("Team", "Show filter: needs acknowledgement, newly added, edited, newly assigned, new area, unassigned, missing area."),
      Improved("Settings", "Recent Visits Window, Security and Danger zone start closed."),
      New("Settings", "Build & Version section with version, build, serial number and release history."),
      New("Documents", "Build, Version & Serialization document."),
      Improved("Access", "Documents and Build & Version are shown only to the first Super User, who switches them on for others, the other Super User included."),
    ],
  },
  {
    date: "2026-12-08",
    title: "One date range on Home, Other Reasons and Statuses Visibility",
    changes: [
      New("Access", "Statuses Visibility also covers Dashboard Cards, and can apply to you, to chosen users or to all users."),
      Improved("Access", "Custom profiles opens in a wider window with permissions in columns."),
      Improved("Visits", "Other is now shown as Other Reasons in Purpose and Outcome; Visit Status counts it together with time-off entries."),
      New("Visits", "Choosing New connect asks you to confirm, with an Add Retailer button."),
      New("Access", "Statuses Visibility: a Super User chooses which Visit Status and Outcome parts Home shows to all users."),
      Improved("Home", "All cards, reports and Recent visits count the chosen date range and salesmen."),
      Improved("Home", "Each user gets back their last chosen range and salesmen after signing out."),
      Improved("Reports", "Visit Status is split by the Purpose choices of New Visit; Complaints and Recovery cards match it."),
    ],
  },
  {
    date: "2026-12-06",
    title: "Documents, menus, Login Records, backup, safer reports and report popups",
    changes: [
      New("Reports", "Tap a Visit Status tile, Outcome tile or city to see the visits behind its count."),
      Improved("Reports", "Visit Status and Outcome tiles fill their half; a tile appears only when its part has visits."),
      Improved("Reports", "Success rate and Satisfaction level are counted separately, each out of all visits in the chosen period and salesmen, on the cards and in Outcome."),
      Improved("Reports", "City wise Analysis lists only cities marked on the visits counted, so each user sees their own cities."),
      New("Reports", "Compact collapsible Summary under City wise Analysis: Assigned Cities, No City Marked, Unassigned Shops."),
      Improved("Settings", "Recent Visits Window (renamed), Security and Danger zone can be folded open and shut."),
      Improved("Access", "User Management names for the report, Recent Visits Window, Security and Danger zone switches now say where they act."),
      Improved("Documents", "User Guide, User Manual, Troubleshooting chart and Change Log brought up to date."),
      New("Documents", "User Manual and all-time Change Log added; troubleshooting chart and User Guide updated."),
      New("Documents", "Download PDF for every document, and all of them in one file."),
      New("Access", "Documents are for Super Users unless allowed, one document at a time."),
      New("Security", "Backup, Restore and the final Import step ask a Super User PIN."),
      New("Menu", "Phone bar with four tabs and More; side panel on tablets and computers; Menu size choice."),
      New("Login Records", "New tab showing logins and duration, opened with your own PIN."),
      New("Top bar", "A dot beside your name: green while internet data is working, red while it is not."),
      Improved("Top bar", "Your name sits with the signed-in list and sign out, in two short rows on phones."),
      Fixed("Offline", "The app now saves a copy of itself on the device, so it can open without internet."),
      New("Backup", "Backup & Restore for settings and for data."),
      New("Users", "Super Users can log users out remotely, one by one or all together."),
      New("Retailers", "Added by, User, Date added and City filters."),
      New("Retailers", "Import shows the column format first and warns when headings are missing."),
      Improved("Retailers", "Shops numbered under each salesman."),
      Improved("Home", "Cities / Areas card opens a list of the names."),
      Improved("Settings", "Sections reordered; View & Text Size moved inside Appearance."),
      Improved("Users", "User Management is signed out until a PIN is entered."),
      Improved("Home", "New Visit button on Home; success rate and satisfaction level shown as percentages."),
      Improved("Lists", "Retailers and Salesmen lined up in columns; menu names shown on all screen widths."),
      Improved("Visits", "The chosen period is remembered."),
      Fixed("Reports", "City names counted consistently and totals add up; the period and salesmen counted are shown."),
      Fixed("Sync", "Changes from two devices are combined instead of one replacing the other; deleted users are signed out."),
      Fixed("Retailers", "Removing a duplicate shop keeps its visits; deleting a shop with visits warns first."),
      Fixed("Access", "Switches for summary cards, reports, Adjust View, Export CSV, shops, salesmen and products now take effect."),
      Fixed("Access", "Delete shop and Assign salesman are now respected in each shop's row."),
      Improved("Access", "Switches that controlled nothing were removed from User Management."),
    ],
  },
  {
    date: "2026-12-05",
    title: "Dashboard count correction",
    changes: [Fixed("Home", "Dashboard counts brought into step with the data.")],
  },
  {
    date: "2026-12-04",
    title: "Planner redesign, display settings and bigger storage",
    changes: [
      New("Settings", "App view, font and text size for everyone; system monitor for Super Users."),
      New("Users", "Signed-in user count with names for Super Users, and for Admins unless turned off."),
      New("Planner", "\"Add shops\" and \"Remove shops\" for saved days."),
      Improved("Planner", "Redesigned; a planned day opens as its saved plan."),
      Improved("Home", "Cities and Areas merged into one card; selected-period count; salesman filter on Recent visits."),
      Improved("Visits", "City and Area shown and recorded; latest purpose and outcome on shop cards."),
      Improved("Storage", "Large data kept with a 50 MB allowance; screens update in place after sync."),
      Improved("Users", "\"Access level control\" renamed User Management."),
      Fixed("General", "The Back button stays inside the app; the signed-in user is restored on reopening."),
    ],
  },
  {
    date: "2026-12-03",
    title: "Visit permissions and salesman names",
    changes: [
      Fixed("Access", "Recording and deleting visits follow the user's permissions."),
      Fixed("Visits", "The salesman filter is kept when changing tabs."),
      Improved("Visits", "Salesman names shown on recent visits and shop summaries."),
    ],
  },
  {
    date: "2026-12-01",
    title: "Sorting users",
    changes: [New("Users", "Sort users by role, A to Z or a manual order.")],
  },
  {
    date: "2026-11-13",
    title: "Visits coverage, custom profiles and Pakistan time",
    changes: [
      New("Visits", "Coverage view with shops, visited, not visited and percentage; Shops and History views."),
      New("Visits", "Quick periods and a salesmen button with Check all and Uncheck all."),
      New("Users", "Custom access level profiles."),
      Improved("General", "All dates and times use Pakistan time."),
      Improved("Sign-in", "PIN digits are hidden."),
    ],
  },
  {
    date: "2026-11-09",
    title: "Visit filters",
    changes: [
      New("Visits", "Date range filter, grouping by city or number of visits, and visit dates for each shop."),
      New("Planner", "Remove several planned shops at once."),
    ],
  },
  {
    date: "2026-10-31",
    title: "Planner calendar tiles",
    changes: [New("Planner", "Calendar and meeting tiles, upcoming meetings, missed visits and extra (additional) visits.")],
  },
  {
    date: "2026-10-30",
    title: "Moving shops between salesmen",
    changes: [New("Retailers", "Shift / Assign selected shops to a salesman.")],
  },
  {
    date: "2026-10-27",
    title: "Visit form and access view",
    changes: [
      Improved("Visits", "Visit form made easier to use."),
      New("Users", "Switch for each user's view-only access details."),
    ],
  },
  {
    date: "2026-10-01",
    title: "New visit form",
    changes: [
      Improved("Visits", "Find the shop by typing and sort the list; a reason is required for Other."),
    ],
  },
  {
    date: "2026-09-22",
    title: "Team tab and duplicate review",
    changes: [
      New("Team", "Retailers and Salesmen as sub tabs of Team."),
      New("Import", "Summary before importing and side-by-side review of duplicate shops."),
      New("Export", "From and To dates when exporting visits."),
      New("Planner", "Missed visits summary and Delete all plans for Super Users."),
      Improved("Salesmen", "Edit a salesman; a new name carries to past visits."),
    ],
  },
  {
    date: "2026-09-20",
    title: "Reports views and bulk delete",
    changes: [
      New("Reports", "Tiles and ranked bars with colour strength, for status, outcome and city."),
      New("Home", "Adjust View panel: cards, salesmen, dates and charts."),
      New("Retailers", "Delete several shops, confirmed with a Super User PIN twice."),
      New("Products", "Add your own lens type and material categories."),
    ],
  },
  {
    date: "2026-09-15",
    title: "Personal themes and signed-in users",
    changes: [
      New("Appearance", "Theme and icon pack for each user."),
      New("Users", "Signed-in count on the top bar; read-only view of your own access, protected by PIN."),
      Improved("Sign-in", "New tagline and emblem."),
    ],
  },
  {
    date: "2026-09-13",
    title: "History grouping, export columns and plan completion",
    changes: [
      New("Visits", "Group the history by city, date, salesman or outcome."),
      New("Export", "Choose the columns of the CSV file."),
      New("Planner", "Mark planned shops done or missed."),
      New("Appearance", "Light and dark theme groups, more themes and icon packs."),
      Fixed("Planner", "The calendar fills its space on phones and computers."),
    ],
  },
  {
    date: "2026-09-12",
    title: "Redesign, Planner and Products",
    changes: [
      New("Planner", "New tab to plan visits on a calendar."),
      New("Products", "New lens product catalogue."),
      New("Home", "More summary cards with comparisons; reports moved onto Home."),
      New("Sign-in", "Sign in with email; PIN reset requests to a Super User; Keep me logged in for a chosen time."),
      Improved("Design", "New sign-in screen, font and colour themes; lists made clearer."),
      Improved("Visits", "Area recorded with each visit."),
    ],
  },
  {
    date: "2026-09-06",
    title: "Phones and sign-in screen",
    changes: [Improved("Design", "Screens fit phones better; sign-in screen redesigned.")],
  },
  {
    date: "2026-09-05",
    title: "Visits tab improvements",
    changes: [
      Improved("Visits", "More tools in the Visits tab."),
      Improved("Retailers", "Shops grouped by salesman."),
    ],
  },
  {
    date: "2026-09-04",
    title: "Themes and computer layout",
    changes: [
      New("Appearance", "Theme system and a layout for computers."),
      Improved("Visits", "Visits tab redesigned."),
    ],
  },
  {
    date: "2026-09-03",
    title: "Data management",
    changes: [New("Data", "Tools for managing user data and themes.")],
  },
  {
    date: "2026-09-02",
    title: "User management",
    changes: [New("Users", "User accounts management and themes.")],
  },
  {
    date: "2026-09-01",
    title: "Live sync",
    changes: [New("Sync", "Cloud storage set up to sync between devices.")],
  },
  {
    date: "2026-08-08",
    title: "Installable app",
    changes: [New("General", "The app can be installed on a phone, with live sync.")],
  },
  {
    date: "2026-08-06",
    title: "Data scoping",
    changes: [New("Access", "Users limited to their salesmen's data; greeting on Home.")],
  },
  {
    date: "2026-08-05",
    title: "Access levels",
    changes: [New("Access", "Access level control for users.")],
  },
  {
    date: "2026-08-04",
    title: "Settings and filters",
    changes: [
      Improved("Settings", "Settings redesigned with a colour picker."),
      New("Visits", "Filters in the Visits tab."),
    ],
  },
  {
    date: "2026-08-03",
    title: "Automatic visit counting",
    changes: [New("Visits", "Visits are counted automatically.")],
  },
  {
    date: "2026-08-02",
    title: "Visit activities",
    changes: [New("Visits", "Visit activity counters and a required visit reason."), Improved("Design", "Simpler colours.")],
  },
  {
    date: "2026-08-01",
    title: "Colours and retailer list",
    changes: [Improved("Design", "New colour themes; more compact retailer list.")],
  },
  {
    date: "2026-07-27",
    title: "Dropdowns",
    changes: [New("Visits", "Dropdown lists with an Other box."), Improved("Design", "Four-colour theme.")],
  },
  {
    date: "2026-07-26",
    title: "City counts and branding",
    changes: [Improved("Reports", "City counts shown under the names."), Improved("Design", "Navy, gold and orange theme.")],
  },
  {
    date: "2026-07-25",
    title: "City analysis and visit log",
    changes: [New("Reports", "City-wise analysis and retailer counts."), New("Visits", "Visit Log tab.")],
  },
  {
    date: "2026-07-24",
    title: "PIN reset and salesman list",
    changes: [New("Sign-in", "PIN reset by email."), New("Retailers", "Choose a salesman for each shop.")],
  },
  {
    date: "2026-07-23",
    title: "Safer erase",
    changes: [Improved("Settings", "Erasing data is protected."), New("Reports", "Select several salesmen.")],
  },
  {
    date: "2026-07-22",
    title: "First version",
    changes: [New("General", "App started with PIN sign-in, visits, reports and the Salesmen list.")],
  },
];

export const longDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export const countByType = (releases: Release[]) =>
  Object.fromEntries(
    CHANGE_TYPES.map((type) => [type, releases.reduce((n, r) => n + r.changes.filter((c) => c.type === type).length, 0)]),
  ) as Record<ChangeType, number>;

/** Releases with only the changes matching the type and the words typed. Empty ones are left out. */
export function filterReleases(releases: Release[], type: ChangeType | "All", query: string): Release[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return releases
    .map((release) => ({
      ...release,
      changes: release.changes.filter((c) => {
        const text = `${longDate(release.date)} ${release.title} ${c.type} ${c.area} ${c.text}`.toLowerCase();
        return (type === "All" || c.type === type) && words.every((w) => text.includes(w));
      }),
    }))
    .filter((release) => release.changes.length > 0);
}

/** The whole log laid out as a document, for the PDF. */
export function changelogDoc(releases: Release[] = RELEASES): DocData {
  const counts = countByType(releases);
  const total = releases.reduce((n, r) => n + r.changes.length, 0);
  const first = releases[releases.length - 1];
  return {
    id: "changelog",
    title: "Change Log",
    about: "Every change to the app since it was started, newest first.",
    sections: [
      {
        title: "Summary",
        blocks: [
          {
            p: first
              ? `${total} changes on ${releases.length} dates, from ${longDate(first.date)} to ${longDate(releases[0].date)}: ${CHANGE_TYPES.map((t) => `${counts[t]} ${t}`).join(", ")}.`
              : "No changes recorded.",
          },
          { p: "New: something that was not there before. Improved: something that works better. Fixed: something that was wrong." },
        ],
      },
      ...releases.map((release) => ({
        title: `${longDate(release.date)}: ${release.title}`,
        blocks: [
          {
            table: {
              head: ["Type", "Area", "Change"],
              widths: [0.9, 1.1, 4],
              rows: release.changes.map((c) => [c.type, c.area, c.text]),
            },
          },
        ],
      })),
    ],
  };
}
