// Settings › Documents: the troubleshooting chart and the User Guide.
// Keep the wording in step with the screens: button and tab names are written as they appear.

import { useState, type ReactNode } from "react";
import { BookOpen, ChevronDown, FileText, Wrench } from "lucide-react";

type Fix = { problem: string; check: string; fix: string };

const TROUBLESHOOTING: { area: string; rows: Fix[] }[] = [
  {
    area: "Counts and reports",
    rows: [
      { problem: "New visits are missing from Reports", check: "The coloured box above Reports: its period and salesmen.", fix: "Tap \"Include up to today\" or \"Show all salesmen\", or tap Change." },
      { problem: "A summary card and Reports show different numbers", check: "Most cards count this month. Reports count the chosen period.", fix: "Compare with the \"Selected period\" card." },
      { problem: "Visits tab shows few or no visits", check: "The coloured period line and the salesmen button.", fix: "Choose This month, All time or Custom, and tick the salesmen." },
      { problem: "A city is not in City wise Analysis", check: "Only Karachi, Lahore and cities you added have their own bar.", fix: "Tap the city under \"Other cities with visits\", or use Add city." },
      { problem: "One city appears under two spellings", check: "Capitals are matched for you; different spellings are not.", fix: "Team › Retailers: edit the shop and correct its City." },
      { problem: "A visit shows \"Unknown shop\"", check: "That shop was deleted from Retailers.", fix: "The old visit cannot be linked again. Record new visits against the shop that is in the list." },
      { problem: "Many shops counted with no city", check: "The City box of those shops is empty.", fix: "Team › Retailers: edit the shop and enter its City." },
    ],
  },
  {
    area: "Saving and sync",
    rows: [
      { problem: "Another phone does not show my visit", check: "Both devices need internet. Super Users: Settings › Memory & System Monitor › Live sync.", fix: "Keep the app open with internet for a minute. Waiting changes upload by themselves. Do not erase data or uninstall first." },
      { problem: "No internet in the field", check: "The app keeps working and saves on the device.", fix: "Open the app again when internet returns so it can upload." },
      { problem: "\"Could not save on this device\"", check: "Phone storage is full, or the browser is in private mode.", fix: "Free some space, use a normal window, then reopen the app." },
      { problem: "A new feature is not showing", check: "The app may still be running the previous version.", fix: "Close the app fully and open it again (twice if needed)." },
    ],
  },
  {
    area: "Sign-in and access",
    rows: [
      { problem: "Forgot PIN", check: "Sign-in screen.", fix: "Tap \"Forgot your PIN?\". With several users, a Super User sets a new PIN." },
      { problem: "The app returned to the sign-in screen", check: "You signed out, tapped Lock app, or your account was removed.", fix: "Sign in again, or ask a Super User." },
      { problem: "A tab or button is missing", check: "Your access level does not include it.", fix: "Ask a Super User to check Settings › User Management." },
    ],
  },
  {
    area: "Retailers and files",
    rows: [
      { problem: "Import says no rows found", check: "The file (.csv or .xlsx) has a column called Name.", fix: "Use these columns: Name, Owner, City, Area, Phone, Address, Category, Salesman, Notes." },
      { problem: "Duplicate shops after an import", check: "Team › Retailers shows a yellow duplicates notice.", fix: "Tap Review, then Keep both, Replace existing with new, or Delete new copy." },
    ],
  },
];

type Topic = { title: string; steps: ReactNode[] };

