import type { OpenPositionRow } from '@/components/open-positions-panel';

function rowKey(row: Pick<OpenPositionRow, 'accountId' | 'ticket'>) {
  return `${row.accountId}:${row.ticket}`;
}

type AccountMeta = Pick<OpenPositionRow, 'displayName' | 'brokerName' | 'accountLogin'>;

function accountMetaFromRows(rows: OpenPositionRow[]): AccountMeta | undefined {
  for (const row of rows) {
    if (row.displayName?.trim() || row.brokerName?.trim() || row.accountLogin?.trim()) {
      return {
        displayName: row.displayName,
        brokerName: row.brokerName,
        accountLogin: row.accountLogin,
      };
    }
  }
  return undefined;
}

function withAccountMeta(row: OpenPositionRow, meta?: AccountMeta): OpenPositionRow {
  if (!meta) return row;
  return {
    ...row,
    displayName: row.displayName ?? meta.displayName,
    brokerName: row.brokerName?.trim() ? row.brokerName : meta.brokerName,
    accountLogin: row.accountLogin?.trim() ? row.accountLogin : meta.accountLogin,
  };
}

function asRow(payload: Record<string, unknown>, existing?: OpenPositionRow): OpenPositionRow | null {
  const accountId = String(payload.accountId ?? existing?.accountId ?? '');
  const ticket = Number(payload.ticket ?? existing?.ticket ?? 0);
  const symbol = String(payload.symbol ?? existing?.symbol ?? '').trim();
  const side = payload.side === 'SELL' ? 'SELL' : payload.side === 'BUY' ? 'BUY' : existing?.side;
  const volume = Number(payload.volume ?? existing?.volume ?? 0);
  const priceOpen = Number(payload.priceOpen ?? existing?.priceOpen ?? 0);
  if (!accountId || !ticket || !symbol || !side || volume <= 0 || priceOpen <= 0) {
    return existing ?? null;
  }
  return {
    accountId,
    displayName: (payload.displayName as string | undefined) ?? existing?.displayName,
    brokerName: String(payload.brokerName ?? existing?.brokerName ?? ''),
    accountLogin: String(payload.accountLogin ?? existing?.accountLogin ?? ''),
    // Snapshot rows carry the account status; live-monitor rows do not (their account is connected).
    connectionStatus: typeof payload.connectionStatus === 'string' ? payload.connectionStatus : undefined,
    ticket,
    symbol,
    side,
    volume,
    priceOpen,
    stopLoss: payload.stopLoss !== undefined ? Number(payload.stopLoss) : existing?.stopLoss,
    takeProfit: payload.takeProfit !== undefined ? Number(payload.takeProfit) : existing?.takeProfit,
    profit:
      payload.profit !== undefined && payload.profit !== null
        ? Number(payload.profit)
        : existing?.profit,
    priceCurrent: payload.priceCurrent !== undefined
      ? Number(payload.priceCurrent)
      : existing?.priceCurrent,
    liveMark: existing?.liveMark,
    liveBid: existing?.liveBid,
    liveAsk: existing?.liveAsk,
  };
}

/** Per-account REST/WS snapshot is authoritative — drop tickets no longer open on that account. */
export function replacePositionRowsForAccount(
  base: OpenPositionRow[],
  accountId: string,
  incoming: unknown[],
): OpenPositionRow[] {
  const scope = accountId.trim();
  if (!scope) return mergePositionRows(base, incoming);
  const removed = base.filter((row) => row.accountId === scope);
  const meta = accountMetaFromRows(removed);
  const withoutAccount = base.filter((row) => row.accountId !== scope);
  const merged = mergePositionRows(withoutAccount, incoming);
  if (!meta) return merged;
  return merged.map((row) => (row.accountId === scope ? withAccountMeta(row, meta) : row));
}

export function mergePositionRows(base: OpenPositionRow[], incoming: unknown[]): OpenPositionRow[] {
  const map = new Map(base.map((row) => [rowKey(row), row]));
  for (const item of incoming) {
    if (!item || typeof item !== 'object') continue;
    const payload = item as Record<string, unknown>;
    const accountId = String(payload.accountId ?? '');
    const ticket = Number(payload.ticket ?? 0);
    const key = `${accountId}:${ticket}`;
    const merged = asRow(payload, map.get(key));
    if (merged) map.set(key, merged);
  }
  return [...map.values()];
}

/** Apply MRPC `positions:profit` without requiring full row shape. */
export function patchPositionProfit(
  base: OpenPositionRow[],
  accountId: string,
  ticket: number,
  patch: { profit?: number; priceCurrent?: number; liveMark?: number },
): OpenPositionRow[] {
  if (!accountId || !ticket) return base;
  let changed = false;
  const next = base.map((row) => {
    if (row.accountId !== accountId || row.ticket !== ticket) return row;
    changed = true;
    return {
      ...row,
      ...(patch.profit !== undefined ? { profit: patch.profit } : {}),
      ...(patch.priceCurrent !== undefined ? { priceCurrent: patch.priceCurrent } : {}),
      ...(patch.liveMark !== undefined ? { liveMark: patch.liveMark } : {}),
    };
  });
  return changed ? next : base;
}

