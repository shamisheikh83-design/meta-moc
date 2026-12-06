// The steps before an import: what the file should look like, and what to do when headings are missing.

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { IMPORT_COLUMNS } from "@/lib/import-columns";

const BOX = "max-h-[90dvh] w-[calc(100%-1rem)] max-w-sm overflow-y-auto rounded-xl";

export function ImportHelpDialog({ open, onCancel, onNext }: { open: boolean; onCancel: () => void; onNext: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className={BOX}>
        <DialogHeader>
          <DialogTitle>Import retailers</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">Import columns: {IMPORT_COLUMNS.map((c) => c.label).join(", ")}</p>
        <table className="w-full rounded-lg border text-xs">
          <thead>
            <tr className="border-b bg-muted/40 text-muted-foreground">
              <th className="px-3 py-1.5 text-left font-medium">Column heading</th>
              <th className="px-3 py-1.5 text-left font-medium">Example</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {IMPORT_COLUMNS.map((c) => (
              <tr key={c.id}>
                <td className="px-3 py-1 font-semibold">{c.label}</td>
                <td className="px-3 py-1">{c.example}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[0.6875rem] text-muted-foreground">
          Put the headings in the first row of an Excel or CSV file, one shop per row. Category is A+, A, B or C.
        </p>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={onCancel}>Cancel</Button>
          <Button onClick={onNext}>Next</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function IncompleteImportDialog({
  file,
  onCancel,
  onIgnore,
}: {
  file: { name: string; missing: { id: string; label: string }[] } | null;
  onCancel: () => void;
  onIgnore: () => void;
}) {
  const noName = !!file?.missing.some((c) => c.id === "name");
  return (
    <Dialog open={!!file} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className={BOX}>
        <DialogHeader>
          <DialogTitle>Incomplete Import Format</DialogTitle>
        </DialogHeader>
        <p className="break-all text-xs text-muted-foreground">{file?.name} has no column heading for:</p>
        <ul className="flex flex-wrap gap-1.5">
          {file?.missing.map((c) => (
            <li key={c.id} className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
              {c.label}
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          {noName
            ? "The Name column is needed: without shop names nothing can be imported. Correct the file and import it again."
            : "Ignore and Import brings the shops in with these details left empty."}
        </p>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={onCancel}>Cancel</Button>
          <Button disabled={noName} onClick={onIgnore}>Ignore and Import</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
