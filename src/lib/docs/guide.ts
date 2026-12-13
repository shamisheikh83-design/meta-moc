// User Guide: the short version, for everyday work. The User Manual has the full detail.

import type { DocData, DocSection } from "./types";

const topic = (title: string, items: string[]): DocSection => ({ title, blocks: [{ list: items }] });

export const guide: DocData = {
  id: "guide",
  title: "User Guide",
  about: "Quick steps for everyday work. The User Manual explains every screen in full.",
  sections: [
    topic("Signing in and moving around", [
      "Enter your User ID or email and your 4-digit PIN. Tick \"Keep me logged in\" on your own phone only.",
      "The menu names are Home, Visits, Planner, Team, Products, Reports & Analytics, Login Records and Settings. You see the tabs your access allows.",
      "Phones: the menu is along the bottom. Four tabs stay there; tap More for the others.",
      "Tablets and computers: the menu is a side panel. Tap the arrow at its top to show names or icons only.",
      "The phone's Back button closes the open window, then goes to the earlier tab. To sign out, tap the sign-out icon at the top.",
    ]),
    topic("Record a visit", [
      "Tap \"New Visit\" on Home, \"New visit\" on Visits, or the record button beside a shop.",
      "Choose the date and shop. The salesman is the shop's assigned salesman. Check City and Area, then choose Purpose and Outcome.",
      "Search the shop by name, area, salesman, owner or phone. An area you save for a shop that has none is added to that shop.",
      "Choosing New connect asks you to confirm: Cancel keeps it, Add Retailer opens Team › Retailers (the visit form closes). Other Reasons needs the purpose or reason written.",
      "Retailer, Purpose and Outcome are compulsory. Add notes if useful and tap Save visit. A shop must already be in Team › Retailers.",
    ]),
    topic("Home: cards and reports", [
      "Cards show today, this week, this month and more. Tap a card to see what is behind it; Cities / Areas lists the names visited in the chosen period.",
      "Success rate = Successful outcomes, out of all visits in the selected salesmen and date range. Satisfaction level = Satisfactory outcomes, out of the same visits. The two are counted separately.",
      "Adjust View chooses cards, their order, salesmen, the report period and chart style.",
      "The coloured box above Reports always shows which period and salesmen are counted.",
      "Visit Status, Outcome and City wise Analysis count that period and those salesmen. Tap a tile or city to see the visits behind its count. City wise Analysis shows only cities marked on those visits, with a Summary at its bottom that stays closed until you tap it.",
      "All cards follow the same period and salesmen, remembered for you after signing out. Recent visits lists the last days of that period; Select Salesmen narrows it further.",
      "Visit Status counts visits by the Purpose chosen in New Visit; Other Reasons includes time-off entries.",
      "Each bar in Visit Status and Outcome is its count out of all visits counted, so a full bar means every visit. Bars update at once when the period or salesmen change.",
    ]),
    topic("Visits tab", [
      "Choose Today, This week, This month, All time or Custom. Your choice stays until you change it.",
      "The salesmen button limits whose shops and visits are shown.",
      "Shops lists each shop with its visit count. History lists every visit; search, sort, group or export it.",
    ]),
    topic("Planner", [
      "Choose a salesman, then a day in the calendar.",
      "Tick the shops to visit. Changes save as you go. Use Add shops or Remove shops on a saved day.",
      "Tap the circle when a shop has been visited. On a past day, a shop not visited offers Mark missed and Remove.",
      "\"Next 5 planned meetings\" shows what is coming.",
    ]),
    topic("Team: Retailers and Salesmen", [
      "Retailers: Add one shop, or Import many from Excel or CSV. Import first shows the columns with an example; tap Next to choose the file.",
      "Check the summary, tap \"Yes, import\", then enter a Super User PIN. Nothing is saved without it.",
      "Search or filter by salesman. Shops are numbered from 1 under each salesman.",
      "The Added by, User, Date added and City lists show only matching shops. They work together; tap Clear filters to see all.",
      "Change a shop's salesman in its row. Use the pencil to edit and the bin to delete.",
      "Flags New, Newly assigned and Updated mark changes you have not seen. Tap a flag, then Acknowledge. The Show list keeps every added and edited shop.",
      "Salesmen shows each one's shops, visits this month, success rate and satisfaction level.",
    ]),
    topic("Products", [
      "Add a product with its lens type, material, coating, price and stock.",
      "Search by name, brand, SKU, material or coating, or filter by lens type.",
    ]),
    topic("Settings", [
      "User Management: users, access levels and who may see what. It shows \"Signed out\" until you enter your PIN.",
      "Appearance: your colours and icons, and View & Text Size for your layout, letter size and Menu size.",
      "Statuses Visibility (Super Users, in User Management): tick which Visit Status parts, Outcomes and Home Cards Home shows, then Apply For Me, Apply to Selection or Apply for all users.",
      "Recent Visits Window and Security: the Recent visits list, your PIN and Lock app. Both and Danger zone start closed; tap a heading to open.",
      "Backup & Restore (Super Users): save Settings or Data to a file, or restore one. Both ask a Super User PIN first.",
      "Documents: troubleshooting chart, this guide, the User Manual, the Change Log and Build, Version & Serialization, each with Download PDF.",
      "Build & Version (at the bottom): the version in use and every release.",
      "Documents, Build & Version and Reports & Analytics: only the first Super User sees them, and switches them on for others with Documents & Version and Reports in User Management.",
      "Danger zone: Erase all data clears this device. Be sure everything has uploaded first.",
    ]),
    topic("Reports & Analytics", [
      "Only Super Users and Admins can have this tab, and the owner account switches it on for them.",
      "Choose the period, salesmen, cities, areas, Visit Status and Outcome. The figures and the written summary change at once.",
      "The lists offer what was recorded for the chosen salesmen and dates. Each has All and Uncheck All; Cities, Areas, Visit Status and Outcome also have Do not Add this, to leave that field out of the report.",
      "Visited shops and Not visited shops are listed in two separate tables, and the Salesmen table counts both for each salesman. Shop tables picks which of the two to show, or Do not Add this to leave both out.",
      "Tap Create PDF report, then tick what to include: report parts, elements, colour scheme and page layout.",
      "Each report gets a number such as RPT-202612-EA-017, used as the file name and printed on every page. Report history lists them, and Make again rebuilds one.",
      "Download PDF saves it; Open preview shows it in a new tab. Long tables continue on the next page with their headings repeated.",
      "The PDF uses basic fonts, so letters outside English appear as a question mark.",
    ]),
    topic("Login Records", [
      "Open the tab and unlock it with your PIN. It locks again when you leave.",
      "Pick From and To dates, or a salesman or user, to see logins, times and total duration.",
      "A new login is a PIN sign-in, or coming back after more than 15 minutes. Duration is the time the app was open on screen.",
      "Super Users switch it on per user with the Login Records button in User Management. Only the owner account decides who sees the owner account's own records.",
    ]),
    topic("Offline use and installing", [
      "Install the app from the browser menu with \"Add to Home screen\" or \"Install app\".",
      "Open the app once with internet on each device. After that it can open without internet.",
      "Without internet you can keep recording. Changes upload when you are back online.",
      "The dot beside your name shows your connection: green is online, red is without data. With Live Sync off for some users: yellow is off for all, lined green is on for you but off for some, blue is off for you. The i button beside Live Sync shows this as a table.",
      "Super Users: User Management, Live Sync turns syncing off for chosen users, who keep working offline until it is on again.",
      "All dates and times are Pakistan time (PKT).",
    ]),
  ],
};