export function upsertPositionRow(base: OpenPositionRow[], payload: Record<string, unknown>): OpenPositionRow[] {
  const map = new Map(base.map((row) => [rowKey(row), row]));
  const accountId = String(payload.accountId ?? '');
  const ticket = Number(payload.ticket ?? 0);
  const merged = asRow(payload, map.get(`${accountId}:${ticket}`));
  if (merged) map.set(rowKey(merged), merged);
  return [...map.values()];
}

export function removePositionRow(base: OpenPositionRow[], accountId: string, ticket: number): OpenPositionRow[] {
  const key = `${accountId}:${ticket}`;
  return base.filter((row) => rowKey(row) !== key);
}

export type PendingOrderRow = {
  accountId: string;
  ticket: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  volume: number;
  priceOpen: number;
  stopLoss?: number;
  takeProfit?: number;
  displayName?: string;
  brokerName?: string;
  accountLogin?: string;
  orderType?: string;
  pending?: boolean;
};

function pendingKey(row: Pick<PendingOrderRow, 'accountId' | 'ticket'>) {
  return `${row.accountId}:${row.ticket}`;
}

function asPendingRow(payload: Record<string, unknown>, existing?: PendingOrderRow): PendingOrderRow | null {
  const accountId = String(payload.accountId ?? existing?.accountId ?? '');
  const ticket = Number(payload.ticket ?? existing?.ticket ?? 0);
  const symbol = String(payload.symbol ?? existing?.symbol ?? '').trim();
  const side = payload.side === 'SELL' ? 'SELL' : payload.side === 'BUY' ? 'BUY' : existing?.side;
  const volume = Number(payload.volume ?? existing?.volume ?? 0);
  const priceOpen = Number(payload.priceOpen ?? existing?.priceOpen ?? 0);
  if (!accountId || !ticket || !symbol || !side || volume <= 0 || priceOpen <= 0) {
    return existing ?? null;
  }
  return {
    accountId,
    ticket,
    symbol,
    side,
    volume,
    priceOpen,
    displayName: (payload.displayName as string | undefined) ?? existing?.displayName,
    brokerName: String(payload.brokerName ?? existing?.brokerName ?? ''),
    accountLogin: String(payload.accountLogin ?? existing?.accountLogin ?? ''),
    stopLoss: payload.stopLoss !== undefined ? Number(payload.stopLoss) : existing?.stopLoss,
    takeProfit: payload.takeProfit !== undefined ? Number(payload.takeProfit) : existing?.takeProfit,
    orderType: (payload.orderType as string | undefined) ?? existing?.orderType,
    pending: true,
  };
}

export function mergePendingRows(base: PendingOrderRow[], incoming: unknown[]): PendingOrderRow[] {
  const map = new Map(base.map((row) => [pendingKey(row), row]));
  for (const item of incoming) {
    if (!item || typeof item !== 'object') continue;
    const payload = item as Record<string, unknown>;
    const key = `${String(payload.accountId ?? '')}:${Number(payload.ticket ?? 0)}`;
    const merged = asPendingRow(payload, map.get(key));
    if (merged) map.set(pendingKey(merged), merged);
  }
  return [...map.values()];
}

/**
 * Full snapshot (all accounts): the result is exactly the incoming orders, so orders that are gone on MT5
 * disappear here too. Existing rows only fill fields the payload leaves out.
 */
export function replacePendingRows(base: PendingOrderRow[], incoming: unknown[]): PendingOrderRow[] {
  const existing = new Map(base.map((row) => [pendingKey(row), row]));
  return mergePendingRows([], incoming).map((row) => {
    const prev = existing.get(pendingKey(row));
    return prev ? { ...prev, ...row } : row;
  });
}

/** Replace one account's pending rows, keep other accounts (multi-terminal hydrate). */
export function mergePendingRowsForAccount(
  base: PendingOrderRow[],
  accountId: string,
  incoming: unknown[],
): PendingOrderRow[] {
  const scope = accountId.trim();
  if (!scope) return mergePendingRows(base, incoming);
  const without = base.filter((row) => row.accountId !== scope);
  return mergePendingRows(without, incoming);
}

export function removePendingRow(base: PendingOrderRow[], accountId: string, ticket: number): PendingOrderRow[] {
  const key = `${accountId}:${ticket}`;
  return base.filter((row) => pendingKey(row) !== key);
}

/**
 * False only when the snapshot says the account is not connected. Rows from the live monitor carry
 * no status (their account is connected), so missing means connected.
 */
export function positionAccountConnected(row: { connectionStatus?: string }): boolean {
  return !row.connectionStatus || row.connectionStatus === 'CONNECTED';
}
