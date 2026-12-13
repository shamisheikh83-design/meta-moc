import { statusLabel } from "../report-counts";
// User Manual: every screen, button and rule in full.
// The access table at the end is built from the app's own permission list and level defaults.

import { PERMISSION_CATALOG, ROLE_DEFAULTS, ROLES } from "../optivisit-access";
import { OUTCOMES, SHOP_CATEGORIES, VISIT_PURPOSES } from "../optivisit-store";
import type { DocData, DocSection } from "./types";

const chapter = (title: string, ...blocks: DocSection["blocks"]): DocSection => ({ title, blocks });

/** The level named "Super Admin" in the app is what screens and messages call a Super User. */
const levelName = (role: string) => (role === "Super Admin" ? "Super User" : role);

const accessSection = (): DocSection => ({
  title: "Appendix: what each level can do at first",
  blocks: [
    {
      p: "Where each level starts. A Super User can change any switch for one user, or build a custom profile. Super Users have everything, except that Documents, Build & Version and Reports & Analytics belong to the first Super User, who switches them on for others (the Super User column below shows that first account). Everyone can open Settings, and only Super Users manage users.",
    },
    ...PERMISSION_CATALOG.flatMap((group) => [
      { p: group.label },
      {
        table: {
          head: ["Item", ...ROLES.map(levelName)],
          widths: [3.2, 1, 1, 1, 1, 1],
          rows: group.items.map((item) => [
            item.label,
            ...ROLES.map((role) => (role === "Super Admin" || ROLE_DEFAULTS[role].includes(item.id) ? "Yes" : "-")),
          ]),
        },
      },
    ]),
  ],
});

