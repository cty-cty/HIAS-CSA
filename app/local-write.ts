// All participating tabs use the same lock, including readers at startup.
// file: and browsers without Web Locks still get the journal and value checks.
const JOURNAL = 'hias-pending-write-v1';
export type Write = [key: string, value: string];
type Change = [key: string, before: string | null, after: string];

export async function withStorageLock<T>(work: () => T): Promise<T> {
  if (navigator.locks && location.protocol !== 'file:') {
    return navigator.locks.request('hias-local-write-v1', work);
  }
  return work();
}

function requireValue(key: string, expected: string | null) {
  if (localStorage.getItem(key) !== expected) throw Error('Storage changed');
}

function rollback(raw: string, changes: Change[]) {
  // Undo in reverse order so every intermediate size previously fit the quota.
  for (const [key, before, after] of [...changes].reverse()) {
    requireValue(JOURNAL, raw);
    if (localStorage.getItem(key) === before) continue;
    requireValue(key, after);
    if (before === null) localStorage.removeItem(key);
    else localStorage.setItem(key, before);
    requireValue(key, before);
  }
  requireValue(JOURNAL, raw);
  localStorage.removeItem(JOURNAL);
  requireValue(JOURNAL, null);
}

export function recoverWrite(allowed: readonly string[]) {
  const raw = localStorage.getItem(JOURNAL);
  if (raw === null) return;
  const changes: unknown = JSON.parse(raw);
  if (
    !Array.isArray(changes) ||
    !changes.length ||
    changes.length > allowed.length ||
    !changes.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 3 &&
        allowed.includes(row[0]) &&
        (row[1] === null || typeof row[1] === 'string') &&
        typeof row[2] === 'string',
    ) ||
    new Set(changes.map((row) => row[0])).size !== changes.length
  ) {
    throw Error('Invalid recovery log');
  }
  rollback(raw, changes);
}

export function hasPendingWrite() {
  return localStorage.getItem(JOURNAL) !== null;
}

// Called inside withStorageLock. Removing the verified journal is the commit point.
// If rollback itself fails, leave the journal in place and refuse further writes.
export function writeBatch(entries: Write[]): 'saved' | 'failed' | 'pending' {
  if (hasPendingWrite()) return 'pending';
  const changes: Change[] = [];
  for (const [key, value] of entries) {
    const before = localStorage.getItem(key);
    if (before !== value) changes.push([key, before, value]);
  }
  if (!changes.length) return 'saved';
  const raw = changes.length > 1 ? JSON.stringify(changes) : null;
  try {
    if (raw !== null) localStorage.setItem(JOURNAL, raw);
    for (const [key, before, value] of changes) {
      requireValue(JOURNAL, raw);
      requireValue(key, before);
      localStorage.setItem(key, value);
    }
    for (const [key, value] of entries) requireValue(key, value);
    if (raw !== null) {
      requireValue(JOURNAL, raw);
      localStorage.removeItem(JOURNAL);
      requireValue(JOURNAL, null);
    }
    return 'saved';
  } catch {
    try {
      if (raw !== null && localStorage.getItem(JOURNAL) === raw)
        rollback(raw, changes);
      for (const [key, before] of changes) requireValue(key, before);
      return 'failed';
    } catch {
      return 'pending';
    }
  }
}
