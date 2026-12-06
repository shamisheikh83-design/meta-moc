// What happens on a device after a Super User signs its account out remotely.

const K_NOTICE = "ov_logout_notice";

/** Remember, across the reload, to say why the sign-in screen is showing. */
export function noteLoggedOutRemotely() {
  sessionStorage.setItem(K_NOTICE, "1");
}

export function takeLoggedOutNotice() {
  const noted = sessionStorage.getItem(K_NOTICE) !== null;
  sessionStorage.removeItem(K_NOTICE);
  return noted;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Fetch a newer version of the app if one is published, and let it take over. */
async function installUpdate() {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (!registration) return;
  await registration.update();
  const next = registration.installing ?? registration.waiting;
  if (!next) return;
  await new Promise<void>((resolve) => {
    const check = () => (next.state === "activated" || next.state === "redundant") && resolve();
    next.addEventListener("statechange", check);
    check();
  });
}

/**
 * Reload on the newest version. Without internet there is nothing to fetch, so the page stays
 * as it is. Returns whether it is reloading.
 */
export async function reloadForUpdate(): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    await Promise.race([installUpdate(), wait(15_000)]);
  } catch {
    /* the reload below still fetches the newest page */
  }
  await wait(1000); // let anything just saved reach storage
  location.reload();
  return true;
}
