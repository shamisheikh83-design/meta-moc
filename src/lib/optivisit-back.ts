// Keeps the phone or browser Back button inside the app while someone is signed in.
// The app is one page, so without this Back leaves it, which ends a short session.

const MARK = "ovBackDepth";
/**
 * How many Back presses in a row are caught. Browsers skip history entries that were added
 * without a tap or key press, so one cannot simply be re-added after each Back: a stock of
 * them is built up while the person is using the app.
 */
const STOCK = 20;

const depth = () => Number(window.history.state?.[MARK]) || 0;

// The browser's own method, so the router does not treat this as a page change.
const push = (level: number) =>
  History.prototype.pushState.call(window.history, { ...window.history.state, [MARK]: level }, "");

export function guardBackButton(onBack: () => void): () => void {
  let level = depth();

  const fill = () => {
    for (let next = depth() + 1; next <= STOCK; next++) push(next);
    level = depth();
  };
  const onUse = (event: Event) => {
    if (event.isTrusted) fill();
  };
  const onPop = () => {
    const wentBack = depth() < level;
    level = depth();
    if (!wentBack) return;
    if (level === 0) {
      push(1);
      level = 1;
    }
    onBack();
  };

  // Straight after signing in the tap still counts; otherwise wait for the next one.
  if (navigator.userActivation?.isActive) fill();
  window.addEventListener("popstate", onPop);
  window.addEventListener("pointerup", onUse, true);
  window.addEventListener("keydown", onUse, true);
  return () => {
    window.removeEventListener("popstate", onPop);
    window.removeEventListener("pointerup", onUse, true);
    window.removeEventListener("keydown", onUse, true);
  };
}

/** On sign-out: drop the stock, so Back works normally on the sign-in screen. */
export function releaseBackGuard() {
  const level = depth();
  if (level > 0) window.history.go(-level);
}

/** Closes the top open dialog, popup or drop-down, if there is one. */
export function closeTopOverlay(): boolean {
  const open = document.querySelector(
    ':is([role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"])[data-state="open"]'
  );
  if (!open) return false;
  // All of them close on Escape, topmost first.
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  return true;
}
