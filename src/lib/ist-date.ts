const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function istDateKey(date = new Date()): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function istDateKeyDaysAgo(days: number): string {
  return istDateKey(new Date(Date.now() - days * 24 * 60 * 60 * 1000));
}