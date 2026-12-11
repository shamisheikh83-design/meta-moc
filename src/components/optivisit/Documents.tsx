// Settings › Documents: troubleshooting chart, User Guide, User Manual and Change Log,
// each with a PDF to download. Only Super Users see them unless a document is allowed.
// The words themselves are in src/lib/docs.

import { useState, type CSSProperties, type ReactNode } from "react";
import { BookOpen, BookText, ChevronDown, Download, FileText, History, Package, Wrench, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { appDateKey, formatAppDateTime } from "@/lib/app-time";
import { versionHistory } from "@/lib/build-info";
import { buildDoc } from "@/lib/docs/build";
import { CHANGE_TYPES, RELEASES, changelogDoc, countByType, filterReleases, longDate, type ChangeType } from "@/lib/docs/changelog";
import { guide } from "@/lib/docs/guide";
import { manual } from "@/lib/docs/manual";
import { buildPdf } from "@/lib/docs/pdf";
import { troubleshooting } from "@/lib/docs/troubleshooting";
import type { Block, DocData, DocId } from "@/lib/docs/types";

const PARTS: { id: DocId; title: string; icon: LucideIcon; file: string; doc: () => DocData }[] = [
  { id: "troubleshooting", title: "Troubleshooting chart", icon: Wrench, file: "Troubleshooting", doc: () => troubleshooting },
  { id: "guide", title: "User Guide", icon: BookOpen, file: "User-Guide", doc: () => guide },
  { id: "manual", title: "User Manual", icon: BookText, file: "User-Manual", doc: manual },
  { id: "changelog", title: "Change Log", icon: History, file: "Change-Log", doc: () => changelogDoc() },
  { id: "build", title: "Build, Version & Serialization", icon: Package, file: "Build-and-Version", doc: buildDoc },
];

/** Make the PDF here on the device and hand it to the browser to save. */
function downloadPdf(docs: DocData[], name: string) {
  try {
    const now = new Date();
    const madeOn = formatAppDateTime(now, { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" });
    const url = URL.createObjectURL(new Blob([buildPdf(docs, madeOn)], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `MetaOptiConnect-${name}-${appDateKey(now)}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    toast.success("PDF saved to your downloads", { description: link.download });
  } catch {
    toast.error("Could not make the PDF");
  }
}

function Fold({
  title,
  hint,
  icon,
  action,
  children,
  className = "",
}: {
  title: string;
  hint?: string;
  icon?: ReactNode;
  /** A button beside the heading, usable while closed. */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={className}>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-9 min-w-0 flex-1 items-center gap-2 text-left">
          {icon}
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{title}</span>
            {hint && <span className="block text-[0.6875rem] text-muted-foreground">{hint}</span>}
          </span>
          <ChevronDown className={`ml-auto h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {action}
      </div>
      {open && <div className="mt-2">{children}</div>}
    </div>
  );
}

function Table({ head, rows, widths }: Extract<Block, { table: unknown }>["table"]) {
  // Many columns: a table that scrolls sideways. Two or three: stacked on phones, columns when there is room.
  if (head.length > 3)
    return (
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full min-w-[30rem] text-[0.6875rem]">
          <thead>
            <tr className="border-b bg-muted/40 text-muted-foreground">
              {head.map((h, i) => (
                <th key={h} className={`px-2 py-1.5 font-medium ${i ? "text-center" : "text-left"}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => (
              <tr key={row[0]}>
                {row.map((cell, i) => (
                  <td key={i} className={`px-2 py-1 ${i ? "text-center" : ""}`}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  const columns = (widths ?? head.map(() => 1)).map((w) => `minmax(0,${w}fr)`).join(" ");
  const row = "grid grid-cols-1 gap-x-3 gap-y-0.5 px-3 py-2 text-xs md:[grid-template-columns:var(--cols)]";
  return (
    <div className="overflow-hidden rounded-xl border" style={{ "--cols": columns } as CSSProperties}>
      <div className={`${row} hidden border-b bg-muted/40 font-medium text-muted-foreground md:grid`}>
        {head.map((h) => <span key={h}>{h}</span>)}
      </div>
      <ul className="divide-y">
        {rows.map((cells) => (
          <li key={cells[0]} className={row}>
            {cells.map((cell, i) => (
              <span key={i} className={i === 0 ? "font-semibold" : i === 1 && head.length === 3 ? "text-muted-foreground" : ""}>
                {i > 0 && head.length === 3 && <b className="md:hidden">{head[i]}: </b>}
                {cell}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <div className="space-y-2 text-xs leading-relaxed">
      {blocks.map((block, i) => {
        if ("p" in block) return <p key={i}>{block.p}</p>;
        if ("list" in block)
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {block.list.map((item) => <li key={item}>{item}</li>)}
            </ul>
          );
        if ("steps" in block)
          return (
            <ol key={i} className="list-decimal space-y-1 pl-5">
              {block.steps.map((item) => <li key={item}>{item}</li>)}
            </ol>
          );
        if ("note" in block)
          return (
            <p key={i} className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
              {block.note}
            </p>
          );
        return <Table key={i} {...block.table} />;
      })}
    </div>
  );
}

/** One closed heading per part of the document. */
function Sections({ doc }: { doc: DocData }) {
  return (
    <div className="divide-y rounded-xl border">
      {doc.sections.map((section) => (
        <Fold key={section.title} title={section.title} className="px-3 py-1">
          <div className="pb-2">
            <Blocks blocks={section.blocks} />
          </div>
        </Fold>
      ))}
    </div>
  );
}

const TONE: Record<ChangeType, string> = {
  New: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  Improved: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  Fixed: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
};

/** How many dates are shown before "Show older". */
const PAGE_SIZE = 5;

function ChangeLog() {
  const [type, setType] = useState<ChangeType | "All">("All");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const counts = countByType(RELEASES);
  const total = CHANGE_TYPES.reduce((sum, t) => sum + counts[t], 0);
  const found = filterReleases(RELEASES, type, query);
  const filtering = type !== "All" || !!query.trim();
  const latest = RELEASES[0];
  const versions = new Map(versionHistory().map((r) => [r.date, r.version]));

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Latest update: <b className="text-foreground">{longDate(latest.date)}</b>. {total} changes on {RELEASES.length} dates since{" "}
        {longDate(RELEASES[RELEASES.length - 1].date)}.
      </p>
      <div role="group" aria-label="Kind of change" className="flex flex-wrap gap-1.5">
        {(["All", ...CHANGE_TYPES] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={type === t}
            onClick={() => {
              setType(t);
              setLimit(PAGE_SIZE);
            }}
            className={`min-h-9 rounded-full border px-3 text-xs font-medium ${type === t ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted"}`}
          >
            {t} <span className="opacity-70">{t === "All" ? total : counts[t]}</span>
          </button>
        ))}
      </div>
      <Input
        aria-label="Search the change log"
        placeholder="Search the change log..."
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setLimit(PAGE_SIZE);
        }}
      />
      {found.length === 0 && <p className="py-2 text-center text-xs text-muted-foreground">No changes match.</p>}
      <ol className="space-y-2">
        {found.slice(0, limit).map((release) => (
          <li key={release.date} className="rounded-xl border p-3">
            <div className="flex flex-wrap items-center gap-x-2">
              <h4 className="text-xs font-bold">{longDate(release.date)}</h4>
              <span className="text-[0.6875rem] text-muted-foreground">Version {versions.get(release.date)}</span>
              {!filtering && release.date === latest.date && (
                <span className="rounded-full bg-primary px-2 py-0.5 text-[0.625rem] font-semibold text-primary-foreground">Latest</span>
              )}
            </div>
            <p className="mb-2 text-[0.6875rem] text-muted-foreground">{release.title}</p>
            <ul className="space-y-1.5">
              {release.changes.map((change) => (
                <li key={`${change.area}-${change.text}`} className="flex items-start gap-2 text-xs">
                  <span className={`w-16 shrink-0 rounded-full py-0.5 text-center text-[0.625rem] font-semibold ${TONE[change.type]}`}>{change.type}</span>
                  <span className="min-w-0">
                    <b>{change.area}:</b> {change.text}
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {found.length > limit && (
        <Button variant="outline" size="sm" className="w-full text-xs" onClick={() => setLimit((l) => l + PAGE_SIZE * 2)}>
          Show older ({found.length - limit} more dates)
        </Button>
      )}
    </div>
  );
}

export function Documents({ allowed }: { allowed: (permission: string) => boolean }) {
  const parts = PARTS.filter((part) => allowed(`docs.${part.id}`));
  if (parts.length === 0) return null;

  return (
    <section className="rounded-2xl border bg-card p-4">
      <Fold title="Documents" hint={parts.map((p) => p.title).join(", ")} icon={<FileText className="h-4 w-4 shrink-0 text-muted-foreground" />}>
        <div className="space-y-2">
          {parts.length > 1 && (
            <Button
              variant="outline"
              size="sm"
              className="w-full text-xs"
              onClick={() => downloadPdf(parts.map((p) => p.doc()), "Documents")}
            >
              <Download className="mr-1 h-3.5 w-3.5" /> Download all as one PDF
            </Button>
          )}
          {parts.map((part) => (
            <Fold
              key={part.id}
              title={part.title}
              icon={<part.icon className="h-4 w-4 shrink-0 text-muted-foreground" />}
              className="rounded-xl border px-3 py-1.5"
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 shrink-0 px-2 text-xs text-primary underline underline-offset-2"
                  aria-label={`Download PDF: ${part.title}`}
                  onClick={() => downloadPdf([part.doc()], part.file)}
                >
                  <Download className="mr-1 h-3.5 w-3.5" /> PDF
                </Button>
              }
            >
              {part.id === "changelog" ? <ChangeLog /> : <Sections doc={part.doc()} />}
            </Fold>
          ))}
        </div>
      </Fold>
    </section>
  );
}
