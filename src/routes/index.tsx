import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PinGate } from "@/components/optivisit/PinGate";
import { OptiVisitApp } from "@/components/optivisit/App";
import { restoreSignedInUser } from "@/lib/optivisit-access";
import { startSync } from "@/lib/optivisit-sync";
import { registerServiceWorker } from "@/lib/pwa";
import { openData, SAVE_FAILED_EVENT } from "@/lib/optivisit-db";
import { Button } from "@/components/ui/button";
import { releaseBackGuard } from "@/lib/optivisit-back";
import { noteSignIn, noteSignOut, uploadLoginRecords } from "@/lib/login-records";
import { noteLoggedOutRemotely, reloadForUpdate, takeLoggedOutNotice } from "@/lib/remote-logout";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Meta Opti Connect" },
      { name: "description", content: "Salesmen to Opticians Visit Recorder - Log salesmen visits to optician shops for engagement, complaints, marketing jobs, getting orders and awareness." },
      { property: "og:title", content: "Meta Opti Connect" },
      { property: "og:description", content: "Salesmen to Opticians Visit Recorder - Log salesmen visits to optician shops for engagement, complaints, marketing jobs, getting orders and awareness." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [ready, setReady] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [failed, setFailed] = useState(false);
  const [updating, setUpdating] = useState(false);

  // Say why the sign-in screen is showing, once it is.
  useEffect(() => {
    if (!ready || unlocked || updating || !takeLoggedOutNotice()) return;
    toast.info("A Super User logged you out", { description: "Sign in again to continue.", duration: 10_000 });
  }, [ready, unlocked, updating]);

  const lock = () => {
    noteSignOut();
    releaseBackGuard();
    setUnlocked(false);
  };
  /** Signed out remotely: load the newest version of the app before anyone signs in again. */
  const logOutForUpdate = () => {
    noteLoggedOutRemotely();
    setUpdating(true);
    lock();
    // While reloading, stay put: the message belongs on the page that comes back.
    void reloadForUpdate().then((reloading) => !reloading && setUpdating(false));
  };

  useEffect(() => {
    let cancelled = false;
    let stop: (() => void) | undefined;
    // Saved data has to be open before anything reads or syncs it.
    openData().then(
      () => {
        if (cancelled) return;
        stop = startSync();
        void uploadLoginRecords(); // e.g. a sign-out made without internet
        registerServiceWorker();
        setUnlocked(restoreSignedInUser());
        setReady(true);
      },
      () => {
        if (!cancelled) setFailed(true);
      }
    );

    const onSaveFailed = () =>
      toast.error("Could not save on this device", { id: "ov-save", description: "Check free space, then reopen the app." });
    window.addEventListener(SAVE_FAILED_EVENT, onSaveFailed);
    return () => {
      cancelled = true;
      window.removeEventListener(SAVE_FAILED_EVENT, onSaveFailed);
      stop?.();
    };
  }, []);

  if (failed)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm font-semibold">App data could not be opened</p>
        <p className="text-xs text-muted-foreground">Nothing has been changed. Close the app fully and open it again.</p>
        <Button size="sm" onClick={() => location.reload()}>Try again</Button>
      </div>
    );

  if (!ready) return null;

  if (updating)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="text-sm font-semibold">A Super User logged you out</p>
        <p className="text-xs text-muted-foreground">Loading the latest version of the app…</p>
      </div>
    );

  return (
    <>
      {unlocked ? (
        <OptiVisitApp onLock={lock} onLoggedOut={logOutForUpdate} />
      ) : (
        <PinGate
          onUnlock={() => {
            noteSignIn();
            setUnlocked(true);
          }}
        />
      )}
      <Toaster position="top-center" />
    </>
  );
}