const GUIDE: Topic[] = [
  {
    title: "Signing in and moving around",
    steps: [
      "Enter your User ID or email and your 4-digit PIN. Tick \"Keep me logged in\" on your own phone only.",
      "The menu names are Home, Visits, Planner, Team, Products and Settings: at the bottom on phones, at the top on bigger screens. You see the tabs your access allows.",
      "The phone's Back button closes the open window, then goes to the earlier tab. To sign out, tap the sign-out icon at the top.",
    ],
  },
  {
    title: "Record a visit",
    steps: [
      "Tap \"New Visit\" on Home, \"New visit\" on Visits, or the record button beside a shop.",
      "Choose the date, shop and salesman. Check City and Area, then choose Purpose and Outcome.",
      "Add notes if useful and tap Save visit. A shop must already be in Team › Retailers.",
    ],
  },
  {
    title: "Home: cards and reports",
    steps: [
      "Cards show today, this week, this month and more. Tap a card to see the visits behind it.",
      "Success rate = Successful + Satisfactory outcomes, out of visits made this month. Satisfaction level = Satisfactory outcomes only.",
      "Adjust View chooses cards, their order, salesmen, the report period and chart style.",
      "The coloured box above Reports always shows which period and salesmen are counted.",
      "Visit Status, Outcome and City wise Analysis count that period. Recent visits lists the latest ones.",
    ],
  },
  {
    title: "Visits tab",
    steps: [
      "Choose Today, This week, This month, All time or Custom. Your choice stays until you change it.",
      "The salesmen button limits whose shops and visits are shown.",
      "Shops lists each shop with its visit count. History lists every visit; search, sort, group or export it.",
    ],
  },
  {
    title: "Planner",
    steps: [
      "Choose a salesman, then a day in the calendar.",
      "Tap Add shops to plan that day, then Done.",
      "Mark each shop visited, or Mark missed. \"Next 5 planned meetings\" shows what is coming.",
    ],
  },
  {
    title: "Team: Retailers and Salesmen",
    steps: [
      "Retailers: Add one shop, or Import many from Excel or CSV. Search or filter by salesman.",
      "Change a shop's salesman in its row. Use the pencil to edit and the bin to delete.",
      "Deleting a shop that has visits leaves them as \"Unknown shop\". The app warns you first.",
      "Super Users can use Select to move or delete several shops at once; deleting needs the PIN twice.",
      "Salesmen shows each one's shops, visits this month, success rate and satisfaction level.",
    ],
  },
  {
    title: "Products",
    steps: [
      "Add a product with its lens type, material, coating, price and stock.",
      "Search by name, brand, SKU, material or coating, or filter by lens type.",
    ],
  },
  {
    title: "Settings",
    steps: [
      "User Management: users, access levels and who may see what.",
      "View & Text Size: your own layout and letter size on this device.",
      "Memory & System Monitor (Super Users): storage, cloud and live sync status.",
      "Appearance, Recent visits window and Security: colours, the Recent visits list, your PIN and Lock app.",
      "Danger zone: Erase all data clears this device. Be sure everything has uploaded first.",
    ],
  },
  {
    title: "Offline use and installing",
    steps: [
      "Install the app from the browser menu with \"Add to Home screen\" or \"Install app\".",
      "Without internet you can keep recording. Changes upload when you are back online.",
      "All dates and times are Pakistan time (PKT).",
    ],
  },
];

function Fold({ title, hint, icon, children, className = "" }: { title: string; hint?: string; icon?: ReactNode; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={className}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-9 w-full items-center gap-2 text-left">
        {icon}
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{title}</span>
          {hint && <span className="block text-[0.6875rem] text-muted-foreground">{hint}</span>}
        </span>
        <ChevronDown className={`ml-auto h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="mt-2">{children}</div>}
    </div>
  );
}

const ROW = "grid grid-cols-1 gap-x-3 gap-y-0.5 px-3 py-2 text-xs md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1.5fr)]";

function TroubleshootingChart() {
  return (
    <div className="overflow-hidden rounded-xl border">
      <div className={`${ROW} hidden border-b bg-muted/40 font-medium text-muted-foreground md:grid`}>
        <span>Problem</span>
        <span>Check</span>
        <span>What to do</span>
      </div>
      {TROUBLESHOOTING.map((group) => (
        <section key={group.area} className="border-b last:border-b-0">
          <h4 className="bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary">{group.area}</h4>
          <ul className="divide-y">
            {group.rows.map((row) => (
              <li key={row.problem} className={ROW}>
                <span className="font-semibold">{row.problem}</span>
                <span className="text-muted-foreground"><b className="md:hidden">Check: </b>{row.check}</span>
                <span><b className="md:hidden">Do: </b>{row.fix}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function UserGuide() {
  return (
    <div className="divide-y rounded-xl border">
      {GUIDE.map((topic, i) => (
        <Fold key={topic.title} title={`${i + 1}. ${topic.title}`} className="px-3 py-1">
          <ul className="list-disc space-y-1 pb-2 pl-5 text-xs leading-relaxed">
            {topic.steps.map((step, n) => <li key={n}>{step}</li>)}
          </ul>
        </Fold>
      ))}
    </div>
  );
}

export function Documents() {
  return (
    <section className="rounded-2xl border bg-card p-4">
      <Fold title="Documents" hint="Troubleshooting chart and User Guide" icon={<FileText className="h-4 w-4 shrink-0 text-muted-foreground" />}>
        <div className="space-y-2">
          <Fold title="Troubleshooting chart" icon={<Wrench className="h-4 w-4 shrink-0 text-muted-foreground" />} className="rounded-xl border px-3 py-1.5">
            <TroubleshootingChart />
          </Fold>
          <Fold title="User Guide" icon={<BookOpen className="h-4 w-4 shrink-0 text-muted-foreground" />} className="rounded-xl border px-3 py-1.5">
            <UserGuide />
          </Fold>
        </div>
      </Fold>
    </section>
  );
}
