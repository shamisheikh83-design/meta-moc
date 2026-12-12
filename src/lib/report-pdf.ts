// Draws a Reports & Analytics report as a PDF, on the device and without internet.
// A4 pages in portrait or landscape, with margins, repeated table headings, page numbers and a footer.
// It uses the two Helvetica fonts every PDF reader has, so nothing needs to be embedded.

import { clean, pdfString, textWidth, wrap } from "./docs/pdf";
import type { AreaRow, ReportData } from "./report-data";

export type ReportThemeId = "teal" | "blue" | "charcoal" | "burgundy";

export type ReportTheme = {
  id: ReportThemeId;
  name: string;
  /** Hex colours */
  primary: string;
  /** Table header fill */
  head: string;
  /** Heading text */
  title: string;
  tint: string;
  zebra: string;
  text: string;
  muted: string;
  line: string;
  palette: string[];
};

export const REPORT_THEMES: ReportTheme[] = [
  {
    id: "teal",
    name: "Teal and slate",
    primary: "#0F766E",
    head: "#0F766E",
    title: "#115E59",
    tint: "#E6F4F1",
    zebra: "#F3F7F7",
    text: "#1F2937",
    muted: "#6B7280",
    line: "#CBD5D1",
    palette: ["#0F766E", "#14B8A6", "#64748B", "#5EEAD4", "#94A3B8", "#2DD4BF"],
  },
  {
    id: "blue",
    name: "App default blue",
    primary: "#1D6FB8",
    head: "#1D6FB8",
    title: "#1A5A96",
    tint: "#E8F1FB",
    zebra: "#F4F8FC",
    text: "#1F2937",
    muted: "#6B7280",
    line: "#C9D8E8",
    palette: ["#1D6FB8", "#38A1DB", "#0E9BA4", "#7FB8E6", "#6B7C93", "#58C4DD"],
  },
  {
    id: "charcoal",
    name: "Charcoal and green",
    primary: "#15803D",
    head: "#374151",
    title: "#1F2937",
    tint: "#E9F6EE",
    zebra: "#F5F6F7",
    text: "#1F2937",
    muted: "#6B7280",
    line: "#D1D5DB",
    palette: ["#15803D", "#4B5563", "#22A45D", "#9CA3AF", "#86D19F", "#374151"],
  },
  {
    id: "burgundy",
    name: "Burgundy and grey",
    primary: "#9F2A3F",
    head: "#8B2635",
    title: "#7A2231",
    tint: "#F6ECEE",
    zebra: "#F5F5F5",
    text: "#1F2937",
    muted: "#6B7280",
    line: "#D4D4D8",
    palette: ["#9F2A3F", "#6B7280", "#C4566A", "#9CA3AF", "#7A2231", "#D8A1AC"],
  },
];

export const themeById = (id: ReportThemeId) => REPORT_THEMES.find((t) => t.id === id) ?? REPORT_THEMES[0];

export type ReportOrientation = "portrait" | "landscape" | "auto";

export type ReportOptions = {
  title: string;
  sections: { summary: boolean; salesmen: boolean; cities: boolean; log: boolean };
  elements: {
    cover: boolean;
    filters: boolean;
    keyFigures: boolean;
    charts: boolean;
    areas: boolean;
    notes: boolean;
    visited: boolean;
    unvisited: boolean;
    writtenSummary: boolean;
  };
  theme: ReportThemeId;
  orientation: ReportOrientation;
  /** The report number, such as RPT-202612-EA-017 */
  number: string;
  createdBy: string;
  createdAt: string;
};

const A4 = { short: 595.28, long: 841.89 };
const white = "#FFFFFF";

const n = (v: number) => v.toFixed(2);
const rgb = (hex: string) => {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => (c / 255).toFixed(3)).join(" ");
};

type Font = "regular" | "bold";
type Page = { w: number; h: number; ops: string[] };
type Col = { title: string; w: number; align?: "l" | "r" | "c" };
type Row = { cells: string[]; bold?: boolean; fill?: string; indent?: number; total?: boolean };

/** Shortens text with an ellipsis so it fits the width. */
function fit(text: string, font: Font, size: number, width: number) {
  const t = clean(text);
  if (textWidth(t, font, size) <= width) return t;
  let end = t.length;
  while (end > 1 && textWidth(`${t.slice(0, end)}…`, font, size) > width) end--;
  return `${t.slice(0, end)}…`;
}

