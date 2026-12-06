// The columns of a retailer import file: the headings accepted for each, and an example value.

export type ImportColumn = "name" | "owner" | "city" | "area" | "phone" | "address" | "category" | "salesman" | "notes";

export const IMPORT_COLUMNS: { id: ImportColumn; label: string; accepts: string[]; example: string }[] = [
  { id: "name", label: "Name", accepts: ["name", "shop", "shopname", "retailer", "retailername"], example: "City Vision Opticals" },
  { id: "owner", label: "Owner", accepts: ["owner", "ownername"], example: "Imran Ali" },
  { id: "city", label: "City", accepts: ["city"], example: "Karachi" },
  { id: "area", label: "Area", accepts: ["area", "areaname", "locality", "zone", "sector"], example: "Saddar" },
  { id: "phone", label: "Phone", accepts: ["phone", "mobile", "contact", "phoneno", "mobileno"], example: "0300 1234567" },
  { id: "address", label: "Address", accepts: ["address"], example: "Shop 12, Main Market" },
  { id: "category", label: "Category", accepts: ["category", "cat"], example: "A" },
  { id: "salesman", label: "Salesman", accepts: ["salesman", "salesmanname"], example: "Name as in your Salesmen list" },
  { id: "notes", label: "Notes", accepts: ["notes", "note", "remarks"], example: "Closed on Fridays" },
];

const heading = (text: unknown) => String(text ?? "").trim().toLowerCase().replace(/[\s_]+/g, "");

/** The value of a column in one row, whichever accepted heading the file uses. */
export function cellOf(row: Record<string, unknown>, id: ImportColumn) {
  const accepts = IMPORT_COLUMNS.find((c) => c.id === id)!.accepts;
  const entry = Object.entries(row).find(([key]) => accepts.includes(heading(key)));
  return entry ? String(entry[1] ?? "").trim() : "";
}

/** Columns with no heading in the file's first row. */
export function missingColumns(headings: unknown[]) {
  const found = new Set(headings.map(heading));
  return IMPORT_COLUMNS.filter((c) => !c.accepts.some((a) => found.has(a)));
}
