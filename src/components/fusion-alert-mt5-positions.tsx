'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FusionAlert } from '@/lib/fusion-agent-fetch';
import { formatFusionPrice } from '@/lib/fusion-agent-format';
import { useFusionLocale } from './fusion-agent-locale';

type OpenRow = {
  ticket: number;
  symbol: string;
  side: string;
  volume: number;
  priceOpen: number;
  profit?: number;
  accountId: string;
  accountLabel?: string;
};

export function FusionAlertMt5Positions({
  alerts,
  mt5AutoTradeEnabled,
}: {
  alerts: FusionAlert[];
  mt5AutoTradeEnabled?: boolean;
}) {
  const { tr } = useFusionLocale();
  const [rows, setRows] = useState<OpenRow[]>([]);
  const [error, setError] = useState('');

  const ticketMap = useMemo(() => {
    const m = new Map<number, FusionAlert>();
    for (const a of alerts) {
      for (const e of a.mt5TradeExecutions ?? []) {
        if (e.tradeTicket > 0) m.set(e.tradeTicket, a);
      }
    }
    return m;
  }, [alerts]);

  const ticketsKey = useMemo(() => [...ticketMap.keys()].sort((a, b) => a - b).join(','), [ticketMap]);

  const load = useCallback(async () => {
    if (!ticketsKey) {
      setRows([]);
      return;
    }
    try {
      const res = await fetch('/api/brokers/accounts/open-positions', { cache: 'no-store' });
      const payload = (await res.json()) as { positions?: OpenRow[]; message?: string };
      if (!res.ok) {
        setError(typeof payload.message === 'string' ? payload.message : 'Could not load positions');
        return;
      }
      const all = Array.isArray(payload.positions) ? payload.positions : [];
      setRows(all.filter((p) => ticketMap.has(p.ticket)));
      setError('');
    } catch {
      setError('Position sync failed');
    }
  }, [ticketMap, ticketsKey]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 15_000);
    return () => clearInterval(t);
  }, [load]);

  if (!mt5AutoTradeEnabled && !ticketsKey) return null;

  return (
    <section className="fusion-mt5-positions-panel section-panel">
      <header className="fusion-mt5-positions-head">
        <h3>{tr('fusionMt5PositionsTitle')}</h3>
        <span className="fusion-muted">{tr('fusionMt5PositionsHint')}</span>
      </header>
      {error && <p className="fusion-muted">{error}</p>}
      {rows.length === 0 && !error ? (
        <p className="fusion-muted">{tr('fusionMt5PositionsEmpty')}</p>
      ) : (
        <ul className="fusion-mt5-positions-list">
          {rows.map((p) => {
            const alert = ticketMap.get(p.ticket);
            const strat = alert?.signalStrategy ?? alert?.learnedStrategy;
            const pnl = p.profit ?? 0;
            return (
              <li key={`${p.accountId}-${p.ticket}`} className="fusion-mt5-position-row">
                <div>
                  <strong>
                    {p.symbol} · {p.side} · #{p.ticket}
                  </strong>
                  {strat ? <span className="fusion-muted"> · {strat.replace(/_/g, ' ')}</span> : null}
                  <p className="fusion-muted">
                    {formatFusionPrice(p.symbol, p.priceOpen)} · {p.volume} lots
                    {alert?.timeframe ? ` · ${alert.timeframe}` : ''}
                  </p>
                </div>
                <div className={`fusion-mt5-pnl ${pnl >= 0 ? 'up' : 'down'}`}>
                  {pnl >= 0 ? '+' : ''}
                  {pnl.toFixed(2)}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}