class Layout {
  pages: Page[] = [];
  page!: Page;
  y = 0;
  landscape = false;
  fresh = true;
  readonly mx = 40;
  readonly mt = 46;
  readonly mb = 56;

  constructor(readonly theme: ReportTheme) {}

  get cw() {
    return this.page.w - this.mx * 2;
  }
  get limit() {
    return this.page.h - this.mb;
  }

  addPage(landscape: boolean) {
    this.landscape = landscape;
    this.page = { w: landscape ? A4.long : A4.short, h: landscape ? A4.short : A4.long, ops: [] };
    this.pages.push(this.page);
    this.y = this.mt + (this.pages.length > 1 ? 14 : 0);
    this.fresh = true;
  }

  /** Starts a new part of the report: on the same page when it has plenty of room, else on a new page. */
  section(landscape: boolean) {
    if (this.pages.length === 0 || landscape !== this.landscape || this.limit - this.y < 230) this.addPage(landscape);
  }

  ensure(height: number) {
    if (this.y + height > this.limit) this.addPage(this.landscape);
  }

  /* ---- drawing ---- */
  rect(x: number, y: number, w: number, h: number, fill: string) {
    this.page.ops.push(`${rgb(fill)} rg ${n(x)} ${n(this.page.h - y - h)} ${n(w)} ${n(h)} re f`);
    this.fresh = false;
  }
  hline(x1: number, x2: number, y: number, color: string, width = 0.5) {
    this.page.ops.push(`${rgb(color)} RG ${width} w ${n(x1)} ${n(this.page.h - y)} m ${n(x2)} ${n(this.page.h - y)} l S`);
    this.fresh = false;
  }
  text(value: string, x: number, baseline: number, size: number, font: Font, color: string) {
    this.page.ops.push(`BT /${font === "bold" ? "F2" : "F1"} ${size} Tf ${rgb(color)} rg ${n(x)} ${n(this.page.h - baseline)} Td ${pdfString(clean(value))} Tj ET`);
    this.fresh = false;
  }
  /** Text aligned inside a box. */
  aligned(value: string, x: number, w: number, baseline: number, size: number, font: Font, color: string, align: "l" | "r" | "c") {
    const width = textWidth(clean(value), font, size);
    const at = align === "r" ? x + w - width : align === "c" ? x + (w - width) / 2 : x;
    this.text(value, at, baseline, size, font, color);
  }

  /* ---- building blocks ---- */
  cover(title: string, subtitle: string, meta: [string, string][]) {
    const t = this.theme;
    const lines = wrap(title, "bold", 22, this.cw);
    const bandH = 50 + lines.length * 27 + (subtitle ? 18 : 0) + 12;
    this.rect(0, 0, this.page.w, bandH, t.primary);
    this.rect(0, bandH, this.page.w, 4, t.head);
    this.text("META OPTI CONNECT", this.mx, 30, 8.5, "bold", t.tint);
    let base = 58;
    lines.forEach((line) => {
      this.text(line, this.mx, base, 22, "bold", white);
      base += 27;
    });
    if (subtitle) this.text(fit(subtitle, "regular", 10.5, this.cw), this.mx, base - 4, 10.5, "regular", t.tint);
    this.y = bandH + 22;
    meta.forEach(([label, value]) => {
      const parts = wrap(value, "regular", 9, this.cw - 86);
      this.ensure(parts.length * 12.5 + 3);
      this.text(label, this.mx, this.y + 9, 8, "bold", t.muted);
      parts.forEach((part, i) => this.text(part, this.mx + 86, this.y + 9 + i * 12.5, 9, "regular", t.text));
      this.y += parts.length * 12.5 + 3;
    });
    this.y += 8;
  }

  plainTitle(title: string, subtitle: string) {
    const t = this.theme;
    const lines = wrap(title, "bold", 19, this.cw);
    lines.forEach((line) => {
      this.text(line, this.mx, this.y + 17, 19, "bold", t.title);
      this.y += 23;
    });
    if (subtitle) {
      this.text(fit(subtitle, "regular", 10, this.cw), this.mx, this.y + 8, 10, "regular", t.muted);
      this.y += 14;
    }
    this.hline(this.mx, this.mx + this.cw, this.y + 2, t.primary, 1.4);
    this.y += 14;
  }

