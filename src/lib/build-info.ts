// Version, build and serial numbers. They are worked out from the Change Log, so every update
// written there appears in the version history by itself.
//   Version  1.<release>  : one step for each dated release, counted from the first.
//   Build    <number>     : the total of changes recorded up to and including that release.
//   Serial   MOC-<version>-B<build>-<release date>

import { RELEASES, type Release } from "./docs/changelog";

export type VersionedRelease = Release & { version: string; build: number; serial: string };

export const MAJOR_VERSION = 1;

export function versionHistory(releases: Release[] = RELEASES): VersionedRelease[] {
  let build = 0;
  // Releases are kept newest first; numbering runs from the oldest.
  return [...releases]
    .reverse()
    .map((release, index) => {
      build += release.changes.length;
      const version = `${MAJOR_VERSION}.${index}`;
      const serial = `MOC-${version}-B${build}-${release.date.replace(/-/g, "")}`;
      return { ...release, version, build, serial };
    })
    .reverse();
}

export const currentRelease = () => versionHistory()[0];

// Filled in by vite.config.ts when the app is built.
declare const __BUILD_TIME__: string;
declare const __BUILD_COMMIT__: string;

/** When this copy of the app was built, and from which commit (empty when the builder cannot tell). */
export const buildStamp = () => ({
  time: typeof __BUILD_TIME__ === "string" ? __BUILD_TIME__ : "",
  commit: typeof __BUILD_COMMIT__ === "string" ? __BUILD_COMMIT__ : "",
});
