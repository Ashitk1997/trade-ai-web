'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Radio, Sparkles } from 'lucide-react';
import { pickStrategyLabAccountId } from '@/lib/broker-connection';
import { filterEnabledSymbols, useSymbolAccess } from '@/lib/symbols';

type ForwardSignal = {
  side?: 'BUY' | 'SELL' | 'HOLD' | 'NONE';
  note?: string;
  confidence?: number;
};

const WATCH_SYMBOLS = ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY'] as const;

export function OverviewAiSnapshot({ hasLiveAccount, autoTradeLive }: { hasLiveAccount: boolean; autoTradeLive: boolean }) {
  const symbolAccess = useSymbolAccess();
  const [signal, setSignal] = useState<ForwardSignal | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!hasLiveAccount) return;
    let active = true;
    setBusy(true);
    fetch('/api/brokers/accounts', { cache: 'no-store' })
      .then((r) => r.json())
      .then((accounts: Array<{ id: string; platform?: string; connectionStatus?: string; terminalId?: string | null }>) => {
        if (!active) return;
        const accountId = pickStrategyLabAccountId(accounts);
        if (!accountId) throw new Error('No account');
        return fetch('/api/strategies/forward-test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            accountId,
            strategyId: 'GOLD_SCALP',
            symbol: 'XAUUSD',
            timeframe: 5,
            params: {},
          }),
        });
      })
      .then((response) => {
        if (!response || !active) return null;
        return response.json();
      })
      .then((payload) => {
        if (!active || !payload) return;
        const side = typeof payload?.signal === 'string' ? payload.signal : undefined;
        if (side) {
          setSignal({
            side: side as ForwardSignal['side'],
            note:
              (typeof payload.note === 'string' ? payload.note : undefined) ??
              (side === 'HOLD' ? 'No setup on the latest bar.' : 'Rule engine evaluated latest bar.'),
          });
        } else {
          setSignal({ side: 'NONE', note: 'No actionable signal on the latest bar.' });
        }
      })
      .catch(() => {
        if (active) setSignal({ side: 'NONE', note: 'Could not reach the analysis engine.' });
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [hasLiveAccount]);

  const side = signal?.side ?? 'NONE';
  const live = autoTradeLive;

  return (
    <section className="overview-grid">
      <article className="section-panel chart-panel nexus-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">MARKET WATCH</span>
            <h2>Key instruments</h2>
          </div>
          <Link className="select-placeholder" href="/forex/chart">
            Open chart <ArrowUpRight size={12} />
          </Link>
        </div>
        <ul className="watch-mini-list">
          {filterEnabledSymbols(WATCH_SYMBOLS, symbolAccess).map((sym) => (
            <li key={sym}>
              <span className="watch-sym">{sym}</span>
              <span className="watch-tf">M5 · Rule feed</span>
              <Link className="text-action" href={`/forex/chart?symbol=${sym}`}>
                Chart
              </Link>
            </li>
          ))}
        </ul>
        <div className="chart-footer">
          <span>
            <i className="legend-line" /> LIVE FEED
          </span>
          <span>
            STATUS <b>{hasLiveAccount ? 'CONNECTED' : 'OFFLINE'}</b>
          </span>
        </div>
      </article>
      <article className="section-panel signal-panel nexus-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">DECISION ENGINE</span>
            <h2>AI + rules</h2>
          </div>
          <span className={`engine-badge${live ? ' engine-live' : ''}`}>
            <i /> {busy ? 'SCANNING' : live ? 'AUTO ON' : hasLiveAccount ? 'READY' : 'STANDBY'}
          </span>
        </div>
        {hasLiveAccount && signal ? (
          <div className="signal-result">
            <div className={`signal-pill signal-${side.toLowerCase()}`}>{side}</div>
            <p>{signal.note}</p>
            {signal.confidence !== undefined && (
              <small className="signal-confidence">Confidence {Math.round(signal.confidence * 100)}%</small>
            )}
          </div>
        ) : (
          <div className="signal-empty">
            <div className="signal-icon">
              <Sparkles size={19} />
            </div>
            <strong>{hasLiveAccount ? 'Running analysis…' : 'Connect MT5 to analyze'}</strong>
            <p>Rule-based strategies plus momentum scoring on the latest bar.</p>
          </div>
        )}
        <div className="signal-foot">
          <span>
            <Radio size={14} /> ENGINE
          </span>
          <b>RULES + AI</b>
          <span>MODE</span>
          <b>{live ? 'LIVE AUTO' : 'MANUAL'}</b>
          <Link className="text-action" href="/forex/strategies">
            Open strategies <ArrowUpRight size={12} />
          </Link>
        </div>
      </article>
    </section>
  );
}