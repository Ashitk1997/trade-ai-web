'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CandlestickChart, LoaderCircle, LogOut, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { BulkModifySlDialog } from './bulk-modify-sl-dialog';
import { ModifyOrderDialog, type ModifyOrderTarget } from './modify-order-dialog';
import { brokerAccountLabel, brokerAccountTitle } from '@/lib/broker-account-label';
import { parseCloseLotsInput, partialPercentOf } from '@/lib/close-volume';
import { POSITIONS_STRUCTURE_POLL_MS } from '@/lib/positions-poll';
import { useHybridOpenPositions } from '@/hooks/use-hybrid-open-positions';
import { notifyPositionsRefresh } from '@/lib/positions-refresh-bus';
import { positionAccountConnected } from '@/lib/positions-merge';

export type OpenPositionRow = {
  accountId: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  /** Account status from the snapshot. Missing on live-monitor rows (those accounts are connected). */
  connectionStatus?: string;
  ticket: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  volume: number;
  priceOpen: number;
  /** Broker mark from sync or OnPositionProfit (fallback when tick SSE is down). */
  priceCurrent?: number;
  stopLoss?: number;
  takeProfit?: number;
  profit?: number;
  /** Filled from tick stream — exit mark for this side (bid if BUY, ask if SELL). */
  liveMark?: number;
  liveBid?: number;
  liveAsk?: number;
};

type OpenPositionsResponse = {
  positions: OpenPositionRow[];
  summary: {
    totalPositions: number;
    totalFloatingProfit: number;
    totalBalance?: number;
    totalEquity?: number;
    connectedAccounts?: number;
    currency?: string;
    ownerId?: string;
    ownerEmail?: string;
  };
};

export type OpenPositionsSnapshot = OpenPositionsResponse['summary'];

export type PositionsGroupBy = 'flat' | 'account' | 'strategy';

type AutoTradeSessionRow = {
  accountId: string;
  strategyId: string;
  enabled?: boolean;
};

function formatPrice(value: number) {
  if (value >= 100) return value.toFixed(2);
  if (value >= 1) return value.toFixed(3);
  return value.toFixed(5);
}

function strategyLabel(id: string) {
  return id.replaceAll('_', ' ');
}

type PositionGroup = {
  id: string;
  title: string;
  rows: OpenPositionRow[];
  accountId?: string;
  floatingProfit: number;
};

function sumFloatingProfit(rows: OpenPositionRow[]) {
  return rows.reduce((total, row) => total + (row.profit ?? 0), 0);
}

function FloatingPnlChip({
  value,
  size = 'md',
  label,
}: {
  value: number;
  size?: 'lg' | 'md';
  label?: string;
}) {
  const tone = value >= 0 ? 'pos' : 'neg';
  const amount = `${value >= 0 ? '+' : ''}${value.toFixed(2)}`;
  return (
    <span className={`open-positions-pnl-chip open-positions-pnl-chip-${size} ${tone}`}>
      {label ? <span className="open-positions-pnl-chip-label">{label}</span> : null}
      <strong>{amount}</strong>
    </span>
  );
}

