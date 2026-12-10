/** Tell open positions / pending panels to sync from API without full page reload. */
export const POSITIONS_REFRESH_EVENT = 'tradeai:positions-refresh';

export type PositionsRefreshDetail = { accountIds?: string[] };

export function notifyPositionsRefresh(accountIds?: string[]) {
  if (typeof window === 'undefined') return;
  const detail: PositionsRefreshDetail = accountIds?.length ? { accountIds } : {};
  window.dispatchEvent(new CustomEvent(POSITIONS_REFRESH_EVENT, { detail }));
}

export function syncPositionsConnection(
  conn: { requestSync: (accountId?: string) => void } | undefined,
  accountIds?: string[],
) {
  if (!conn) return;
  if (accountIds?.length) {
    for (const id of accountIds) conn.requestSync(id);
    return;
  }
  conn.requestSync();
}