export function manual(): DocData {
  return {
    id: "manual",
    title: "User Manual",
    about: "The complete manual: every screen, button and rule.",
    sections: [
      chapter(
        "1. About Meta Opti Connect",
        { p: "Meta Opti Connect is a field visit management system for salesmen who call on opticians. It records visits, keeps the shop and salesman lists, plans visits ahead, keeps a lens product list and shows reports." },
        {
          table: {
            head: ["Word", "Meaning"],
            widths: [1, 3],
            rows: [
              ["Retailer / shop", "An optician's shop that is visited."],
              ["Salesman", "The person who visits shops. Each shop can be assigned to one salesman."],
              ["User", "A person who signs in to the app with a User ID and a 4-digit PIN. A user can be linked to one or more salesmen."],
              ["Level", "What a user may open and do: Super User, Admin, Agent, Member, Guest, or a custom profile."],
              ["Visit", "One recorded call on a shop, with date, purpose, outcome and notes."],
              ["PKT", "Pakistan time (GMT+5). Every date and time in the app uses it, whatever the phone is set to."],
            ],
          },
        },
        { p: "The app works on phones, tablets and computers, keeps working without internet, and shares changes between devices when internet is available." },
      ),
      chapter(
        "2. Installing and first-time setup",
        { p: "Installing the app" },
        {
          steps: [
            "Open the app's web address in the phone's or computer's browser.",
            "Open the browser menu and choose \"Add to Home screen\" or \"Install app\".",
            "Start it from its own icon (the gold glasses frame).",
          ],
        },
        { p: "A brand new app with no PIN yet" },
        {
          steps: [
            "Enter a recovery email. It is used only to help reset the PIN.",
            "Create a 4-digit PIN and confirm it.",
            "Open Settings › User Management and create the first Super User: name, User ID and PIN.",
            "Add salesmen in Team › Salesmen, then shops in Team › Retailers, then the other users.",
          ],
        },
        { note: "Until the first user account is created, whoever knows the device PIN has full access. Create the Super User early." },
      ),
      chapter(
        "3. Signing in and out",
        {
          list: [
            "Sign in with your User ID or email and your 4-digit PIN.",
            "Without \"Keep me logged in\", the sign-in lasts up to 12 hours on that device.",
            "With \"Keep me logged in\", choose 1, 3, 7 or 30 days, or Always. Use it on your own phone only.",
            "Sign out with the sign-out icon at the top, or Settings › Security › Lock app.",
            "A Super User can sign you out from another device. The app then loads its latest version and asks you to sign in again.",
            "The phone's Back button closes the open window first, then returns to the earlier tab. It does not leave the app.",
          ],
        },
        { p: "Forgot your PIN" },
        {
          list: [
            "With user accounts: tap \"Forgot your PIN?\", enter your User ID or email and tap Send request. A Super User confirms it is you and sets a new PIN.",
            "Without user accounts: your mail app opens a message to the recovery email holding a reset code. Send it, then type the code (it lasts 30 minutes) and choose a new PIN.",
          ],
        },
      ),
      chapter(
        "4. Finding your way",
        {
          table: {
            head: ["Menu item", "What it holds"],
            widths: [1, 3],
            rows: [
              ["Home", "Summary cards, reports and recent visits."],
              ["Visits", "Coverage of shops and the history of every visit."],
              ["Planner", "Plan which shops to visit on which day."],
              ["Team", "Retailers (shops) and Salesmen."],
              ["Products", "The lens product list."],
              ["Reports & Analytics", "Visit reports and PDF export (Super Users and Admins, when switched on)."],
              ["Login Records", "Who signed in, when and for how long."],
              ["Settings", "Users, appearance, security, backup and documents."],
            ],
          },
        },
        {
          list: [
            "Phones: a bar along the bottom holds the first four tabs you may open, and More holds the rest.",
            "Tablets and computers: a side panel on the left. The arrow at its top switches between names and icons only. On screens narrower than 1280 pixels it starts with icons only.",
            "Top bar: app name and current tab on the left. On the right: your connection dot, your name, the signed-in list (if you may see it) and sign out. Phones show your name above the two buttons.",
            "The dot beside your name shows your internet connection and Live Sync; the table below explains each colour.",
            "Super Users (and Admins, unless a Super User turns it off) also see the number of users signed in. Tap it to see who.",
          ],
        },
        {
          table: {
            head: ["Dot", "You", "Other users", "Reason"],
            widths: [1.2, 0.6, 1, 3.4],
            rows: [
              ["Green", "On", "On", "Everything syncs live and the internet is working."],
              ["Lined green", "On", "Some off", "You sync; one or more other users are working offline."],
              ["Blue", "Off", "On", "Switched off for you: your work stays on this device until it is on again."],
              ["Yellow", "Off", "All off", "Switched off for every user, you included."],
              ["Red", "On", "Any", "No internet on this device: work is saved here and uploads later."],
            ],
          },
        },
        { note: "You only see the tabs and buttons your access level allows." },
      ),
      chapter(
        "5. Home",
        { p: "Home greets you, offers New Visit and Adjust View, and shows summary cards. Every card, report and the Recent visits list count the date range and salesmen chosen in Adjust View. Trend arrows compare with the period just before; Today, This week and This month show them only while the period reaches today. Tap a card to open the list behind it." },
        {
          table: {
            head: ["Card", "What it counts"],
            widths: [1.1, 2.9],
            rows: [
              ["Visits today", "Visits dated today, if today is inside the period."],
              ["This week", "Visits of the last 7 days that fall inside the period."],
              ["This month", "Visits of this month that fall inside the period."],
              ["Selected period", "All visits in the chosen period."],
              ["Cities / Areas", "Different cities and areas visited in the period."],
              ["Retailers", "Shops of the chosen salesmen (all shops when none is chosen), and how many were visited in the period."],
              ["Recovery visits", "Visits in the period with the Recovery purpose."],
              ["Complaints", "Visits in the period with the Complaint purpose. Fewer is better."],
              ["Needs attention", "Shops not visited during the period."],
              ["Success rate", "Successful outcomes only, out of all visits in the selected salesmen and date range, compared with the period before it."],
              ["Satisfaction level", "Satisfactory outcomes only, out of the same visits."],
              ["Not Met / Visit Again", "Visits in the period with the outcome Not Met."],
            ],
          },
        },
        { p: "Adjust View" },
        {
          list: [
            "Cards: show all, or only the cards you tick (cards a Super User has hidden from you are not offered). Reposition Cards changes their order: drag a name or use the arrow keys.",
            "Salesmen: count everyone together, or only the salesmen you pick.",
            "Date Range: From and To for the whole Home screen, at most one year.",
            "Charts: show Tiles, Bars or both, and set the strength of the colours.",
            "These choices are remembered for each user on the device, also after signing out.",
          ],
        },
        { p: "Reports & Analysis" },
        {
          list: [
            "The coloured box shows the period and salesmen counted. Change, Include up to today and Show all salesmen adjust them.",
            `Visit Status splits entries by the Purpose chosen in New Visit (${VISIT_PURPOSES.map(statusLabel).join(", ")}; Other Reasons also holds time-off entries). A Super User can hide parts of Visit Status and Outcome, for everyone or chosen users, with Statuses Visibility in User Management. Each entry is counted once. A tile appears only when its part has at least one visit; the bars beside it list every part, including those at 0. Each bar shows its count out of all visits counted (a full bar means every visit), and the figures update at once when the period or salesmen change.`,
            "Outcome splits the visits by what came of them, each as a percentage of all visits counted, and its bar is drawn on the same basis. Successful and Satisfactory are separate outcomes.",
            "Tap any Visit Status tile, Outcome tile or city to see the visits behind its count: shop, city and area, date, salesman, visit type and outcome. The list follows the period and salesmen counted.",
            "City wise Analysis lists only the cities marked on the visits of the chosen period and salesmen, so each user sees their own cities. For each it shows shops visited once, visited more than once, and not visited.",
            "Summary (collapsible and closed until you tap it, at the bottom of City wise Analysis) splits the visits into Assigned Cities, No City Marked and Unassigned Shops (the shop is no longer in the list), and the retailers into Assigned Cities and No City Marked.",
            "Export CSV saves the visits to a spreadsheet file: choose the dates and the columns.",
          ],
        },
        { p: "Recent visits lists the latest visits of the chosen period and salesmen: the last days of the period (counted back from its end, or from today if earlier). Select Salesmen narrows it further, and Show more brings the next ones. Settings decides how many days and visits it holds." },
      ),
      chapter(
        "6. Recording a visit",
        { p: "Tap New Visit on Home, New visit on Visits, or the record button beside a shop." },
        {
          table: {
            head: ["Box", "What to enter"],
            widths: [1, 3],
            rows: [
              ["Visit date", "Today is filled in. Change it if the visit was on another day. The field cannot stay empty: if cleared, it shows today again, and the visit takes the day it is saved."],
              ["Retailer", "Type to search by shop, owner, city, area, address, phone or salesman. A shop with no area of its own is also found by the area written on its past visits. Sort A to Z or area wise."],
              ["Salesman", "Filled in from the shop's assigned salesman."],
              ["City and Area", "Filled in from the shop. Change them if the visit was elsewhere. If the shop has no area, the one you save here is added to the shop (when you may edit retailers)."],
              ["Purpose", `${VISIT_PURPOSES.map(statusLabel).join(", ")}. With Other Reasons, write the purpose. Choosing New connect asks you to confirm, with an Add Retailer button that opens Team, Retailers.`],
              ["Outcome", `${OUTCOMES.map(statusLabel).join(", ")}. With Other Reasons, write the reason.`],
              ["Notes", "Anything worth remembering."],
            ],
          },
        },
        { p: "Retailer, Purpose and Outcome are compulsory (marked *). If one is missing, a message names what to fill and the visit is not saved. Tap Save visit. It is saved on the device at once and uploaded when there is internet. Visit Status counts the visit under its Purpose; a typed purpose containing \"recovery\" or \"complaint\" counts as Recovery or Complaint." },
        { p: "New connect" },
        {
          list: [
            "Choosing New connect under Purpose opens the question \"Is this really a New Connect?\".",
            "Cancel closes the question and keeps New connect selected.",
            "Add Retailer closes the visit form (what was typed is not kept) and opens Team › Retailers, where you tap Add. The button shows only if your access includes Retailers.",
          ],
        },
        { note: "A shop must already be in Team › Retailers before a visit can be recorded for it." },
      ),
      chapter(
        "7. Visits tab",
        {
          list: [
            "Period: Today, This week, This month, All time or Custom (From and To). The tab opens on your last choice.",
            "Salesmen button: pick whose shops and visits to show, with Check all and Uncheck all.",
            "Summary numbers: shops, visited, not visited and coverage percent.",
            "Shops view: each shop with its visit count and last visit. Search, sort, filter by number of visits, and group as a list, by city or by number of visits. Tap a shop's count to see the visit dates.",
            "History view: every visit. Search, sort (newest, oldest, shop, salesman), group (by day, city, salesman, outcome or none), export to CSV, and delete if you are allowed.",
          ],
        },
      ),
      chapter(
        "8. Planner",
        {
          steps: [
            "Choose the salesman (if you are linked to more than one).",
            "Pick a day in the calendar. Years 2026 to 2040 can be chosen.",
            "Tick the shops to visit. Changes save as you go. On a saved day use Add shops or Remove shops.",
            "Tap the circle when a shop has been visited.",
          ],
        },
        {
          list: [
            "Calendar colours: Planned, All visited, Some missed.",
            "If a shop is already planned within 7 days of the date, a window warns you. Cancel, Ignore (add it normally) or Add Additional (an extra visit).",
            "Past days cannot be planned. A planned shop not visited can be marked missed or removed.",
            "\"Next 5 planned meetings\" lists what is coming; missed visits are summarised by date.",
            "Only a Super User can use Delete all plans, with a PIN.",
          ],
        },
      ),
      chapter(
        "9. Team: Retailers",
        { p: "Shops are grouped by salesman and numbered from 1 in each group. Tap a salesman to open or close the group." },
        {
          table: {
            head: ["Action", "How"],
            widths: [1.1, 2.9],
            rows: [
              ["Add one shop", `Tap Add. Shop name is required; also owner, city, area, category (${SHOP_CATEGORIES.join(", ")}), salesman, address and notes.`],
              ["Edit or delete", "Use the pencil or the bin in the shop's row. A shop with visits warns you: they stay as \"Unknown shop\"."],
              ["Change salesman", "Pick the salesman in the shop's row."],
              ["Search and filter", "Search by name, city, area, owner or address, or filter by salesman."],
              ["Show", "All shops, Needs my acknowledgement, Newly added, Edited, Newly assigned, New area, Unassigned or Missing area."],
              ["Added by, User, Date added, City", "Lists that work together. Clear filters shows all. Added by and User are shown to Admins and Super Users."],
              ["Select several", "Tap Select, tick shops or whole groups, then Shift / Assign to move them to a salesman, or Delete (Super User PIN twice)."],
            ],
          },
        },
        { p: "New and changed shops" },
        {
          list: [
            "A flag beside the shop's name shows what you have not seen yet: New (added), Newly assigned (moved to another salesman) or Updated (details edited). New area marks an area no shop had used before.",
            "Tap the flag to see who changed what and when, then tap Acknowledge. The flag then goes for you only; other users acknowledge for themselves.",
            "Acknowledge all shown clears every flag in the list as filtered.",
            "The history is kept: Newly added, Edited and Newly assigned under Show still list the shop, with a small clock icon.",
            "Shops added or changed before this feature carry no flag.",
          ],
        },
        { p: "Importing shops from Excel or CSV" },
        {
          steps: [
            "Tap Import. The window shows the column headings with an example. Tap Next.",
            "Choose a .csv or .xlsx file. Headings in the first row: Name, Owner, City, Area, Phone, Address, Category, Salesman, Notes.",
            "If headings are missing, \"Incomplete Import Format\" lists them: Cancel, or Ignore and Import (Name is always needed).",
            "Check the summary: rows, skipped, shops to import, and matches with existing shops. Tap \"Yes, import\".",
            "Enter a Super User PIN. The shops are saved only after the right PIN.",
          ],
        },
        { p: "Duplicates: every row is imported; a shop whose name matches another is flagged. Tap Review to compare them, then Keep both, Replace existing with new, or Delete new copy. Visit history is kept." },
      ),
      chapter(
        "10. Team: Salesmen",
        {
          list: [
            "Add salesman: name, city, region and mobile number. Names must be different from each other.",
            "Each row shows shops, visits this month, success rate and satisfaction level.",
            "Editing a name also carries it to past visits.",
            "Search by name, city, region or mobile.",
          ],
        },
      ),
      chapter(
        "11. Products",
        {
          list: [
            "Add: product name (required), brand, lens type, material, coating, refractive index, power range, base curve, diameter, colour or tint, price (Rs), stock, SKU, supplier, warranty and notes.",
            "Lens type and material lists have Add New Category.",
            "Products are grouped by lens type. Tap a product to see all details, edit or delete it.",
            "Search by name, brand, SKU, material or coating, or filter by lens type.",
            "Agents, Members and Guests see the products they recorded themselves.",
          ],
        },
      ),
      chapter(
        "12. Login Records",
        {
          list: [
            "The tab is off for everyone except Super Users until it is switched on with the Login Records button beside a user in User Management. The owner account's own login records are hidden from everyone else unless the owner account allows it.",
            "Unlock with your own PIN. It locks again when you leave. After several wrong PINs it waits 30 seconds.",
            "Choose From and To dates, a salesman or a user. You get logins, total duration, a summary by user and each login.",
            "A new login is a PIN sign-in, or coming back after more than 15 minutes away. Duration is the time the app was open on screen.",
            "Status shows Active now, Signed out, or Closed without sign-out.",
            "Super Users see everyone. Others see their own logins and those of salesmen linked to them; moving a salesman moves that history. The owner account's own records are hidden from everyone else unless allowed.",
          ],
        },
      ),
      chapter(
        "13. Reports & Analytics",
        { p: "A separate tab for building and printing visit reports. It is for Super Users and Admins only, and it is switched on by the owner account (the first Super User). Until then it is hidden for everyone else." },
        {
          list: [
            "Choose the Period (Today, This week, This month, Last 30 days, All time or Custom dates), then Salesmen, Cities, Areas, Visit Status and Outcome. Each starts at All. Cities, Areas, Visit Status and Outcome list only what the chosen salesmen recorded in the chosen dates (Areas also follow the chosen cities); a choice already ticked stays listed.",
            "Inside each list: All ticks everything; Uncheck All unticks everything, so you can tick only what you want (at least one is needed before a PDF can be made). Cities, Areas, Visit Status and Outcome also have Do not Add this, which leaves that field out of the figures, tables and PDF. Leaving out Outcome also drops success rate and satisfaction level; leaving out Visit Status also drops Complaints and Recovery.",
            "Shop tables chooses which lists to show: Visited and Not visited, Visited only, Not visited only, or Do not Add this. The popup starts with the same choice; with Do not Add this, neither table is on screen or in the report.",
            "The figures, charts, written summary and salesman table on the screen follow your choices at once.",
            "Tap Create PDF report. A popup asks what the report should include before anything is made.",
          ],
        },
        { p: "In the popup you choose:" },
        {
          table: {
            head: ["Choice", "Options"],
            widths: [1, 3],
            rows: [
              ["Report title", "Any title up to 80 characters; the default is Visit Report."],
              ["Report parts", "Summary report (Visit Status and Outcome), Salesman performance, City and area wise, Detailed visit log. Tick one or several."],
              ["Elements", "Cover header, Filters used, Key figures, Charts, Areas under each city, Notes column, Visited shops table, Not visited shops table, Written summary at the end."],
              ["Colour scheme", "Teal and slate (default), App default blue, Charcoal and green, Burgundy and grey."],
              ["Page layout", "Portrait (default), Landscape or Automatic (wide tables sideways, the rest upright). All pages are A4."],
            ],
          },
        },
        {
          list: [
            "Every report gets a number such as RPT-202612-EA-017: RPT, the year and month, two letters from the name of the person who made it, and a running number that restarts each month. The number is the PDF file name and is printed on the cover and in the footer of every page.",
            "Report history, under the figures, lists the reports made with their number, date, maker, parts, period and salesmen. Make again opens the popup with the same choices so a report can be rebuilt with the latest data.",
            "Download PDF saves the report to your downloads. Open preview shows it in a new tab where the browser allows it.",
            "Every report has margins, a page number on each page, a running heading after the first page, and table headings repeated on each new page. Long tables continue on the next page.",
            "Counting follows Home: Success rate and Satisfaction level are measured against all visits counted, and each bar is its count out of all visits counted.",
            "Every shop in the selection is either Visited or Not visited. The selection is the shops assigned to the chosen salesmen (in the chosen cities and areas), plus any shop a chosen salesman visited. Visited means at least one visit made in the period, by anyone; time off does not count. Visit Status and Outcome filters do not change these two lists.",
            "The Visited shops table shows the number of visits, the last visit date and the last outcome. The Not visited shops table shows when each shop was last visited, or Never.",
            "The Salesmen table shows Total shops, Visited and Not visited for each salesman, including a salesman with no visit at all; shops with no salesman are listed as Unassigned. Home counts any entry, so its Needs attention figure can differ.",
            "The written summary is worked out from the figures: totals, busiest salesman, city and day, success and satisfaction, coverage, and points needing attention.",
            "The PDF uses basic fonts, so letters outside English (for example Urdu notes) appear as a question mark.",
            "A Super User or Admin can only use the tab when the owner account has switched on Reports & Analytics for them; Create PDF report has its own switch.",
          ],
        },
      ),
      chapter(
        "14. Settings: User Management",
        { p: "Opens as \"Signed out\". Enter your PIN to use it; it locks again when you leave Settings." },
        {
          table: {
            head: ["Level", "In short"],
            widths: [1, 3],
            rows: [
              ["Super User", "Everything. At most two. (Shown as Super Admin in the level list.)"],
              ["Admin", "Sees every salesman's data. Most actions, but not user management. Erasing data, Login Records, Documents and Reports & Analytics only if allowed."],
              ["Agent", "Sees only linked salesmen's data. Records visits and looks after their shops."],
              ["Member", "Sees only linked salesmen's data, with fewer actions."],
              ["Guest", "Sees only linked salesmen's data, mainly to look."],
              ["Custom profile", "A reusable setup you name yourself, with its own data scope and ticked items."],
            ],
          },
        },
        {
          list: [
            "Add user: name, User ID, email (optional), level, 4-digit PIN and, for Agent, Member or Guest, the linked salesmen.",
            "Access: tick or untick each tab, section and action. Salesmen: choose whose data the user sees.",
            "Documents & Version, beside each other user (shown only to the first Super User): switches for each document and for Build & Version. They are off for everyone, the other Super User included, until switched on.",
            "Reports, beside each Super User and Admin (shown only to the owner account): switches for the Reports & Analytics tab and for Create PDF report. Both are off until switched on.",
            "Login Records, beside each user, holds all its switches in one place: the Login Records tab, Choose the date range, Salesman and User filters and, for the owner account only, Show my login records. These switches are no longer part of Access or custom profiles. The owner account has the button beside every other user; the other Super User has it beside users below Super User.",
            "Sort users by role, A to Z, or your own manual order.",
            "Statuses Visibility, beside the sort list (Super Users only): untick any Visit Status part, Outcome or Dashboard Card to hide it on Home, then choose Apply For Me (only you), Apply to Selection (tick the users; you are always included) or Apply for all users (replaces any individual choices). A choice made for a user comes before the one for all users. It reaches other devices through sync. No visits are removed and totals and percentages do not change; Home notes how many visits are in hidden statuses.",
            "Custom profiles opens a wide window: profile details across the top and the permission groups in columns.",
            "Access view-only mode lets a user look at their own access, after their PIN. When it is off, User Management is not shown to that user at all.",
            "PIN reset requests appear at the top. Confirm who is asking, then set a new PIN or dismiss.",
            "Logout beside a user, or Logout all users, signs them out once, for example after an update. It reaches a device when it is online with the latest version. It is available for every account except the owner account (the first Super User), so the other Super User can be signed out too, and Logout all signs out every account except your own and the owner account.",
            "Deleting a user needs your PIN twice. Their data can be kept, moved to another user, or deleted.",
          ],
        },
      ),
      chapter(
        "15. Settings: other sections",
        { p: "Memory & System Monitor (Super Users): app memory, device storage, offline files, host and cloud response times, cloud data size and live sync. Figures are for this device." },
        { p: "Appearance" },
        {
          list: [
            "Theme and icon pack are your own and do not change other users. Fine tuning adjusts toolbar, background, token and font colours.",
            "View & Text Size: App view (Compact, Standard, Comfortable), Font, Text size, and Menu size.",
            "Menu size: Small shows icons only, Medium icons and names, Large bigger icons and names.",
          ],
        },
        { p: "Recent Visits Window: how many days (counted back from the end of the chosen period) and how many visits the Home list holds. Security: change your PIN, or Lock app. Recent Visits Window, Security and Danger zone start closed; tap a heading to open it." },
        { p: "Backup & Restore (Super Users)" },
        {
          list: [
            "Backup settings or Backup data: enter a Super User PIN and a file is saved to your downloads.",
            "A Settings file holds users and levels, themes and view choices, app settings, products, categories and visit plans. A Data file holds visits, retailers and salesmen.",
            "Restore: enter a Super User PIN, choose the file, check the counts, then tap Restore. You can first download a copy of what is there now.",
            "A restore replaces what is there on every device after sync. Login records are in neither file.",
          ],
        },
        { note: "Keep backup files private: they hold account records, shop names and phone numbers." },
        { p: "Documents: Troubleshooting chart, User Guide, User Manual, Change Log and Build, Version & Serialization. Each has Download PDF, and Download all makes one PDF. Only the first Super User sees them until that account switches a document on for a user." },
        { p: "Build & Version (bottom of Settings): the version, build, serial number, build time, source commit and this device's ID, and the history of every release. Only the first Super User sees it until that account switches it on for a user." },
        { p: "Danger zone: Erase all data clears everything stored on this device, after your PIN. Make sure changes have uploaded and take a backup first." },
      ),
      chapter(
        "16. Saving, sync and offline use",
        {
          list: [
            "Everything is saved on the device first. With internet it is shared with the other devices within moments.",
            "Open the app once with internet on each device. After that it can open without internet.",
            "Without internet, keep working. Changes upload when you are back online.",
            "Live Sync is on for everyone unless a Super User turns it off: User Management, Live Sync. Turning it off asks which users, with Select All and Clear Selection; Change users edits the list and switching it on brings everyone back. The i button shows the dot colours as a colour-coded table.",
            "A user with Live Sync off can still add visits and do their other work. It is saved on their device and combined with everyone else's when Live Sync is on again. Until then they receive nothing new, including account changes and Logout; only the Live Sync switch still reaches them. A new account cannot first sign in on their device until Live Sync is on.",
            "The switch needs internet to reach a device. Login records and the signed-in list are not part of Live Sync.",
            "If two devices change different records, both changes are kept.",
            "The app can keep up to about 500 MB of data on a device, if the device and browser have that much room. Memory & System Monitor shows how much is used.",
            "A new version arrives when the app is closed and opened again while online.",
          ],
        },
        { note: "Do not use a private browser window for daily work: what it saves is thrown away." },
      ),
      chapter(
        "17. Good practice",
        {
          list: [
            "Give every person their own User ID. Never share PINs.",
            "Record visits the same day.",
            "Keep City filled in for every shop, spelled one way.",
            "Take a Data and a Settings backup regularly, and before any big import or delete.",
            "After an app update, use Logout all users so everyone, the other Super User included, starts on the new version.",
          ],
        },
      ),
      accessSection(),
    ],
  };
}
