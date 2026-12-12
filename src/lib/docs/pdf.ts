// Turns documents into a PDF file, on the device and without internet.
// Uses the two Helvetica fonts every PDF reader has, so nothing needs to be embedded.

import type { Block, DocData } from "./types";

const PAGE = { width: 595.28, height: 841.89 }; // A4, in points
const MARGIN = 48;
const WIDTH = PAGE.width - MARGIN * 2;
const BOTTOM = MARGIN + 14; // above the footer

type Font = "regular" | "bold";

// Letter widths (thousandths of the font size) for characters 32 to 126.
const WIDTHS: Record<Font, number[]> = {
  regular: [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
    1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
    333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
  ],
  bold: [
    278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
    975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
    333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
  ],
};

// Characters beyond plain English, as their byte in the PDF's "WinAnsi" set, with widths.
const EXTRA: Record<string, [byte: number, width: number]> = {
  "…": [0x85, 1000],
  "‘": [0x91, 250],
  "’": [0x92, 250],
  "“": [0x93, 420],
  "”": [0x94, 420],
  "•": [0x95, 350],
  "–": [0x96, 556],
  "—": [0x97, 1000],
  "›": [0x9b, 333],
  "·": [0xb7, 278],
};
const SPELLED: Record<string, string> = { "→": "->", "≥": ">=", "≤": "<=", "✓": "Yes", "₨": "Rs", " ": " " };

/** Only characters the fonts can draw; anything else becomes "?". */
export const clean = (text: string) =>
  Array.from(text.replace(/\s+/g, " "))
    .map((ch) => {
      const code = ch.charCodeAt(0);
      if ((code >= 32 && code <= 126) || EXTRA[ch] || (code >= 0xa1 && code <= 0xff)) return ch;
      return SPELLED[ch] ?? "?";
    })
    .join("");

const charWidth = (ch: string, font: Font) => EXTRA[ch]?.[1] ?? WIDTHS[font][ch.charCodeAt(0) - 32] ?? 556;

export const textWidth = (text: string, font: Font, size: number) =>
  (Array.from(text).reduce((sum, ch) => sum + charWidth(ch, font), 0) * size) / 1000;