  h1(title: string) {
    this.ensure(70);
    this.y += 6;
    this.text(title, this.mx, this.y + 15, 15, "bold", this.theme.title);
    this.y += 21;
    this.hline(this.mx, this.mx + this.cw, this.y, this.theme.primary, 1.2);
    this.y += 11;
  }

  h2(title: string, keep = 90) {
    this.ensure(keep);
    this.rect(this.mx, this.y + 1, 3, 12, this.theme.primary);
    this.text(title, this.mx + 9, this.y + 11, 11, "bold", this.theme.text);
    this.y += 21;
  }

  para(value: string, size = 9.5, color = this.theme.text) {
    const lh = size * 1.45;
    wrap(value, "regular", size, this.cw).forEach((line) => {
      this.ensure(lh);
      this.text(line, this.mx, this.y + size, size, "regular", color);
      this.y += lh;
    });
    this.y += 3;
  }

  note(value: string) {
    this.para(value, 8, this.theme.muted);
  }

  kpis(items: { label: string; value: string; sub?: string }[]) {
    const t = this.theme;
    const perRow = this.landscape ? 6 : 4;
    for (let i = 0; i < items.length; i += perRow) {
      const row = items.slice(i, i + perRow);
      const w = (this.cw - (perRow - 1) * 8) / perRow;
      this.ensure(58);
      row.forEach((item, j) => {
        const x = this.mx + j * (w + 8);
        this.rect(x, this.y, w, 50, t.tint);
        this.rect(x, this.y, 3, 50, t.primary);
        this.aligned(item.value, x + 11, w - 14, this.y + 23, 17, "bold", t.title, "l");
        this.text(fit(item.label, "bold", 7.8, w - 14), x + 11, this.y + 35, 7.8, "bold", t.text);
        if (item.sub) this.text(fit(item.sub, "regular", 7, w - 14), x + 11, this.y + 44, 7, "regular", t.muted);
      });
      this.y += 58;
    }
    this.y += 2;
  }

  /** Horizontal bars, each measured against `total` (a full bar is every visit counted). */
  bars(rows: { label: string; count: number }[], total: number) {
    const t = this.theme;
    const labelW = Math.min(150, this.cw * 0.3);
    const valueW = 78;
    const trackX = this.mx + labelW + 6;
    const trackW = this.cw - labelW - valueW - 12;
    rows.forEach((row, i) => {
      this.ensure(16);
      const share = total ? row.count / total : 0;
      this.text(fit(row.label, "regular", 8.5, labelW), this.mx, this.y + 10, 8.5, "regular", t.text);
      this.rect(trackX, this.y + 3, trackW, 8, "#E5E7EB");
      if (row.count > 0) this.rect(trackX, this.y + 3, Math.max(2, trackW * Math.min(1, share)), 8, t.palette[i % t.palette.length]);
      this.aligned(`${row.count} · ${Math.round(share * 100)}%`, trackX + trackW + 4, valueW + 2, this.y + 10, 8.5, "bold", t.text, "r");
      this.y += 16;
    });
    this.y += 6;
  }

