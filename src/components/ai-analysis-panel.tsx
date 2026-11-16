'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Loader2, Sparkles } from 'lucide-react';
import { TRADING_TIMEFRAME_OPTIONS } from '@/lib/trading-timeframes';

type CatalogItem = { id: string; name: string; description: string };

type AnalysisResult = {
  lastSignal?: { side?: string; reason?: string; note?: string };
  signals?: Array<{ side?: string; reason?: string; note?: string; time?: string }>;
  summary?: string;
};

export function AiAnalysisPanel() {
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [strategyId, setStrategyId] = useState('GOLD_SCALP');
  const [symbol, setSymbol] = useState('XAUUSD');
  const [timeframe, setTimeframe] = useState('5');
  const [accountId, setAccountId] = useState('');
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/strategies/catalog', { cache: 'no-store' }).then((r) => r.json()),
      fetch('/api/brokers/accounts', { cache: 'no-store' }).then((r) => r.json()),
    ])
      .then(([rows, accounts]) => {
        if (Array.isArray(rows)) setCatalog(rows);
        if (Array.isArray(accounts) && accounts.length > 0) {
          const connected = accounts.find((a: { connectionStatus?: string }) => a.connectionStatus === 'connected');
          setAccountId((connected ?? accounts[0]).id);
        }
      })
      .catch(() => undefined);
  }, []);

  async function runScan(event?: FormEvent) {
    event?.preventDefault();
    if (!accountId) {
      setError('Connect a broker account before running analysis.');
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const response = await fetch('/api/strategies/forward-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId,
          strategyId,
          symbol,
          timeframe: Number(timeframe),
          params: {},
        }),
      });
      const payload = (await response.json()) as AnalysisResult & { message?: string };
      if (!response.ok) {
        setError(typeof payload.message === 'string' ? payload.message : 'Scan failed.');
        return;
      }
      setResult(payload);
    } catch {
      setError('Analysis request failed.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (accountId) void runScan();
  }, [accountId]);

  const latest =
    result?.lastSignal ??
    (result?.signals?.length ? result.signals[result.signals.length - 1] : undefined);

  return (
    <div className="ai-analysis-layout">
      <form className="section-panel ai-scan-form" onSubmit={runScan}>
        <div>
          <span className="eyebrow">SCANNER</span>
          <h2>Configure analysis</h2>
        </div>
        <div className="broker-form-grid strategy-form-grid">
          <label>
            Strategy engine
            <select value={strategyId} onChange={(e) => setStrategyId(e.target.value)}>
              {catalog.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Symbol
            <input value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} />
          </label>
          <label>
            Timeframe
            <select value={timeframe} onChange={(e) => setTimeframe(e.target.value)}>
              {TRADING_TIMEFRAME_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button type="submit" className="submit-button compact-submit" disabled={busy}>
          {busy ? <Loader2 className="spin" size={16} /> : <Sparkles size={16} />}
          {busy ? 'Scanning…' : 'Run analysis'}
        </button>
        {error && <p className="form-error">{error}</p>}
      </form>

      <article className="section-panel ai-result-panel">
        <div>
          <span className="eyebrow">OUTPUT</span>
          <h2>Signal &amp; context</h2>
        </div>
        {latest ? (
          <>
            <div className={`signal-pill signal-${(latest.side ?? 'none').toLowerCase()}`}>{latest.side ?? 'NONE'}</div>
            <p className="ai-result-copy">{latest.reason ?? latest.note ?? result?.summary ?? 'No narrative returned.'}</p>
            {result?.signals && result.signals.length > 1 && (
              <ul className="ai-signal-history">
                {result.signals.slice(-5).reverse().map((row, idx) => (
                  <li key={`${row.time ?? idx}`}>
                    <b>{row.side ?? '—'}</b> {row.reason ?? row.note ?? ''}
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className="ai-result-copy">Run a scan to evaluate candlesticks, liquidity sweeps, and rule thresholds.</p>
        )}
        <Link className="text-action" href="/chart">
          Open live chart <ArrowUpRight size={14} />
        </Link>
      </article>
    </div>
  );
}