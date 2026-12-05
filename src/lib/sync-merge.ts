// Combining changes made on this device with changes made elsewhere, so neither is lost.
// A "mark" of each record as it was at the last sync tells which side changed it.

/** Record id (or settings name) → short fingerprint of its contents at the last sync. */
export type Marks = Record<string, string>;

/** JSON with object keys in a fixed order: the cloud does not keep the order they were saved in. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object)
      .filter((k) => object[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(object[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function hash(value: unknown) {
  const text = stable(value);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

export const sameData = (a: unknown, b: unknown) => stable(a) === stable(b);

type Parts = { list: boolean; entries: Map<string, unknown> };

/** A list of records with ids, or an object of named values. Anything else can't be combined. */
function partsOf(value: unknown): Parts | null {
  if (Array.isArray(value)) {
    const entries = new Map<string, unknown>();
    for (const item of value) {
      const id = (item as { id?: unknown } | null)?.id;
      if (typeof id !== "string" || entries.has(id)) return null;
      entries.set(id, item);
    }
    return { list: true, entries };
  }
  if (value && typeof value === "object") return { list: false, entries: new Map(Object.entries(value)) };
  return null;
}

export function marksOf(value: unknown): Marks | null {
  const parts = partsOf(value);
  if (!parts) return null;
  return Object.fromEntries(Array.from(parts.entries, ([id, item]) => [id, hash(item)]));
}

/**
 * Three-way merge of this device's copy (`local`) with the cloud's (`remote`).
 * - Added on either side: kept.
 * - Deleted on one side and untouched on the other: deleted.
 * - Changed on one side: that change. Changed on both: this device's, as it is the one being saved.
 * Without marks from a last sync nothing can be told apart from "new", so everything is kept.
 */
export function mergeData(marks: Marks | null, local: unknown, remote: unknown): unknown {
  const mine = partsOf(local);
  const theirs = partsOf(remote);
  if (!mine || !theirs || mine.list !== theirs.list) return local;

  const was = (id: string) => (marks && Object.prototype.hasOwnProperty.call(marks, id) ? marks[id] : undefined);
  const merged = new Map<string, unknown>();

  // Records only the cloud has come first: lists keep their newest records at the top.
  theirs.entries.forEach((item, id) => {
    if (mine.entries.has(id)) return;
    if (was(id) !== hash(item)) merged.set(id, item); // new or changed there; otherwise deleted here
  });
  mine.entries.forEach((item, id) => {
    const before = was(id);
    if (!theirs.entries.has(id)) {
      if (before !== hash(item)) merged.set(id, item); // new or changed here; otherwise deleted there
      return;
    }
    const other = theirs.entries.get(id);
    merged.set(id, before !== undefined && hash(item) === before ? other : item);
  });

  return mine.list ? Array.from(merged.values()) : Object.fromEntries(merged);
}