  table(cols: Col[], rows: Row[], size = 8.2) {
    const t = this.theme;
    const pad = 4;
    const lh = size * 1.25;
    const sum = cols.reduce((s, c) => s + c.w, 0);
    const widths = cols.map((c) => (c.w / sum) * this.cw);
    // A heading word or a row number is never broken: narrow columns are widened to fit their longest heading word,
    // and the width comes from the columns that have some to spare.
    const mins = cols.map((c, i) => {
      const whole = [...c.title.split(" "), ...(c.title === "#" ? rows.map((r) => r.cells[i]) : [])];
      return Math.max(...whole.map((w) => textWidth(clean(w), "bold", size))) + pad * 2 + 1;
    });
    for (let pass = 0; pass < 4; pass++) {
      const deficit = widths.reduce((s, w, i) => s + Math.max(0, mins[i] - w), 0);
      if (deficit < 0.1) break;
      const spare = widths.reduce((s, w, i) => s + Math.max(0, w - mins[i]), 0);
      if (spare <= 0) break;
      const take = Math.min(1, deficit / spare);
      widths.forEach((w, i) => {
        widths[i] = w < mins[i] ? mins[i] : w - (w - mins[i]) * take;
      });
    }
    const headLines = cols.map((c, i) => wrap(c.title, "bold", size, widths[i] - pad * 2));
    const headH = Math.max(...headLines.map((l) => l.length)) * lh + 8;

    const measured = rows.map((row) => {
      const lines = row.cells.map((cell, i) => {
        const font: Font = row.bold || row.total ? "bold" : "regular";
        const room = widths[i] - pad * 2 - (i === 0 ? (row.indent ?? 0) : 0);
        const got = wrap(cell, font, size, room);
        if (got.length <= 6) return got;
        return [...got.slice(0, 5), fit(`${got[5]}…`, font, size, room)];
      });
      return { row, lines, h: Math.max(...lines.map((l) => l.length)) * lh + 6 };
    });

    const drawHead = () => {
      this.rect(this.mx, this.y, this.cw, headH, t.head);
      let x = this.mx;
      cols.forEach((c, i) => {
        headLines[i].forEach((line, k) => this.aligned(line, x + pad, widths[i] - pad * 2, this.y + 4 + size + k * lh - 1, size, "bold", white, c.align ?? "l"));
        x += widths[i];
      });
      this.y += headH;
    };

    // The heading row never sits alone: at least the first three rows go with it.
    this.ensure(headH + measured.slice(0, 3).reduce((s, m) => s + m.h, 0) + 4);
    drawHead();
    measured.forEach(({ row, lines, h }, idx) => {
      if (this.y + h > this.limit) {
        this.addPage(this.landscape);
        drawHead();
      }
      const fill = row.fill ?? (row.total ? t.tint : idx % 2 === 1 ? t.zebra : "");
      if (fill) this.rect(this.mx, this.y, this.cw, h, fill);
      let x = this.mx;
      lines.forEach((cellLines, i) => {
        const font: Font = row.bold || row.total ? "bold" : "regular";
        const indent = i === 0 ? (row.indent ?? 0) : 0;
        cellLines.forEach((line, k) =>
          this.aligned(line, x + pad + indent, widths[i] - pad * 2 - indent, this.y + 3 + size * 0.95 + k * lh, size, font, t.text, cols[i].align ?? "l")
        );
        x += widths[i];
      });
      this.hline(this.mx, this.mx + this.cw, this.y + h, row.total ? t.primary : t.line, row.total ? 0.9 : 0.4);
      this.y += h;
    });
    this.y += 10;
  }

  /** The written summary in a tinted box, kept together on one page when it fits. */
  summaryBox(title: string, lines: string[]) {
    const t = this.theme;
    const size = 9.5;
    const lh = size * 1.45;
    const wrapped = lines.map((line) => wrap(line, "regular", size, this.cw - 36));
    const height = wrapped.reduce((s, l) => s + l.length * lh + 6, 0) + 14;
    const room = this.page.h - this.mb - this.mt;
    // The heading goes with the box: 38 is the room the heading takes.
    this.ensure(Math.min(height + 38, room));
    this.h1(title);
    const boxed = this.y + height <= this.limit;
    if (boxed) {
      this.rect(this.mx, this.y, this.cw, height, t.tint);
      this.rect(this.mx, this.y, 3.5, height, t.primary);
    }
    this.y += 9;
    wrapped.forEach((parts) => {
      this.ensure(parts.length * lh + 6);
      this.text("•", this.mx + 12, this.y + size, size, "bold", t.primary);
      parts.forEach((part, i) => this.text(part, this.mx + 24, this.y + size + i * lh, size, "regular", t.text));
      this.y += parts.length * lh + 6;
    });
    this.y += 8;
  }

  /** Footer, page numbers and the running heading on every page after the first. */
  finish(footerLeft: string, runningTitle: string, runningRight: string) {
    const t = this.theme;
    this.pages.forEach((page, i) => {
      this.page = page;
      this.hline(this.mx, page.w - this.mx, page.h - 40, t.line, 0.5);
      this.text(fit(footerLeft, "regular", 7.5, page.w - this.mx * 2 - 70), this.mx, page.h - 28, 7.5, "regular", t.muted);
      this.aligned(`Page ${i + 1} of ${this.pages.length}`, this.mx, page.w - this.mx * 2, page.h - 28, 7.5, "regular", t.muted, "r");
      if (i > 0) {
        this.text(fit(runningTitle, "bold", 7.5, page.w - this.mx * 2 - 160), this.mx, 30, 7.5, "bold", t.primary);
        this.aligned(runningRight, this.mx, page.w - this.mx * 2, 30, 7.5, "regular", t.muted, "r");
        this.hline(this.mx, page.w - this.mx, 36, t.line, 0.5);
      }
    });
  }
}

