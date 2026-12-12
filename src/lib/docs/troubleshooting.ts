// Troubleshooting chart: problem, what to check, what to do.

import type { DocData, DocSection } from "./types";

const area = (title: string, rows: [problem: string, check: string, fix: string][]): DocSection => ({
  title,
  blocks: [{ table: { head: ["Problem", "Check", "What to do"], rows, widths: [1, 1.2, 1.5] } }],
});

export const troubleshooting: DocData = {
  id: "troubleshooting",
  title: "Troubleshooting chart",
  about: "Find the problem, check one thing, then do what is shown.",
  sections: [
    area("Sign-in and PIN", [
      ["Forgot PIN", "Sign-in screen.", "Tap \"Forgot your PIN?\". With user accounts, a Super User sets a new PIN. Without accounts, your mail app sends a reset code to the recovery email."],
      ["\"That User ID or PIN is not correct\"", "The User ID or email, and the 4 digits.", "Try again, or tap \"Forgot your PIN?\"."],
      ["The app returned to the sign-in screen", "You signed out, tapped Lock app, a Super User logged you out, your account was removed, or the sign-in time ran out.", "Sign in again. Tick \"Keep me logged in\" on your own phone to stay signed in longer."],
      ["Logout sent to a user has not happened", "That device needs internet and the latest version of the app.", "Open the app on that device with internet. Older versions: publish and update first, then send Logout again."],
      ["There is no Logout button beside the owner account", "The owner account cannot be signed out by another user, and Logout all skips it.", "Sign out from the owner account's own device."],
      ["Login Records says to wait 30 seconds", "Too many wrong PINs were typed.", "Wait 30 seconds, then enter your own PIN."],
    ]),
    area("Menus, tabs and screen", [
      ["Products, Login Records or Settings is not on the phone bar", "The bar holds four tabs.", "Tap More."],
      ["A tab or button is missing", "Your access level may not include it.", "Ask a Super User to check Settings › User Management."],
      ["The menu shows only icons", "Menu size is Small, or the side panel is closed.", "Tap the arrow on the side panel, or choose Medium under Settings › Appearance › View & Text Size."],
      ["Letters are too small or too big", "Your own view settings.", "Settings › Appearance › View & Text Size: change Text size, or tap Reset."],
      ["The Documents section or one document is missing", "Only the first Super User sees documents unless that account allows it.", "Ask the first Super User to switch it on with Documents & Version beside your name in User Management."],
      ["The Login Records tab is missing", "It is off for everyone except Super Users, and the owner account can switch it off for the other Super User.", "A Super User turns it on for others in User Management, under \"Login Records tab\"; for the other Super User, the owner account uses the Login Records button beside that user."],
      ["Some logins are missing from Login Records", "The owner account's own records are hidden from the other Super User unless allowed.", "The owner account switches \"Show my login records\" on with the Login Records button beside that user."],
    ]),
    area("Counts and reports", [
      ["Reports & Analytics is not in the menu", "Only Super Users and Admins can have it, and only the owner account switches it on.", "Ask the owner account to use the Reports button beside your name in User Management."],
      ["Create PDF report is greyed out or missing", "No visits and no unvisited shops match the choices, or PDF creation is switched off for you.", "Widen the period or filters, or ask the owner account to switch on Create and download PDF reports."],
      ["Letters in a PDF show as a question mark", "The PDF uses basic fonts that hold English letters only.", "Notes in other languages cannot be shown in the PDF; they are kept in the app."],
      ["Open preview does nothing", "The browser blocked the new tab.", "Use Download PDF, or allow pop-ups for this app."],
      ["A report is missing from Report history", "The history is saved on this device and shared with the cloud like other data.", "Wait for sync, or check you are on the same account; Make again rebuilds a report from its saved choices."],
      ["Not visited shops differ from Needs attention on Home", "Reports counts a shop as visited only when a visit was made; Home counts any entry, including time off.", "Open the Not visited shops table to see each shop and when it was last visited."],
      ["A report differs from Home", "The report uses its own period, salesmen and filters.", "Match the period and salesmen; the counting rules are the same."],
      ["New visits are missing from Reports", "The coloured box above Reports: its period and salesmen.", "Tap \"Include up to today\" or \"Show all salesmen\", or tap Change."],
      ["Today, This week or This month shows fewer than expected", "Cards count only inside the chosen period and salesmen.", "Tap Change on the coloured box, or Include up to today."],
      ["Visits tab shows few or no visits", "The period buttons and the salesmen button.", "Choose This month, All time or Custom, and tick the salesmen."],
      ["A city is missing from City wise Analysis", "Only cities marked on the visits of the chosen period and salesmen are shown.", "Tap Change or Show all salesmen to widen the counts, or check the City entered on the visit or shop."],
      ["A bar in Visit Status or Outcome is short", "Each bar is its count out of all visits counted, not out of the largest part.", "Compare the count and percentage beside the bar; a full bar means every visit counted."],
      ["A tile is missing in Visit Status or Outcome", "Tiles show only parts that have at least one visit; the bars list every part.", "Widen the period or salesmen, or look at the bar for that part, which shows 0."],
      ["A status is not on Home at all", "The note \"in statuses hidden by the Super User\" under Visit Status or Outcome.", "A Super User ticks it in Settings › User Management › Statuses Visibility, then applies it to you or to all users."],
      ["A Home card is missing", "A Super User may have hidden it, or Adjust View shows only ticked cards.", "Check Adjust View; otherwise a Super User ticks it in Statuses Visibility."],
      ["Complaints card is lower than Complaints in Outcome", "The card counts the Complaint purpose; Outcome counts how visits ended.", "Nothing is wrong. Tap each to see its visits."],
      ["One city appears under two spellings", "Capitals are matched for you; different spellings are not.", "Team › Retailers: edit the shop and correct its City."],
      ["A visit shows \"Unknown shop\"", "That shop was deleted from Retailers.", "The old visit cannot be linked again. Record new visits against the shop that is in the list."],
      ["Many shops counted with no city", "The City box of those shops is empty.", "Team › Retailers: edit the shop and enter its City."],
      ["The salesman sees no data", "Agent, Member and Guest see only the salesmen linked to them.", "A Super User links the salesman in User Management."],
    ]),
    area("Visits and Planner", [
      ["A shop cannot be found by its area", "Team › Retailers › Show › Missing area.", "Edit the shop and enter its Area. Areas written on visits are also searched."],
      ["A New or Updated flag will not go away", "Flags clear for each user separately.", "Tap the flag, then Acknowledge, or use Acknowledge all shown."],
      ["Build & Version is not in Settings", "Only the first Super User sees it unless that account allows it.", "Ask the first Super User to switch it on with Documents & Version beside your name."],
      ["A visit does not save", "Retailer, Purpose or Outcome is missing.", "Read the message, fill the fields it names (marked *) and tap Save visit again."],
      ["A city or area is missing from a report list", "The lists show only what the chosen salesmen recorded in the chosen dates.", "Widen the dates or salesmen, or leave the list on All: its shops are still counted."],
      ["The shop is not in the New Visit list", "A shop must be added first, and be one you may see.", "Add it in Team › Retailers."],
      ["\"Is this really a New Connect?\" appears", "Purpose was set to New connect.", "Tap Cancel to keep it, or Add Retailer to add the shop first. Add Retailer closes the visit form."],
      ["\"Please give the reason for Other Reasons\"", "Outcome is set to Other Reasons.", "Type the reason in the box below it."],
      ["Cannot add shops on an earlier date", "Past days cannot be planned.", "Plan today or a later date."],
      ["\"Already planned\" window appears", "The shop is planned within 7 days of that date.", "Cancel, Ignore (add as normal) or Add Additional (extra visit)."],
      ["\"No salesman linked\" in Planner", "Your account has no salesman.", "Ask a Super User to link one."],
    ]),
    area("Retailers, import and backup", [
      ["Import asks for a PIN", "The last step of every import needs a Super User PIN.", "Ask a Super User to enter it."],
      ["Import says no rows found", "The file (.csv or .xlsx) has a column called Name.", "Use these columns: Name, Owner, City, Area, Phone, Address, Category, Salesman, Notes."],
      ["\"Incomplete Import Format\"", "The listed column headings are not in the first row of the file.", "Add them and import again, or tap Ignore and Import to leave those details empty."],
      ["Duplicate shops after an import", "Team › Retailers shows a yellow duplicates notice.", "Tap Review, then Keep both, Replace existing with new, or Delete new copy."],
      ["\"This is a Data backup\" or \"This is a Settings backup\"", "The file does not match the Restore button used.", "Use Restore data for a data file and Restore settings for a settings file."],
      ["\"This is not a Meta Opti Connect backup file\"", "The chosen file.", "Choose a file whose name starts with MetaOptiConnect."],
      ["Wrong data after restoring a backup", "Restore replaces what is there with the file's copy.", "Restore the \"before-restore\" file that was saved to your downloads."],
    ]),
    area("Saving, sync and updates", [
      ["Another phone does not show my visit", "Both devices need internet. Super Users: Settings › Memory & System Monitor › Live sync.", "Keep the app open with internet for a minute. Waiting changes upload by themselves. Do not erase data or uninstall first."],
      ["No internet in the field", "The app keeps working and saves on the device.", "Open the app again when internet returns so it can upload."],
      ["\"Could not save on this device\"", "Phone storage is full, or the browser is in private mode.", "Free some space, use a normal window, then reopen the app."],
      ["A new feature is not showing", "The app may still be running the previous version.", "Close the app fully and open it again (twice if needed)."],
      ["A PDF does not appear after Download PDF", "The Downloads folder, and any blocked-download message.", "Allow downloads for this app. On iPhone, use Share, then Save to Files."],
    ]),
  ],
};