function PositionTable({
  rows,
  compact,
  wideTable,
  showStrategy,
  strategyForAccount,
  allowManualClose,
  closingTicket,
  tickLive,
  hasTickEstimates,
  mrpcLive,
  onRequestClose,
  onRequestModify,
}: {
  rows: OpenPositionRow[];
  compact: boolean;
  wideTable: boolean;
  showStrategy: boolean;
  strategyForAccount: Record<string, string | undefined>;
  allowManualClose: boolean;
  closingTicket: number | null;
  tickLive: boolean;
  hasTickEstimates: boolean;
  mrpcLive: boolean;
  onRequestClose: (row: OpenPositionRow) => void;
  onRequestModify: (row: OpenPositionRow) => void;
}) {
  return (
    <table
      className={`open-positions-table${showStrategy ? ' has-strategy-col' : ''}${wideTable ? ' open-positions-table-wide' : ''}`}
    >
      <thead>
        <tr>
          {showStrategy && <th>Strategy</th>}
          <th>Account</th>
          <th>Ticket</th>
          <th>Symbol</th>
          <th>Side</th>
          <th>Vol</th>
          <th>Entry</th>
          <th>Live</th>
          <th>SL</th>
          <th>TP</th>
          <th>P/L</th>
          {allowManualClose && <th aria-label="Actions"> </th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={`${row.accountId}-${row.ticket}`}>
            {showStrategy && (
              <td>{strategyForAccount[row.accountId] ? strategyLabel(strategyForAccount[row.accountId]!) : '—'}</td>
            )}
            <td className="open-positions-account-cell" title={brokerAccountLabel(row)}>
              {compact ? (
                row.accountLogin || '—'
              ) : (
                <>
                  <span className="open-positions-account-name">{brokerAccountTitle(row)}</span>
                  {row.accountLogin ? (
                    <span className="open-positions-account-login">{row.accountLogin}</span>
                  ) : null}
                  {!positionAccountConnected(row) ? (
                    <span className="open-positions-account-offline" title="This account is not connected: prices are the last known values.">
                      Disconnected · last known
                    </span>
                  ) : null}
                </>
              )}
            </td>
            <td>{row.ticket}</td>
            <td>
              <strong>{row.symbol}</strong>
            </td>
            <td className={row.side === 'BUY' ? 'pos' : 'neg'}>{row.side}</td>
            <td>{row.volume}</td>
            <td>{formatPrice(row.priceOpen)}</td>
            <td className="open-positions-live-cell">
              {row.liveMark !== undefined ? (
                <span
                  className={`open-positions-live-mark${tickLive ? ' is-streaming' : ''}`}
                  title={
                    hasTickEstimates
                      ? 'Live price: MetaRPC OnSymbolTick (SSE)'
                      : mrpcLive
                        ? 'Live mark from MetaRPC OnPositionProfit'
                        : 'Mark from last sync — waiting for MetaRPC stream'
                  }
                >
                  {formatPrice(row.liveMark)}
                  {!compact && row.liveBid !== undefined && row.liveAsk !== undefined ? (
                    <small className="open-positions-live-bidask">
                      {formatPrice(row.liveBid)} / {formatPrice(row.liveAsk)}
                    </small>
                  ) : null}
                </span>
              ) : (
                '—'
              )}
            </td>
            <td>{row.stopLoss ? formatPrice(row.stopLoss) : '—'}</td>
            <td>{row.takeProfit ? formatPrice(row.takeProfit) : '—'}</td>
            <td className="open-positions-pl-cell">
              {row.profit !== undefined ? (
                compact ? (
                  <span
                    className={`open-positions-pl-plain ${row.profit >= 0 ? 'pos' : 'neg'}${tickLive ? ' is-streaming' : ''}`}
                  >
                    {row.profit >= 0 ? '+' : ''}
                    {row.profit.toFixed(2)}
                  </span>
                ) : (
                  <span className={mrpcLive ? 'open-positions-pl-streaming' : undefined}>
                    <FloatingPnlChip value={row.profit} size="md" />
                  </span>
                )
              ) : (
                '—'
              )}
            </td>
            {allowManualClose && (
              <td>
                <div className="open-positions-actions" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="open-positions-exit-btn"
                  disabled={closingTicket !== null}
                  onClick={() => onRequestModify(row)}
                >
                  <SlidersHorizontal size={12} /> Modify
                </button>
                <button
                  type="button"
                  className="open-positions-exit-btn"
                  disabled={closingTicket !== null}
                  aria-busy={closingTicket === row.ticket}
                  onClick={() => onRequestClose(row)}
                >
                  {closingTicket === row.ticket ? (
                    <LoaderCircle size={12} className="spin" />
                  ) : (
                    <>
                      <LogOut size={12} /> Exit
                    </>
                  )}
                </button>
                </div>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function OpenPositionsPanel({
  accountId,
  pollMs = POSITIONS_STRUCTURE_POLL_MS,
  compact = false,
  title = 'Open positions',
  groupBy = 'flat',
  wideTable = false,
  allowManualClose = true,
  onSummary,
}: {
  accountId?: string;
  pollMs?: number;
  compact?: boolean;
  title?: string;
  groupBy?: PositionsGroupBy;
  wideTable?: boolean;
  allowManualClose?: boolean;
  onSummary?: (summary: OpenPositionsSnapshot, rows: OpenPositionRow[]) => void;
}) {
  const { rows, summary, loading, refreshing, error, updatedAt, tickLive, positionsWsLive, hasTickEstimates, reload } =
    useHybridOpenPositions({
    accountId,
    onSummary,
  });
  const mrpcLive = tickLive;
  const [actionMsg, setActionMsg] = useState('');
  const [strategyForAccount, setStrategyForAccount] = useState<Record<string, string>>({});
  const [closeTarget, setCloseTarget] = useState<OpenPositionRow | null>(null);
  const [closeLots, setCloseLots] = useState('');
  const [confirmCloseAll, setConfirmCloseAll] = useState(false);
  const [confirmCloseAccount, setConfirmCloseAccount] = useState<{
    accountId: string;
    title: string;
    count: number;
  } | null>(null);
  const [closingAll, setClosingAll] = useState(false);
  const [closingAccountId, setClosingAccountId] = useState<string | null>(null);
  const [closingTicket, setClosingTicket] = useState<number | null>(null);
  const [modifyTarget, setModifyTarget] = useState<ModifyOrderTarget | null>(null);
  const [bulkModifyOpen, setBulkModifyOpen] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      const response = await fetch('/api/auto-trade', { cache: 'no-store' });
      const payload = (await response.json()) as AutoTradeSessionRow[] | { message?: string };
      if (!response.ok || !Array.isArray(payload)) return;
      const map: Record<string, string> = {};
      for (const row of payload) {
        if (row.accountId && row.strategyId) map[row.accountId] = row.strategyId;
      }
      setStrategyForAccount(map);
    } catch {
      /* optional */
    }
  }, []);

  const requestClose = useCallback((row: OpenPositionRow) => {
    setCloseTarget(row);
    setCloseLots('');
  }, []);

  const requestModify = useCallback((row: OpenPositionRow) => {
    setModifyTarget({
      accountId: row.accountId,
      displayName: row.displayName,
      brokerName: row.brokerName,
      accountLogin: row.accountLogin,
      ticket: row.ticket,
      symbol: row.symbol,
      side: row.side,
      priceOpen: row.priceOpen,
      stopLoss: row.stopLoss,
      takeProfit: row.takeProfit,
      pending: false,
    });
  }, []);

  const confirmClosePosition = useCallback(async () => {
    if (!closeTarget) return;
    const row = closeTarget;
    const volume = parseCloseLotsInput(closeLots, row.volume);
    if (volume === null) {
      setActionMsg('Enter valid lots (0.01 up to open size, or full).');
      return;
    }
    setClosingTicket(row.ticket);
    setActionMsg('');
    try {
      const response = await fetch(`/api/brokers/accounts/${encodeURIComponent(row.accountId)}/close-position`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticket: row.ticket, volume }),
      });
      const payload = (await response.json()) as { message?: string };
      if (!response.ok) {
        setActionMsg(typeof payload.message === 'string' ? payload.message : 'Could not close position.');
        return;
      }
      setCloseTarget(null);
      setActionMsg(
        volume === 0 ? `Position #${row.ticket} fully closed at market.` : `Closed ${volume} lots on #${row.ticket}.`,
      );
      notifyPositionsRefresh([row.accountId]);
      await reload(true);
    } catch {
      setActionMsg('Close request failed.');
    } finally {
      setClosingTicket(null);
    }
  }, [closeLots, closeTarget, reload]);

  const runBulkClose = useCallback(
    async (body: { accountIds?: string[]; volumePercent?: number }) => {
      setActionMsg('');
      const scopedAccount = body.accountIds?.length === 1 ? body.accountIds[0] : null;
      if (scopedAccount) setClosingAccountId(scopedAccount);
      else if (!body.accountIds) setClosingAll(true);
      try {
        const payloadBody: Record<string, unknown> = { ...body };
        if (accountId && !body.accountIds) payloadBody.accountIds = [accountId];
        const response = await fetch('/api/brokers/accounts/close-positions/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payloadBody),
        });
        const payload = (await response.json()) as {
          message?: string;
          outcomes?: { ok: boolean }[];
          elapsedMs?: number;
        };
        if (!response.ok) {
          setActionMsg(typeof payload.message === 'string' ? payload.message : 'Bulk close failed.');
          return;
        }
        const ok = payload.outcomes?.filter((o) => o.ok).length ?? 0;
        const pct = body.volumePercent ? ` (${Math.round(body.volumePercent * 100)}% each)` : '';
        setActionMsg(`Closed ${ok} position${ok === 1 ? '' : 's'}${pct}.`);
        await reload(true);
      } catch {
        setActionMsg('Bulk close request failed.');
      } finally {
        setClosingAll(false);
        setClosingAccountId(null);
      }
    },
    [accountId, reload],
  );

  const confirmCloseAllPositions = useCallback(async () => {
    if (rows.length === 0) return;
    setClosingAll(true);
    setActionMsg('');
    try {
      const body: Record<string, unknown> = {};
      if (accountId) body.accountIds = [accountId];
      const response = await fetch('/api/brokers/accounts/close-positions/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as { message?: string; outcomes?: { ok: boolean }[]; elapsedMs?: number };
      if (!response.ok) {
        setActionMsg(typeof payload.message === 'string' ? payload.message : 'Could not close all positions.');
        return;
      }
      const ok = payload.outcomes?.filter((o) => o.ok).length ?? 0;
      setConfirmCloseAll(false);
      setActionMsg(`Closed ${ok} position${ok === 1 ? '' : 's'} at market.`);
      await reload(true);
    } catch {
      setActionMsg('Bulk close request failed.');
    } finally {
      setClosingAll(false);
    }
  }, [accountId, reload, rows.length]);

  const confirmCloseAccountPositions = useCallback(async () => {
    if (!confirmCloseAccount) return;
    setClosingAccountId(confirmCloseAccount.accountId);
    setActionMsg('');
    try {
      const response = await fetch('/api/brokers/accounts/close-positions/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountIds: [confirmCloseAccount.accountId] }),
      });
      const payload = (await response.json()) as { message?: string; outcomes?: { ok: boolean }[] };
      if (!response.ok) {
        setActionMsg(typeof payload.message === 'string' ? payload.message : 'Could not close account positions.');
        return;
      }
      const ok = payload.outcomes?.filter((o) => o.ok).length ?? 0;
      setConfirmCloseAccount(null);
      setActionMsg(
        `Closed ${ok} position${ok === 1 ? '' : 's'} on ${confirmCloseAccount.title} at market.`,
      );
      await reload(true);
    } catch {
      setActionMsg('Account exit failed.');
    } finally {
      setClosingAccountId(null);
    }
  }, [confirmCloseAccount, reload]);

  useEffect(() => {
    void loadSessions();
    const timer = window.setInterval(() => void loadSessions(), pollMs);
    return () => window.clearInterval(timer);
  }, [loadSessions, pollMs]);

  const groups = useMemo((): PositionGroup[] => {
    if (groupBy === 'flat') {
      const accountIds = new Set(rows.map((row) => row.accountId));
      if (!compact && accountIds.size > 1) {
        const map = new Map<string, PositionGroup>();
        for (const row of rows) {
          const id = row.accountId;
          const title = brokerAccountLabel(row);
          const bucket = map.get(id) ?? { id, title, rows: [], accountId: id, floatingProfit: 0 };
          bucket.rows.push(row);
          map.set(id, bucket);
        }
        return [...map.values()]
          .sort((a, b) => a.title.localeCompare(b.title))
          .map((group) => ({ ...group, floatingProfit: sumFloatingProfit(group.rows) }));
      }
      const soleAccount = accountIds.size === 1 ? rows[0]?.accountId : undefined;
      return [
        {
          id: 'all',
          title: '',
          rows,
          accountId: soleAccount,
          floatingProfit: sumFloatingProfit(rows),
        },
      ];
    }
    const map = new Map<string, PositionGroup>();
    for (const row of rows) {
      let id: string;
      let title: string;
      let accountId: string | undefined;
      if (groupBy === 'account') {
        id = row.accountId;
        title = brokerAccountLabel(row);
        accountId = row.accountId;
      } else {
        const sid = strategyForAccount[row.accountId];
        id = sid ?? '__manual__';
        title = sid ? strategyLabel(sid) : 'Manual / other';
      }
      const bucket = map.get(id) ?? { id, title, rows: [], accountId, floatingProfit: 0 };
      bucket.rows.push(row);
      map.set(id, bucket);
    }
    return [...map.values()]
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((group) => ({ ...group, floatingProfit: sumFloatingProfit(group.rows) }));
  }, [compact, groupBy, rows, strategyForAccount]);

  const showStrategyColumn = !compact && groupBy !== 'strategy';

  const showBody = rows.length > 0;
  const showInitialLoad = loading && rows.length === 0 && !error;
  const showEmpty = rows.length === 0 && !loading && !error;

  return (
    <div className={`open-positions-wrap${compact ? ' compact' : ''}`}>
      {!compact && title && (
        <header className="open-positions-title-row">
          <h2 className="open-positions-title">{title}</h2>
        </header>
      )}
      {showBody ? (
        <div className="open-positions-meta">
          <div className="open-positions-meta-start">
            <span className="position-count">
              {summary.totalPositions} POSITION{summary.totalPositions === 1 ? '' : 'S'}
            </span>
            <FloatingPnlChip value={summary.totalFloatingProfit} size="lg" label="Total floating P/L" />
            {positionsWsLive ? (
              <span
                className={`open-positions-live-tag${mrpcLive ? ' is-streaming' : ''}`}
                title="Positions & P/L stream: MetaRPC OnTrade + OnPositionProfit → app WebSocket"
              >
                {mrpcLive ? 'MetaRPC live' : 'MetaRPC connecting…'}
              </span>
            ) : null}
          </div>
          <div className="open-positions-meta-actions">
            <button
              type="button"
              className={`tv-chart-btn${refreshing ? ' is-refreshing' : ''}`}
              onClick={() => void reload(true)}
              disabled={refreshing}
              title="Refresh positions"
            >
              <RefreshCw size={12} className={refreshing ? 'spin' : undefined} /> Refresh
            </button>
            {allowManualClose ? (
              <>
                <button
                  type="button"
                  className="tv-chart-btn"
                  disabled={closingAll || closingTicket !== null || refreshing}
                  onClick={() => setBulkModifyOpen(true)}
                  title="Set the same SL/TP on every open position"
                >
                  <SlidersHorizontal size={12} /> Set all SL
                </button>
                <button
                  type="button"
                  className="tv-chart-btn"
                  disabled={closingAll || closingTicket !== null || refreshing}
                  onClick={() => {
                    if (window.confirm('Close 25% of each open position on every account?')) {
                      void runBulkClose({ ...(accountId ? { accountIds: [accountId] } : {}), volumePercent: 0.25 });
                    }
                  }}
                  title="Partial close 25% on every open ticket"
                >
                  25% out all
                </button>
                <button
                  type="button"
                  className="tv-chart-btn"
                  disabled={closingAll || closingTicket !== null || refreshing}
                  onClick={() => {
                    if (window.confirm('Close 50% of each open position on every account?')) {
                      void runBulkClose({ ...(accountId ? { accountIds: [accountId] } : {}), volumePercent: 0.5 });
                    }
                  }}
                  title="Partial close 50% on every open ticket"
                >
                  50% out all
                </button>
                <button
                  type="button"
                  className="tv-chart-btn tv-chart-btn-danger"
                  disabled={closingAll || closingTicket !== null || refreshing}
                  onClick={() => setConfirmCloseAll(true)}
                  title="Close every open position at market"
                >
                  <LogOut size={12} /> Close all
                </button>
              </>
            ) : null}
          </div>
          <div className="open-positions-meta-end">
            {updatedAt ? (
              <span className="open-positions-time">Updated {updatedAt.toLocaleTimeString()}</span>
            ) : (
              <span className="open-positions-time open-positions-time-placeholder" aria-hidden>
                —
              </span>
            )}
          </div>
        </div>
      ) : null}
      {actionMsg ? (
        <p className="broker-alert open-positions-action-msg" role="status">
          {actionMsg}
        </p>
      ) : null}
      {error && rows.length === 0 ? <p className="broker-alert open-positions-load-error" role="status">{error}</p> : null}
      {showInitialLoad ? (
        <div className="open-positions-loading">
          <LoaderCircle size={16} className="spin" /> Syncing MT5 positions…
        </div>
      ) : null}
      {showEmpty ? (
        <div className="empty-positions open-positions-empty-in-wrap">
          <span className="positions-icon">
            <CandlestickChart size={18} />
          </span>
          <div>
            <strong>No open positions</strong>
            <p>Manual or auto trades on connected MT5 accounts appear here in real time.</p>
          </div>
          <span className="position-count">0 POSITIONS</span>
        </div>
      ) : null}
      {showBody && groups.map((group) => (
        <div key={group.id} className="open-positions-group">
          {(groupBy !== 'flat' || group.title) && (
            <div className="open-positions-group-head">
              <div className="open-positions-group-head-main">
                <h3 className="open-positions-group-title">
                  {group.title} · {group.rows.length} position{group.rows.length === 1 ? '' : 's'}
                </h3>
                {group.accountId ? (
                  <FloatingPnlChip value={group.floatingProfit} size="md" label="Account P/L" />
                ) : (
                  <FloatingPnlChip value={group.floatingProfit} size="md" label="Group P/L" />
                )}
              </div>
              {allowManualClose && group.accountId ? (
                <div className="open-positions-actions" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="tv-chart-btn"
                    disabled={closingAll || closingTicket !== null || refreshing || closingAccountId === group.accountId}
                    onClick={() => {
                      if (
                        window.confirm(`Close 25% of each open position on ${group.title}?`)
                      ) {
                        void runBulkClose({ accountIds: [group.accountId!], volumePercent: 0.25 });
                      }
                    }}
                  >
                    25% out
                  </button>
                  <button
                    type="button"
                    className="tv-chart-btn"
                    disabled={closingAll || closingTicket !== null || refreshing || closingAccountId === group.accountId}
                    onClick={() => {
                      if (window.confirm(`Close 50% of each open position on ${group.title}?`)) {
                        void runBulkClose({ accountIds: [group.accountId!], volumePercent: 0.5 });
                      }
                    }}
                  >
                    50% out
                  </button>
                  <button
                    type="button"
                    className="tv-chart-btn tv-chart-btn-danger open-positions-group-exit"
                    disabled={
                      closingAll
                      || closingTicket !== null
                      || refreshing
                      || closingAccountId === group.accountId
                    }
                    onClick={() =>
                      setConfirmCloseAccount({
                        accountId: group.accountId!,
                        title: group.title,
                        count: group.rows.length,
                      })
                    }
                    title={`Close every open position on ${group.title}`}
                  >
                    {closingAccountId === group.accountId ? (
                      <LoaderCircle size={12} className="spin" />
                    ) : (
                      <LogOut size={12} />
                    )}
                    Exit all
                  </button>
                </div>
              ) : null}
            </div>
          )}
          <div className="open-positions-table-wrap">
            <PositionTable
              rows={group.rows}
              compact={compact}
              wideTable={wideTable}
              showStrategy={showStrategyColumn}
              strategyForAccount={strategyForAccount}
              allowManualClose={allowManualClose}
              closingTicket={closingTicket}
              tickLive={tickLive}
              hasTickEstimates={hasTickEstimates}
              mrpcLive={mrpcLive}
              onRequestClose={requestClose}
              onRequestModify={requestModify}
            />
          </div>
        </div>
      ))}
      {showBody && !compact && (
        <p className="open-positions-hint">
          Live column shows exit mark (bid for BUY, ask for SELL) from tick streams. Positions resync every few seconds. Strategy column reflects the{' '}
          <strong>auto-trade session</strong> on each account. Use <strong>Exit all</strong> per account header or top <strong>Close all</strong> for every terminal.
        </p>
      )}
      {closeTarget && (
        <div
          className="confirm-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="close-position-title"
          onClick={() => {
            if (closingTicket === null) setCloseTarget(null);
          }}
        >
          <div className="confirm-dialog confirm-dialog-premium" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-dialog-icon" aria-hidden="true">
              <LogOut size={22} strokeWidth={1.75} />
            </div>
            <header className="confirm-dialog-head">
              <span className="eyebrow">MANUAL EXIT</span>
              <h2 id="close-position-title">Close position at market?</h2>
              <p className="confirm-dialog-subtitle">Sends a market close to your connected MT5 terminal via MetaRPC.</p>
            </header>
            <article className="confirm-dialog-account-card">
              <div className="confirm-dialog-account-meta">
                <strong>
                  #{closeTarget.ticket} {closeTarget.symbol}{' '}
                  <span className={closeTarget.side === 'BUY' ? 'pos' : 'neg'}>{closeTarget.side}</span>
                </strong>
                <span>
                  {brokerAccountLabel(closeTarget)}
                </span>
                <small>
                  {closeTarget.volume} lots @ {formatPrice(closeTarget.priceOpen)}
                  {closeTarget.profit !== undefined
                    ? ` · floating ${closeTarget.profit >= 0 ? '+' : ''}${closeTarget.profit.toFixed(2)}`
                    : ''}
                </small>
              </div>
            </article>
            <label className="close-volume-field">
              Lots to close
              <input
                value={closeLots}
                onChange={(event) => setCloseLots(event.target.value)}
                inputMode="decimal"
                placeholder={`Max ${closeTarget.volume}`}
              />
              <span className="close-volume-chips">
                {([['25%', 0.25], ['50%', 0.5], ['100%', 1]] as const).map(([label, pct]) => (
                  <button
                    key={label}
                    type="button"
                    className="refresh-button"
                    onClick={() => setCloseLots(partialPercentOf(closeTarget.volume, pct))}
                  >
                    {label}
                  </button>
                ))}
                <button type="button" className="refresh-button" onClick={() => setCloseLots(String(closeTarget.volume))}>
                  Full
                </button>
              </span>
              <span className="manual-trade-target-hint">Open size {closeTarget.volume} lots · 0 / Full = entire position</span>
            </label>
            <div className="confirm-dialog-actions">
              <button
                type="button"
                className="confirm-btn-secondary"
                disabled={closingTicket !== null}
                onClick={() => setCloseTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="confirm-btn-danger"
                disabled={closingTicket !== null || parseCloseLotsInput(closeLots, closeTarget.volume) === null}
                onClick={() => void confirmClosePosition()}
              >
                {closingTicket !== null ? <LoaderCircle size={16} className="spin" /> : <LogOut size={16} />}
                <span>
                  {closingTicket !== null
                    ? 'Closing…'
                    : (() => {
                        const v = parseCloseLotsInput(closeLots, closeTarget.volume);
                        if (v === null) return 'Close at market';
                        return v === 0 ? 'Close full at market' : `Close ${v} lots`;
                      })()}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
      <ModifyOrderDialog
        target={modifyTarget}
        onClose={() => setModifyTarget(null)}
        onSaved={(msg) => {
          setActionMsg(msg);
          void reload(true);
        }}
      />
      <BulkModifySlDialog
        open={bulkModifyOpen}
        positionCount={rows.length}
        accountIds={accountId ? [accountId] : undefined}
        onClose={() => setBulkModifyOpen(false)}
        onDone={(msg) => {
          setActionMsg(msg);
          void reload(true);
        }}
      />
      {confirmCloseAccount && (
        <div
          className="confirm-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="close-account-title"
          onClick={() => {
            if (!closingAccountId) setConfirmCloseAccount(null);
          }}
        >
          <div className="confirm-dialog confirm-dialog-premium" onClick={(e) => e.stopPropagation()}>
            <header className="confirm-dialog-head">
              <span className="eyebrow">EXIT ACCOUNT</span>
              <h2 id="close-account-title">
                Close all {confirmCloseAccount.count} position{confirmCloseAccount.count === 1 ? '' : 's'} on{' '}
                {confirmCloseAccount.title}?
              </h2>
              <p className="confirm-dialog-subtitle">Market exit on this terminal only — other accounts stay open.</p>
            </header>
            <div className="confirm-dialog-actions">
              <button
                type="button"
                className="confirm-btn-secondary"
                disabled={closingAccountId !== null}
                onClick={() => setConfirmCloseAccount(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="confirm-btn-danger"
                disabled={closingAccountId !== null}
                onClick={() => void confirmCloseAccountPositions()}
              >
                {closingAccountId ? <LoaderCircle size={16} className="spin" /> : <LogOut size={16} />}
                <span>{closingAccountId ? 'Closing…' : 'Exit all on account'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {confirmCloseAll && (
        <div
          className="confirm-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="close-all-title"
          onClick={() => {
            if (!closingAll) setConfirmCloseAll(false);
          }}
        >
          <div className="confirm-dialog confirm-dialog-premium" onClick={(e) => e.stopPropagation()}>
            <header className="confirm-dialog-head">
              <span className="eyebrow">CLOSE ALL</span>
              <h2 id="close-all-title">
                Close all {rows.length} {rows.length === 1 ? 'position' : 'positions'}?
              </h2>
              <p className="confirm-dialog-subtitle">Parallel market exit on every listed MT5 ticket.</p>
            </header>
            <div className="confirm-dialog-actions">
              <button type="button" className="confirm-btn-secondary" disabled={closingAll} onClick={() => setConfirmCloseAll(false)}>
                Cancel
              </button>
              <button type="button" className="confirm-btn-danger" disabled={closingAll} onClick={() => void confirmCloseAllPositions()}>
                {closingAll ? <LoaderCircle size={16} className="spin" /> : <LogOut size={16} />}
                <span>{closingAll ? 'Closing…' : 'Close all at market'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}