const num = (v: number) => String(v);
const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "0%");

/** The bytes of a PDF holding the chosen report parts. */
export function buildReportPdf(data: ReportData, options: ReportOptions): Uint8Array<ArrayBuffer> {
  const theme = themeById(options.theme);
  const doc = new Layout(theme);
  const { elements: el, sections: sec, orientation } = options;
  const t = data.totals;
  const show = data.show;
  /** Keeps the cells whose column is shown. */
  const keep = <T,>(flags: boolean[], cells: T[]) => cells.filter((_, i) => flags[i]);
  const baseLandscape = orientation === "landscape";
  const wide = (needsWide: boolean) => baseLandscape || (orientation === "auto" && needsWide);

  doc.section(baseLandscape);
  const title = options.title.trim() || "Visit Report";
  if (el.cover) {
    const meta: [string, string][] = [["Report No.", options.number]];
    if (el.filters) data.filtersText.forEach((line) => meta.push([line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 2)]));
    else meta.push(["Period", data.period]);
    meta.push(["Created", `${options.createdAt}${options.createdBy ? ` by ${options.createdBy}` : ""}`]);
    doc.cover(title, data.period, meta);
  } else {
    doc.plainTitle(title, data.period);
    doc.note(`Report No. ${options.number}`);
    if (el.filters) data.filtersText.forEach((line) => doc.note(line));
  }

  if (el.keyFigures) {
    doc.h2("Key figures");
    doc.kpis([
      { label: "Visits counted", value: num(t.visits), sub: `${t.made} visits made` },
      { label: "Shops visited", value: num(t.shops), sub: `${t.coveragePct}% of ${t.shopsInScope}; ${t.shopsNotVisited} not visited` },
      { label: "Salesmen", value: num(t.salesmen), sub: `${t.days} working days` },
      ...(show.city || show.area
        ? [{ label: [show.city && "Cities", show.area && "Areas"].filter(Boolean).join(" / "), value: keep([show.city, show.area], [t.cities, t.areas]).join(" / ") }]
        : []),
      ...(show.outcome
        ? [
            { label: "Success rate", value: `${t.successRate}%`, sub: `${t.successful} Successful` },
            { label: "Satisfaction level", value: `${t.satisfactionLevel}%`, sub: `${t.satisfactory} Satisfactory` },
          ]
        : []),
      ...(show.status
        ? [
            { label: "Complaints", value: num(t.complaints) },
            { label: "Recovery visits", value: num(t.recovery) },
          ]
        : []),
    ]);
  }

  if (sec.summary && (show.status || show.outcome)) {
    doc.h1("Summary report");
    if (show.status) doc.h2("Visit Status");
    if (show.status && data.status.length === 0) doc.note("No visits match the chosen filters.");
    else if (show.status) {
      doc.table(
        [{ title: "Visit Status", w: 5 }, { title: "Visits", w: 1.4, align: "r" }, { title: "Share of visits", w: 1.8, align: "r" }],
        [...data.status.map((s) => ({ cells: [s.label, num(s.count), `${s.pct}%`] })), { cells: ["Total", num(t.visits), "100%"], total: true }]
      );
      if (el.charts) doc.bars(data.status.map((s) => ({ label: s.label, count: s.count })), t.visits);
    }
    if (show.outcome) doc.h2("Outcome");
    if (show.outcome && data.outcome.length === 0) doc.note("No visits match the chosen filters.");
    else if (show.outcome) {
      doc.table(
        [{ title: "Outcome", w: 5 }, { title: "Visits", w: 1.4, align: "r" }, { title: "Share of visits", w: 1.8, align: "r" }],
        [...data.outcome.map((s) => ({ cells: [s.label, num(s.count), `${s.pct}%`] })), { cells: ["Total", num(t.visits), "100%"], total: true }]
      );
      if (el.charts) doc.bars(data.outcome.map((s) => ({ label: s.label, count: s.count })), t.visits);
    }
  }

  if (sec.salesmen) {
    doc.section(wide(true));
    doc.h1("Salesman performance");
    if (data.salesmen.length === 0) doc.note("No visits match the chosen filters.");
    else {
      const sum = (pick: (s: (typeof data.salesmen)[number]) => number) => data.salesmen.reduce((a, s) => a + pick(s), 0);
      // Columns that come from a field left out of the report are dropped.
      const flags = [true, true, true, true, show.outcome, show.outcome, show.outcome, show.status, show.status, true, true, true];
      doc.table(
        keep<Col>(flags, [
          { title: "Salesman", w: 3 },
          { title: "Visits", w: 1, align: "r" },
          { title: "Days", w: 0.9, align: "r" },
          { title: "Per day", w: 1, align: "r" },
          { title: "Successful", w: 1.3, align: "r" },
          { title: "Success rate", w: 1.3, align: "r" },
          { title: "Satisfactory", w: 1.4, align: "r" },
          { title: "Complaints", w: 1.3, align: "r" },
          { title: "Recovery", w: 1.2, align: "r" },
          { title: "Total shops", w: 1.1, align: "r" },
          { title: "Visited shops", w: 1.3, align: "r" },
          { title: "Not visited", w: 1.3, align: "r" },
        ]),
        [
          ...data.salesmen.map((s) => ({
            cells: keep(flags, [s.name, num(s.visits), num(s.days), String(s.perDay), num(s.successful), `${s.successRate}%`, num(s.satisfactory), num(s.complaints), num(s.recovery), num(s.shopsTotal), num(s.shopsVisited), num(s.shopsNotVisited)]),
          })),
          {
            cells: keep(flags, ["All salesmen", num(t.visits), num(t.days), t.days ? String(Math.round((t.visits / t.days) * 10) / 10) : "0", num(t.successful), `${t.successRate}%`, num(t.satisfactory), num(sum((s) => s.complaints)), num(sum((s) => s.recovery)), num(t.shopsInScope), num(t.shops), num(t.shopsNotVisited)]),
            total: true,
          },
        ],
        7.8
      );
      doc.note("Total shops, Visited shops and Not visited count the shops of each salesman for the period.");
      if (el.charts && data.salesmen.length > 1) {
        doc.h2("Visits by salesman");
        doc.bars(data.salesmen.slice(0, 15).map((s) => ({ label: s.name, count: s.visits })), t.visits);
        if (data.salesmen.length > 15) doc.note(`Showing the 15 busiest of ${data.salesmen.length} salesmen.`);
      }
    }
  }

  if (sec.cities && (show.city || show.area)) {
    doc.section(wide(true));
    doc.h1(show.city && show.area ? "City and area wise" : show.city ? "City wise" : "Area wise");
    if (data.cities.length === 0) doc.note("No visits or shops match the chosen filters.");
    else {
      const rows: Row[] = [];
      const cover = (a: Pick<AreaRow, "shops" | "shopsTotal">) => (a.shopsTotal ? percent(a.shops, a.shopsTotal) : "-");
      const line = (name: string, a: AreaRow) => [name, num(a.visits), num(a.shops), num(a.shopsTotal), num(a.notVisited), cover(a)];
      if (show.city)
        data.cities.forEach((c) => {
          rows.push({ cells: line(c.city, c), bold: true, fill: theme.tint });
          if (el.areas && show.area) c.areas.forEach((a) => rows.push({ cells: line(a.area, a), indent: 12 }));
        });
      else {
        // Cities are left out: areas of the same name are added together.
        const merged = new Map<string, AreaRow>();
        data.cities.forEach((c) =>
          c.areas.forEach((a) => {
            const m = merged.get(a.area) ?? { area: a.area, visits: 0, shops: 0, shopsTotal: 0, notVisited: 0 };
            merged.set(a.area, { area: a.area, visits: m.visits + a.visits, shops: m.shops + a.shops, shopsTotal: m.shopsTotal + a.shopsTotal, notVisited: m.notVisited + a.notVisited });
          })
        );
        Array.from(merged.values())
          .sort((x, y) => y.visits - x.visits || x.area.localeCompare(y.area))
          .forEach((a) => rows.push({ cells: line(a.area, a) }));
      }
      const shopsTotal = data.cities.reduce((s, c) => s + c.shopsTotal, 0);
      rows.push({ cells: [show.city ? "All cities" : "All areas", num(t.visits), num(t.shops), num(shopsTotal), num(t.shopsNotVisited), shopsTotal ? percent(t.shops, shopsTotal) : "-"], total: true });
      doc.table(
        [
          { title: show.city && show.area ? "City / Area" : show.city ? "City" : "Area", w: 4 },
          { title: "Visits", w: 1.2, align: "r" },
          { title: "Shops visited", w: 1.6, align: "r" },
          { title: "Shops in selection", w: 1.9, align: "r" },
          { title: "Not visited", w: 1.4, align: "r" },
          { title: "Coverage", w: 1.3, align: "r" },
        ],
        rows
      );
      doc.note("Shops in selection are the shops of the chosen salesmen. Each is either visited or not visited. Coverage is shops visited out of shops in selection.");
    }
  }

  if (sec.log) {
    doc.section(wide(true));
    doc.h1("Detailed visit log");
    if (data.log.length === 0) doc.note("No visits match the chosen filters.");
    else {
      const place = [show.city, show.area];
      const flags = [true, true, true, show.city || show.area, true, show.status, show.outcome, el.notes];
      const cols = keep<Col>(flags, [
        { title: "#", w: 0.6, align: "r" },
        { title: "Date", w: 2 },
        { title: "Shop", w: 2.8 },
        { title: show.city && show.area ? "City / Area" : show.city ? "City" : "Area", w: 2.2 },
        { title: "Salesman", w: 1.8 },
        { title: "Purpose", w: 1.7 },
        { title: "Outcome", w: 1.8 },
        { title: "Notes", w: 3.4 },
      ]);
      doc.table(
        cols,
        data.log.map((r, i) => ({
          cells: keep(flags, [num(i + 1), r.date, r.shop, keep(place, [r.city, r.area]).join(" / "), r.salesman, r.purpose, r.outcome, r.notes || "-"]),
        })),
        7.6
      );
      doc.note(`${data.log.length} visits listed in date order.`);
    }
  }

  if (el.visited) {
    doc.section(wide(false));
    doc.h1("Visited shops in this period");
    if (data.visited.length === 0) doc.note("No shop in this selection was visited in the period.");
    else {
      const flags = [true, true, show.city, show.area, true, true, true, show.outcome];
      doc.table(
        keep<Col>(flags, [
          { title: "#", w: 0.7, align: "r" },
          { title: "Shop", w: 3 },
          { title: "City", w: 1.5 },
          { title: "Area", w: 1.6 },
          { title: "Salesman", w: 1.8 },
          { title: "Visits", w: 0.9, align: "r" },
          { title: "Last visit", w: 1.7 },
          { title: "Last outcome", w: 1.7 },
        ]),
        data.visited.map((r, i) => ({ cells: keep(flags, [num(i + 1), r.shop, r.city, r.area, r.salesman, num(r.visits), r.last, r.outcome]) })),
        7.8
      );
      doc.note(`${data.visited.length} of ${t.shopsInScope} shops had at least one visit made in the period.`);
    }
  }

  if (el.unvisited) {
    doc.section(wide(false));
    doc.h1("Not visited shops in this period");
    if (data.unvisited.length === 0) doc.note("Every shop in this selection was visited in the period.");
    else {
      const flags = [true, true, show.city, show.area, true, true];
      doc.table(
        keep<Col>(flags, [
          { title: "#", w: 0.7, align: "r" },
          { title: "Shop", w: 3.2 },
          { title: "City", w: 1.6 },
          { title: "Area", w: 1.8 },
          { title: "Salesman", w: 1.9 },
          { title: "Last visited", w: 1.5 },
        ]),
        data.unvisited.map((r, i) => ({ cells: keep(flags, [num(i + 1), r.shop, r.city, r.area, r.salesman, r.last]) })),
        7.8
      );
      doc.note(`${data.unvisited.length} of ${t.shopsInScope} shops had no visit made in the period.`);
    }
  }

  if (el.writtenSummary) {
    doc.section(wide(false));
    doc.summaryBox("Summary", data.summary);
    doc.note("This summary is generated from the figures in this report.");
  }

  doc.finish(`Meta Opti Connect  |  Report No. ${options.number}  |  Created ${options.createdAt}`, title, data.period);

  const pages = doc.pages;
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
  ];
  pages.forEach((page, i) => {
    const content = page.ops.join("\n");
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(page.w)} ${n(page.h)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`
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
