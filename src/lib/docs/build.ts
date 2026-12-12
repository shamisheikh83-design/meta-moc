// Build, Version & Serialization: how the app is numbered, built, released and what it is made of.

import { versionHistory } from "../build-info";
import { longDate } from "./changelog";
import type { DocData, DocSection } from "./types";

const part = (title: string, ...blocks: DocSection["blocks"]): DocSection => ({ title, blocks });
const table = (head: string[], rows: string[][], widths?: number[]) => ({ table: { head, rows, widths } });

export function buildDoc(): DocData {
  const history = versionHistory();
  const now = history[0];
  return {
    id: "build",
    title: "Build, Version & Serialization",
    about: "How Meta Opti Connect is numbered, built and released, and what it is made of.",
    sections: [
      part(
        "Part 1: Version numbers",
        { p: `Current: version ${now.version}, build ${now.build}, released ${longDate(now.date)}.` },
        table(["Number", "Meaning"], [
          ["Version 1.N", "1 is the generation of the app. N goes up by one for each dated release in the Change Log, from 1.0 for the first."],
          ["Build", "The total number of changes recorded up to that release, so it only ever goes up."],
          ["Built on / Source commit", "Written into the app when it is built: the moment of the build and the code revision. The commit shows Not recorded if the build service does not provide it."],
        ], [1, 3]),
        { note: "Numbers come from the Change Log. A change that is not written there does not appear in the version history." },
      ),
      part(
        "Part 2: Serialization",
        { p: `Release serial: MOC-<version>-B<build>-<date>. Current: ${now.serial}.` },
        table(["Item", "How it is identified"], [
          ["Release", "The release serial above."],
          ["Device", "A random device ID made on first sync, shown in Settings › Build & Version. It is not a hardware serial number."],
          ["Shops, visits, salesmen, users", "Each record gets its own ID when made: random letters followed by the creation time."],
          ["Backup files", "Named MetaOptiConnect-...; each holds the app name, kind (settings or data), format version 1 and the time made."],
          ["Reports", "Each PDF report gets a number RPT-<year><month>-<two letters from the creator's name>-<running number>, such as RPT-202612-EA-017. The running number restarts each month for each two-letter code. The number is the file name and is printed on the cover and in every page footer."],
          ["Shop history", "Each shop keeps when it was added, edited or moved to another salesman, and by whom."],
        ], [1, 3]),
      ),
      part(
        "Part 3: Software modules",
        table(["Module", "What it does"], [
          ["Home", "Summary cards, Visit Status, Outcome, City wise Analysis, Recent visits."],
          ["Visits", "Coverage of shops and visit history, with CSV export."],
          ["Planner", "Day by day visit plans."],
          ["Team", "Retailers (with new and edited flags, import, duplicates) and Salesmen."],
          ["Products", "Lens product list."],
          ["Reports & Analytics", "Filters, live figures and PDF reports (Super Users and Admins, owner-controlled)."],
          ["Login Records", "Sign-ins and time spent."],
          ["User Management", "Users, levels, custom profiles, Statuses Visibility."],
          ["Settings", "Appearance, security, backup and restore, documents, build and version."],
          ["Sync and offline", "Saves on the device first, shares through the cloud, opens without internet."],
        ], [1, 3]),
      ),
      part(
        "Part 4: Tools and technology",
        table(["Tool", "Used for"], [
          ["TypeScript and React 19", "The app's code and screens."],
          ["TanStack Start and Router", "App framework, server rendering and pages."],
          ["Vite 8 and Nitro", "Development server and building."],
          ["Tailwind CSS 4, Radix UI, shadcn/ui, Lucide", "Styling, controls and icons."],
          ["IndexedDB and local storage", "Data kept on the device."],
          ["Supabase", "Cloud copy and live sync between devices."],
          ["vite-plugin-pwa (Workbox)", "Installing the app and offline use."],
          ["xlsx", "Reading Excel and CSV imports."],
          ["Built-in PDF writer", "Documents and Reports & Analytics PDFs, made on the device with no extra library."],
          ["Sonner, date-fns, react-day-picker", "Messages, dates and calendar."],
          ["Git, GitHub and Lovable", "Code history, storage and publishing."],
        ], [1.4, 2.6]),
      ),
      part(
        "Part 5: Building and releasing",
        {
          steps: [
            "Make the change and add it to the Change Log (src/lib/docs/changelog.ts) under today's date.",
            "Update the documents that describe the changed screen.",
            "Check types and lint, then try the change in a local copy with cloud sync off.",
            "Commit and push to the main branch.",
            "Publish in Lovable. This builds the app and stamps the build time and commit.",
            "Users close the app fully and open it again to receive the new version.",
          ],
        },
      ),
      part(
        "Part 6: Possible future modules and tools",
        { note: "Ideas only. None of these is in the app." },
        table(["Idea", "What it would add"], [
          ["Orders and invoices", "Order booking with products, quantities and totals."],
          ["Recovery ledger", "Amounts due and collected per shop."],
          ["Location check-in", "Map position recorded with a visit."],
          ["Targets", "Monthly targets per salesman with progress."],
          ["Scheduled reports", "Reports made and shared automatically each week or month."],
          ["Notifications", "Reminders for planned visits and unacknowledged changes."],
          ["Server-side sign-in", "Accounts and permissions checked by the server, not only on the device."],
          ["Automated tests and error monitoring", "Catch faults before and after publishing."],
        ], [1, 3]),
      ),
      part(
        "Part 7: Version history",
        table(
          ["Version", "Build", "Date", "Release"],
          history.map((r) => [r.version, String(r.build), longDate(r.date), r.title]),
          [0.7, 0.7, 1.4, 3.2],
        ),
      ),
    ],
  };
}