/** Breaks text into lines no wider than `width`. */
export function wrap(text: string, font: Font, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (let word of clean(text).split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (textWidth(next, font, size) <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    // A single word wider than the column is cut.
    while (textWidth(word, font, size) > width && word.length > 1) {
      let n = word.length - 1;
      while (n > 1 && textWidth(word.slice(0, n), font, size) > width) n--;
      lines.push(word.slice(0, n));
      word = word.slice(n);
    }
    line = word;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

/** A PDF string: brackets and backslashes escaped, other bytes written as codes. */
export const pdfString = (text: string) =>
  `(${Array.from(text)
    .map((ch) => {
      const byte = EXTRA[ch]?.[0] ?? ch.charCodeAt(0);
      if (ch === "(" || ch === ")" || ch === "\\") return `\\${ch}`;
      return byte >= 32 && byte <= 126 ? ch : `\\${byte.toString(8).padStart(3, "0")}`;
    })
    .join("")})`;

const n = (value: number) => value.toFixed(2);

type Page = { ops: string[]; footer: string };

type Placed = { /** Page number of each section, per document. */ sections: number[][] };

function layout(docs: DocData[], madeOn: string, known?: Placed) {
  const pages: Page[] = [];
  const placed: Placed = { sections: docs.map(() => []) };
  let page!: Page;
  let y = 0;
  let footer = "";

  const newPage = () => {
    page = { ops: [], footer };
    pages.push(page);
    y = PAGE.height - MARGIN;
  };
  const room = (height: number) => {
    if (y - height < BOTTOM) newPage();
  };
  const write = (text: string, x: number, baseline: number, font: Font, size: number, grey = 0.1) =>
    page.ops.push(`BT /${font === "bold" ? "F2" : "F1"} ${size} Tf ${n(grey)} g ${n(x)} ${n(baseline)} Td ${pdfString(text)} Tj ET`);
  const fill = (x: number, bottom: number, width: number, height: number, grey: number) =>
    page.ops.push(`${n(grey)} g ${n(x)} ${n(bottom)} ${n(width)} ${n(height)} re f`);
  const rule = (x1: number, y1: number, x2: number, y2: number) =>
    page.ops.push(`0.75 G 0.5 w ${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S`);

  /** Wrapped lines from the current position; moves down past them. */
  const lines = (list: string[], x: number, font: Font, size: number, grey = 0.1) => {
    for (const line of list) {
      room(size * 1.4);
      write(line, x, y - size, font, size, grey);
      y -= size * 1.4;
    }
  };

  const table = (block: Extract<Block, { table: unknown }>["table"]) => {
    const { head, rows } = block;
    const weights = block.widths ?? head.map(() => 1);
    const total = weights.reduce((a, b) => a + b, 0);
    const widths = weights.map((w) => (WIDTH * w) / total);
    const size = head.length > 4 ? 8 : 9;
    const PAD = 4;
    const lineHeight = size * 1.3;

    const measure = (cells: string[], font: Font) => cells.map((cell, i) => wrap(cell, font, size, widths[i] - PAD * 2));
    const heightOf = (cells: string[][]) => Math.max(...cells.map((c) => c.length)) * lineHeight + PAD * 2;
    const draw = (cells: string[][], font: Font, shaded: boolean) => {
      const height = heightOf(cells);
      if (shaded) fill(MARGIN, y - height, WIDTH, height, 0.92);
      let x = MARGIN;
      cells.forEach((cellLines, i) => {
        cellLines.forEach((line, k) => write(line, x + PAD, y - PAD - size - k * lineHeight + 1, font, size));
        rule(x, y, x, y - height);
        x += widths[i];
      });
      rule(x, y, x, y - height);
      rule(MARGIN, y, MARGIN + WIDTH, y);
      y -= height;
      rule(MARGIN, y, MARGIN + WIDTH, y);
    };

    const header = measure(head, "bold");
    const body = rows.map((row) => measure(row, "regular"));
    room(heightOf(header) + (body.length ? heightOf(body[0]) : 0));
    draw(header, "bold", true);
    for (const row of body) {
      if (y - heightOf(row) < BOTTOM) {
        newPage();
        draw(header, "bold", true); // the column names again on the next page
      }
      draw(row, "regular", false);
    }
    y -= 8;
  };

  const block = (b: Block, i: number, all: Block[]) => {
    if ("p" in b) {
      const wrapped = wrap(b.p, "regular", 10, WIDTH);
      const next = all[i + 1];
      // The line that introduces a table moves to the next page with it.
      if (next && "table" in next) room(wrapped.length * 14 + 60);
      lines(wrapped, MARGIN, "regular", 10);
      y -= 5;
    } else if ("list" in b || "steps" in b) {
      const items = "list" in b ? b.list : b.steps;
      items.forEach((item, i) => {
        const wrapped = wrap(item, "regular", 10, WIDTH - 20);
        room(14 * Math.min(wrapped.length, 2));
        write("list" in b ? "•" : `${i + 1}.`, MARGIN + 4, y - 10, "regular", 10);
        lines(wrapped, MARGIN + 20, "regular", 10);
        y -= 2;
      });
      y -= 4;
    } else if ("note" in b) {
      const wrapped = wrap(b.note, "regular", 9.5, WIDTH - 24);
      const height = wrapped.length * 13.3 + 10;
      room(height);
      fill(MARGIN, y - height, WIDTH, height, 0.94);
      fill(MARGIN, y - height, 3, height, 0.45);
      y -= 5;
      lines(wrapped, MARGIN + 12, "regular", 9.5);
      y -= 11;
    } else {
      table(b.table);
    }
  };

  docs.forEach((doc, d) => {
    footer = `Meta Opti Connect · ${doc.title}`;
    newPage();
    lines(["Meta Opti Connect"], MARGIN, "bold", 11, 0.4);
    y -= 4;
    lines(wrap(doc.title, "bold", 22, WIDTH), MARGIN, "bold", 22);
    lines(wrap(doc.about, "regular", 10.5, WIDTH), MARGIN, "regular", 10.5, 0.3);
    lines([clean(`Made on ${madeOn} (PKT)`)], MARGIN, "regular", 8.5, 0.45);
    y -= 6;
    rule(MARGIN, y, MARGIN + WIDTH, y);
    y -= 14;

    // Contents, with the page of each part, for documents long enough to need it.
    if (doc.sections.length > 5 && doc.id !== "changelog") {
      lines(["Contents"], MARGIN, "bold", 12);
      y -= 2;
      doc.sections.forEach((section, s) => {
        room(14);
        write(clean(section.title), MARGIN, y - 10, "regular", 10);
        const at = String(known?.sections[d][s] ?? 0);
        write(at, MARGIN + WIDTH - textWidth(at, "regular", 10), y - 10, "regular", 10);
        y -= 14;
      });
      y -= 14;
    }

    doc.sections.forEach((section) => {
      const title = wrap(section.title, "bold", 13, WIDTH);
      room(title.length * 18 + 60); // a heading never sits alone at the foot of a page
      placed.sections[d].push(pages.length);
      y -= 4;
      lines(title, MARGIN, "bold", 13);
      y -= 5;
      section.blocks.forEach(block);
      y -= 8;
    });
  });

  return { pages, placed };
}

/** The bytes of a PDF holding these documents, each starting on its own page. */
export function buildPdf(docs: DocData[], madeOn: string): Uint8Array<ArrayBuffer> {
  // Laid out twice: the first pass finds the page numbers the contents list shows.
  const { placed } = layout(docs, madeOn);
  const { pages } = layout(docs, madeOn, placed);

  pages.forEach((page, i) => {
    const number = `Page ${i + 1} of ${pages.length}`;
    page.ops.push(`BT /F1 8 Tf 0.45 g ${n(MARGIN)} 32 Td ${pdfString(clean(page.footer))} Tj ET`);
    page.ops.push(`BT /F1 8 Tf 0.45 g ${n(MARGIN + WIDTH - textWidth(number, "regular", 8))} 32 Td ${pdfString(number)} Tj ET`);
  });

  // Objects 1-4 are the catalogue, page list and fonts; then a page and its content for each page.
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
  ];
  pages.forEach((page, i) => {
    const content = page.ops.join("\n");
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    );
  });

  // Everything written is plain ASCII, so a character's position is its byte position.
  let file = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const at = file.length;
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return at;
  });
  const table = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  file += offsets.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("");
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`;

  return Uint8Array.from(file, (ch) => ch.charCodeAt(0));
}
