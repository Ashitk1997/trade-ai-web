'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, CandlestickChart, RefreshCw } from 'lucide-react';
import { countConnectedBrokerSessions } from '@/lib/broker-connection';
import { useSymbolAccess } from '@/lib/symbols';

type AccountRow = {
  id: string;
  brokerName: string;
  connectionStatus: string;
};

type AutoRow = {
  accountId: string;
  symbol: string;
  enabled?: boolean;
  strategyId?: string;
};

/** Shown until the symbol list loads; then the user's enabled symbols are the default watch. */
const FALLBACK_SYMBOLS = ['XAUUSD'] as const;

export function MarketWatchPanel() {
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [autoRows, setAutoRows] = useState<AutoRow[]>([]);
  const [busy, setBusy] = useState(false);
  const symbolAccess = useSymbolAccess();

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const [accRes, autoRes] = await Promise.all([
        fetch('/api/brokers/accounts', { cache: 'no-store' }),
        fetch('/api/auto-trade', { cache: 'no-store' }),
      ]);
      const acc = accRes.ok ? await accRes.json() : [];
      const auto = autoRes.ok ? await autoRes.json() : [];
      setAccounts(Array.isArray(acc) ? acc : []);
      setAutoRows(Array.isArray(auto) ? auto : []);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(t);
  }, [load]);

  const rows = useMemo(() => {
    const map = new Map<string, { symbol: string; sources: string[]; live: boolean }>();
    const defaults = symbolAccess.loaded && symbolAccess.symbols.length > 0 ? symbolAccess.enabled : FALLBACK_SYMBOLS;
    for (const sym of defaults) {
      map.set(sym, { symbol: sym, sources: ['Default watch'], live: false });
    }
    for (const row of autoRows) {
      const sym = row.symbol?.toUpperCase() ?? 'XAUUSD';
      const prev = map.get(sym) ?? { symbol: sym, sources: [], live: false };
      prev.sources.push(row.strategyId ?? 'Auto trade');
      prev.live = prev.live || Boolean(row.enabled);
      map.set(sym, prev);
    }
    return [...map.values()].sort((a, b) => a.symbol.localeCompare(b.symbol));
  }, [autoRows, symbolAccess.loaded, symbolAccess.symbols.length, symbolAccess.enabled]);

  const connected = countConnectedBrokerSessions(accounts);

  return (
    <div className="market-watch-layout">
      <header className="watch-toolbar">
        <span>
          {connected} terminal{connected === 1 ? '' : 's'} connected · {rows.length} symbols
        </span>
        <button type="button" className="text-action" onClick={() => void load()} disabled={busy}>
          <RefreshCw size={14} /> {busy ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>
      <section className="section-panel watch-table-wrap">
        <table className="watch-table">
          <thead>
            <tr>
              <th>Symbol</th>
              <th>Feed</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.symbol}>
                <td>
                  <strong>{row.symbol}</strong>
                </td>
                <td>{row.sources.slice(0, 2).join(' · ')}</td>
                <td>
                  <span className={`watch-status ${row.live ? 'live' : ''}`}>{row.live ? 'AUTO' : 'WATCH'}</span>
                </td>
                <td className="watch-actions">
                  <Link className="tv-chart-btn" href={`/chart?symbol=${encodeURIComponent(row.symbol)}`}>
                    <CandlestickChart size={14} /> Chart
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="watch-footnote">
        Streams require a connected MT5 account. Open the chart for ticks, overlays, and liquidity zones.
      </p>
    </div>
  );
}