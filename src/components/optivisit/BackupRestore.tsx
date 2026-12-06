// Settings › Backup & Restore (Super Users): save settings or data to a file, and put a file back.

import { useRef, useState } from "react";
import { ChevronDown, DatabaseBackup, Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { appDateKey, formatAppDateTime, formatAppTime } from "@/lib/app-time";
import { backupUserIds, compareBackup, makeBackup, openBackup, restoreBackup, type Backup, type BackupKind } from "@/lib/backup";
import { accessStore } from "@/lib/optivisit-access";
import { SYNC_EVENT } from "@/lib/optivisit-sync";
import { SuperUserPinDialog } from "./SuperUserPinDialog";

const KINDS: { kind: BackupKind; title: string; about: string }[] = [
  {
    kind: "settings",
    title: "Settings",
    about: "Users and access levels, themes and view choices, app settings, products and categories, visit plans. Not visits, retailers or salesmen.",
  },
  { kind: "data", title: "Data", about: "All visits, retailers and salesmen." },
];

/** MetaOptiConnect-data-2026-12-06-1430.json (app clock). */
function fileName(kind: BackupKind, note = "") {
  const now = new Date();
  const clock = formatAppTime(now, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).replace(/\D/g, "");
  return `MetaOptiConnect-${kind}${note}-${appDateKey(now)}-${clock}.json`;
}

function download(kind: BackupKind, note?: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(makeBackup(kind))], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName(kind, note);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return link.download;
}

type Chosen = { backup: Backup; notes: string[]; name: string };

function RestoreDialog({ chosen, onClose }: { chosen: Chosen; onClose: () => void }) {
  const [keepCopy, setKeepCopy] = useState(true);
  const [busy, setBusy] = useState(false);
  const { backup } = chosen;
  const rows = compareBackup(backup);
  const userIds = backupUserIds(backup);
  const me = accessStore.getCurrentUserId();
  const signsOut = !!me && !!userIds && !userIds.includes(me);
  const saved = backup.createdAt && !Number.isNaN(Date.parse(backup.createdAt)) ? formatAppDateTime(backup.createdAt) : "unknown date";

  // The Super User PIN was asked before the file could be chosen.
  const restore = () => {
    if (busy) return;
    setBusy(true);
    try {
      if (keepCopy) download(backup.kind, "-before-restore");
      restoreBackup(backup);
      toast.success(backup.kind === "data" ? "Data restored" : "Settings restored");
      onClose();
      window.dispatchEvent(new CustomEvent(SYNC_EVENT)); // every screen reads the restored copy
    } catch {
      setBusy(false);
      toast.error("Could not restore everything. Free some space and restore the file again.");
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] max-w-sm overflow-y-auto rounded-xl">
        <DialogHeader>
          <DialogTitle>Restore {backup.kind === "data" ? "data" : "settings"}?</DialogTitle>
        </DialogHeader>
        <p className="break-all text-xs text-muted-foreground">
          {chosen.name} · saved {saved}
        </p>
        {rows.length > 0 && (
          <table className="w-full rounded-lg border text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                <th className="px-3 py-1.5 text-left font-medium">Records</th>
                <th className="px-3 py-1.5 text-right font-medium">In file</th>
                <th className="px-3 py-1.5 text-right font-medium">Here now</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
                <tr key={row.label}>
                  <td className="px-3 py-1.5">{row.label}</td>
                  <td className={`px-3 py-1.5 text-right tabular-nums ${row.inFile < row.now ? "font-semibold text-amber-600 dark:text-amber-400" : ""}`}>{row.inFile}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{row.now}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          The file replaces what is here now, on every device after sync. Anything added since the file was saved is removed.
          {signsOut ? " Your own account is not in the file, so you will be signed out." : ""}
        </p>
        {chosen.notes.map((note) => (
          <p key={note} className="text-xs text-muted-foreground">{note}</p>
        ))}
        <label className="flex items-center gap-2 text-xs">
          <Checkbox checked={keepCopy} onCheckedChange={(c) => setKeepCopy(c === true)} />
          First download a copy of what is here now
        </label>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" disabled={busy} onClick={restore}>Restore</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function BackupRestore() {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const wanted = useRef<BackupKind>("data");
  /** What was tapped, waiting for a Super User PIN. */
  const [asking, setAsking] = useState<{ action: "backup" | "restore"; kind: BackupKind } | null>(null);

  const unlocked = () => {
    if (!asking) return;
    const { action, kind } = asking;
    setAsking(null);
    if (action === "backup") {
      toast.success("Backup saved to your downloads", { description: download(kind) });
    } else {
      wanted.current = kind;
      fileRef.current?.click();
    }
  };

  const read = async (file: File) => {
    const result = openBackup(await file.text().catch(() => ""), wanted.current);
    if (!result.ok) return toast.error(result.error);
    setChosen({ backup: result.backup, notes: result.notes, name: file.name });
  };

  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 text-left">
        <DatabaseBackup className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Backup &amp; Restore</span>
          <span className="block text-[0.6875rem] text-muted-foreground">Super Users only · save to a file and put it back</span>
        </span>
        <ChevronDown className={`ml-auto h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void read(file);
              e.target.value = "";
            }}
          />
          <div className="grid gap-2 sm:grid-cols-2">
            {KINDS.map(({ kind, title, about }) => (
              <div key={kind} className="flex flex-col gap-2 rounded-xl border p-3">
                <h4 className="text-xs font-bold">{title}</h4>
                <p className="flex-1 text-[0.6875rem] text-muted-foreground">{about}</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button size="sm" className="h-9 text-xs" onClick={() => setAsking({ action: "backup", kind })}>
                    <Download className="mr-1 h-3.5 w-3.5" /> Backup {kind}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-9 text-xs"
                    onClick={() => setAsking({ action: "restore", kind })}
                  >
                    <Upload className="mr-1 h-3.5 w-3.5" /> Restore {kind}
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <p className="text-[0.625rem] text-muted-foreground">
            Keep these files private: a Settings file holds the accounts' PIN records, and a Data file holds shop and phone details.
            Login records are not part of either file.
          </p>
        </>
      )}

      <SuperUserPinDialog
        open={!!asking}
        steps={1}
        destructive={false}
        confirmLabel="Continue"
        giveUpMessage={asking?.action === "restore" ? "Nothing was restored." : "No backup was saved."}
        title={`${asking?.action === "restore" ? "Restore" : "Backup"} ${asking?.kind ?? ""}`}
        description={
          asking?.action === "restore"
            ? "Enter a Super User PIN, then choose the backup file."
            : "Enter a Super User PIN to save the backup file to your downloads."
        }
        onCancel={() => setAsking(null)}
        onConfirmed={unlocked}
      />

      {chosen && <RestoreDialog chosen={chosen} onClose={() => setChosen(null)} />}
    </section>
  );
}
