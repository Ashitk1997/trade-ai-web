'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Loader2, Sparkles } from 'lucide-react';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import { isStrategyLabReadyAccount, pickStrategyLabAccountId, type BrokerAccountRef } from '@/lib/broker-connection';
import { apiErrorMessage, type ForwardTestResult, isForwardTestResult } from '@/lib/forward-test';
import { TRADING_TIMEFRAME_OPTIONS } from '@/lib/trading-timeframes';
import { SymbolInput } from './symbol-input';

type CatalogItem = { id: string; name: string; description: string };

type BrokerAccountRow = BrokerAccountRef & {
  displayName?: string;
  brokerName?: string;
  accountLogin?: string;
};

export function AiAnalysisPanel() {
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccountRow[]>([]);
  const [strategyId, setStrategyId] = useState('GOLD_SCALP');
  const [symbol, setSymbol] = useState('XAUUSD');
  const [timeframe, setTimeframe] = useState('5');
  const [accountId, setAccountId] = useState('');
  const [result, setResult] = useState<ForwardTestResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [scannedAt, setScannedAt] = useState<string | null>(null);
  const [bootstrapped, setBootstrapped] = useState(false);

  const readyAccounts = accounts.filter((a) => isStrategyLabReadyAccount(a));

  useEffect(() => {
    Promise.all([
      fetch('/api/strategies/catalog', { cache: 'no-store' }).then((r) => r.json()),
      fetch('/api/brokers/accounts', { cache: 'no-store' }).then((r) => r.json()),
    ])
      .then(([rows, acc]) => {
        if (Array.isArray(rows)) setCatalog(rows);
        if (Array.isArray(acc)) {
          setAccounts(acc);
          setAccountId(pickStrategyLabAccountId(acc) ?? '');
        }
      })
      .catch(() => setError('Could not load strategy catalog or broker accounts.'))
      .finally(() => setBootstrapped(true));
  }, []);

  const runScan = useCallback(
    async (event?: FormEvent) => {
      event?.preventDefault();
      if (!accountId) {
        setError('Connect MT5 on Broker accounts, then return here and run analysis.');
        setResult(null);
        return;
      }
      setBusy(true);
      setError('');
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
        const payload = (await response.json()) as ForwardTestResult & { message?: string | string[] };
        if (!response.ok) {
          setResult(null);
          setError(apiErrorMessage(payload.message, 'Scan failed.'));
          return;
        }
        if (!isForwardTestResult(payload)) {
          setResult(null);
          setError('Unexpected response from analysis engine.');
          return;
        }
        setResult(payload);
        setScannedAt(new Date().toLocaleString());
      } catch {
        setResult(null);
        setError('Analysis request failed — check API connection and MT5 terminal.');
      } finally {
        setBusy(false);
      }
    },
    [accountId, strategyId, symbol, timeframe],
  );

  const signal = result?.signal ?? null;
  const signalClass =
    signal === 'BUY' ? 'buy' : signal === 'SELL' ? 'sell' : signal === 'HOLD' ? 'hold' : 'none';

  return (
    <div className="ai-analysis-layout">
      <form className="section-panel ai-scan-form" onSubmit={(e) => void runScan(e)}>
        <div>
          <span className="eyebrow">SCANNER</span>
          <h2>Configure analysis</h2>
          <p className="ai-result-copy" style={{ marginTop: 8 }}>
            <strong>Run analysis</strong> pulls live prices and recent candles from your connected MT5 account, runs the
            chosen strategy rules on the <em>latest</em> bar, and shows BUY / SELL / HOLD with entry, SL, and TP when the
            engine has a setup. It does <strong>not</strong> place orders — use Chart, Strategies, or Auto trade to act on
            signals.
          </p>
        </div>
        <div className="broker-form-grid strategy-form-grid">
          <label>
            Broker account (MT5 connected)
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              disabled={busy || readyAccounts.length === 0}
            >
              {readyAccounts.length === 0 ? (
                <option value="">No connected MT5 — open Broker accounts</option>
              ) : (
                readyAccounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {brokerAccountLabel({
                      displayName: account.displayName,
                      brokerName: account.brokerName ?? 'MT5',
                      accountLogin: account.accountLogin ?? account.id,
                    })}
                  </option>
                ))
              )}
            </select>
          </label>
          <label>
            Strategy engine
            <select value={strategyId} onChange={(e) => setStrategyId(e.target.value)} disabled={busy}>
              {catalog.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Symbol
            <SymbolInput value={symbol} onValueChange={(v) => setSymbol(v.toUpperCase())} disabled={busy} />
          </label>
          <label>
            Timeframe
            <select value={timeframe} onChange={(e) => setTimeframe(e.target.value)} disabled={busy}>
              {TRADING_TIMEFRAME_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          type="submit"
          className="submit-button compact-submit"
          disabled={busy || !bootstrapped || readyAccounts.length === 0}
        >
          {busy ? <Loader2 className="spin" size={16} /> : <Sparkles size={16} />}
          {busy ? 'Scanning…' : 'Run analysis'}
        </button>
        {error && <p className="form-error">{error}</p>}
        {!error && bootstrapped && readyAccounts.length === 0 && (
          <p className="form-error">
            No MT5 session ready.{' '}
            <Link href="/brokers/accounts">Connect broker account</Link>
          </p>
        )}
      </form>

      <article className="section-panel ai-result-panel">
        <div>
          <span className="eyebrow">OUTPUT</span>
          <h2>Signal &amp; context</h2>
          {scannedAt && (
            <small style={{ display: 'block', marginTop: 4 }}>Last scan: {scannedAt}</small>
          )}
        </div>
        {busy && (
          <p className="ai-result-copy">
            <Loader2 className="spin" size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Running {strategyId} on {symbol}…
          </p>
        )}
        {!busy && result && (
          <>
            <div className={`signal-pill signal-${signalClass}`}>{signal}</div>
            <dl className="ai-scan-metrics">
              {result.ask != null && (
                <>
                  <dt>Ask</dt>
                  <dd>{result.ask}</dd>
                </>
              )}
              {result.bid != null && (
                <>
                  <dt>Bid</dt>
                  <dd>{result.bid}</dd>
                </>
              )}
              {result.entryPrice != null && (
                <>
                  <dt>Entry</dt>
                  <dd>{result.entryPrice}</dd>
                </>
              )}
              {result.stopLoss != null && (
                <>
                  <dt>Stop loss</dt>
                  <dd>{result.stopLoss}</dd>
                </>
              )}
              {result.takeProfit != null && (
                <>
                  <dt>Take profit</dt>
                  <dd>{result.takeProfit}</dd>
                </>
              )}
            </dl>
            <p className="ai-result-copy">
              {result.note ??
                (signal === 'HOLD'
                  ? 'No entry right now — rules did not confirm a setup on the latest bar.'
                  : 'Signal active on the latest evaluated bar.')}
            </p>
          </>
        )}
        {!busy && !result && !error && (
          <p className="ai-result-copy">
            Choose strategy and symbol, then click <strong>Run analysis</strong> to see the live signal.
          </p>
        )}
        <Link className="text-action" href="/chart">
          Open live chart <ArrowUpRight size={14} />
        </Link>
        <Link className="text-action" href="/strategies" style={{ marginLeft: 12 }}>
          Strategy lab <ArrowUpRight size={14} />
        </Link>
      </article>
    </div>
  );
}