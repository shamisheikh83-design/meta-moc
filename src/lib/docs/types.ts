// The documents in Settings › Documents are plain data, so the screen and the PDF
// files are always made from the same words.
// Keep the wording in step with the app: button and tab names are written as they appear.

export type DocId = "troubleshooting" | "guide" | "manual" | "changelog" | "build";

export type Block =
  | { p: string }
  /** Bullet points. */
  | { list: string[] }
  /** Numbered steps. */
  | { steps: string[] }
  /** `widths` are relative column widths; equal when left out. */
  | { table: { head: string[]; rows: string[][]; widths?: number[] } }
  /** Something to take care about. */
  | { note: string };

export type DocSection = { title: string; blocks: Block[] };

export type DocData = {
  id: DocId;
  title: string;
  /** One line saying what the document is for. */
  about: string;
  sections: DocSection[];
};
