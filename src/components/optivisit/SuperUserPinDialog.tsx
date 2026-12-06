// The window that asks for a Super User PIN before something important is done.

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { matchSuperUserPin } from "@/lib/optivisit-access";
import { store } from "@/lib/optivisit-store";

const MAX_PIN_ATTEMPTS = 3;

/** Asks for a Super User PIN, twice in a row unless `steps` is 1 (the same Super User both times), before calling onConfirmed. */
export function SuperUserPinDialog({
  open,
  title,
  description,
  steps = 2,
  confirmLabel = "Delete",
  destructive = true,
  giveUpMessage = "Nothing was deleted.",
  onCancel,
  onConfirmed,
}: {
  open: boolean;
  title: string;
  description: string;
  /** How many times the PIN is asked: 2 (default, same Super User both times) or 1. */
  steps?: 1 | 2;
  confirmLabel?: string;
  /** Red confirm button, for actions that remove or replace something. */
  destructive?: boolean;
  /** Said after too many wrong PINs. */
  giveUpMessage?: string;
  onCancel: () => void;
  onConfirmed: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [pin, setPin] = useState("");
  const [firstMatch, setFirstMatch] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) return;
    setStep(1);
    setPin("");
    setFirstMatch(null);
    setError("");
    setAttempts(0);
  }, [open]);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    const match = await matchSuperUserPin(pin, store.getSettings().pinHash);
    setBusy(false);
    const ok = match !== null && (step === 1 || match === firstMatch);
    if (!ok) {
      const used = attempts + 1;
      if (used >= MAX_PIN_ATTEMPTS) {
        toast.error(`Too many wrong PIN attempts. ${giveUpMessage}`);
        onCancel();
        return;
      }
      setAttempts(used);
      setPin("");
      setError(
        step === 2 && match !== null
          ? "That PIN belongs to a different Super User. Use the same one."
          : `Wrong Super User PIN. ${MAX_PIN_ATTEMPTS - used} attempt${MAX_PIN_ATTEMPTS - used === 1 ? "" : "s"} left.`
      );
      return;
    }
    setError("");
    setPin("");
    if (step === 1 && steps === 2) {
      setFirstMatch(match);
      setStep(2);
    } else {
      onConfirmed();
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="w-[calc(100%-1rem)] max-w-sm rounded-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">{description}</p>
        <div className="space-y-2">
          <Label htmlFor="su-pin" className="text-xs">
            {steps === 1
              ? "Enter Super User PIN To Confirm"
              : step === 1
                ? "Step 1 of 2 - Enter Super User PIN"
                : "Step 2 of 2 - Enter Super User PIN Again To Confirm"}
          </Label>
          <Input
            key={step}
            id="su-pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            onKeyDown={(e) => { if (e.key === "Enter" && pin.length === 4) void submit(); }}
            placeholder="4-digit PIN"
            className="text-center tracking-[0.5em]"
          />
          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={onCancel}>Cancel</Button>
          <Button variant={destructive && (step === 2 || steps === 1) ? "destructive" : "default"} disabled={pin.length !== 4 || busy} onClick={() => void submit()}>
            {step === 2 || steps === 1 ? confirmLabel : "Continue"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
