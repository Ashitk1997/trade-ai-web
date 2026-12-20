'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { CircleAlert, LoaderCircle, Pause, Play, Sparkles } from 'lucide-react';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import { SymbolInput } from './symbol-input';

type ConnectionStatus = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'DEGRADED' | 'UNKNOWN';

type BrokerAccount = {
  id: string;
  platform: 'MT4' | 'MT5';
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  connectionStatus: ConnectionStatus;
};

type AutoTradeSession = {
  id: string;
  accountId: string;
  enabled: boolean;
  symbol: string;
  volume: number;
  movePercent: number;
  referenceAsk?: number;
  lastBid?: number;
  lastAsk?: number;
  lastSignal?: 'BUY' | 'SELL' | 'HOLD';
  lastTradeAt?: string;
  lastOrderTicket?: number;
  tradesToday: number;
  lastError?: string;
  lastRunAt?: string;
  strategy: 'AI_MOMENTUM';
};

function errorMessage(message: string | string[] | undefined, fallback: string) {
  return Array.isArray(message) ? message.join(' ') : message ?? fallback;
}

export function AutoTradePanel({ accounts }: { accounts: BrokerAccount[] }) {
  const connected = useMemo(
    () => accounts.filter((account) => account.platform === 'MT5' && account.connectionStatus === 'CONNECTED'),
    [accounts],
  );
  const [accountId, setAccountId] = useState('');
  const [symbol, setSymbol] = useState('XAUUSD');
  const [volume, setVolume] = useState('0.01');
  const [movePercent, setMovePercent] = useState('0.05');
  const [session, setSession] = useState<AutoTradeSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const activeAccountId = accountId || connected[0]?.id || '';

  const loadSession = useCallback(async () => {
    try {
      const response = await fetch('/api/auto-trade', { cache: 'no-store' });
      const rows = (await response.json()) as AutoTradeSession[] | { message?: string };
      if (!response.ok || !Array.isArray(rows)) return;
      const match = rows.find((row) => row.accountId === activeAccountId) ?? rows[0] ?? null;
      setSession(match);
      if (match) {
        setSymbol(match.symbol);
        setVolume(String(match.volume));
        setMovePercent(String(match.movePercent));
        setAccountId(match.accountId);
      }
    } catch {
      /* ignore polling errors */
    }
  }, [activeAccountId]);

  useEffect(() => {
    if (connected.length === 0) return;
    void loadSession();
    const timer = setInterval(() => void loadSession(), 12_000);
    return () => clearInterval(timer);
  }, [connected.length, loadSession]);

  if (connected.length === 0) return null;

  async function save(enabled: boolean, event?: FormEvent) {
    event?.preventDefault();
    if (!activeAccountId) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auto-trade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: activeAccountId,
          enabled,
          symbol: symbol.trim(),
          volume: Number(volume),
          movePercent: Number(movePercent),
        }),
      });
      const payload = (await response.json()) as AutoTradeSession & { message?: string | string[] };
      if (!response.ok) {
        setError(errorMessage(payload.message, 'Auto-trade could not be updated.'));
        return;
      }
      setSession(payload);
    } catch {
      setError('Could not reach the auto-trade API.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="section-panel broker-form-panel manual-trade-panel auto-trade-panel">
      <div className="panel-heading broker-form-heading">
        <div>
          <span className="eyebrow">FOREX AUTO TRADE</span>
          <h2>Momentum engine</h2>
        </div>
        <span className="secure-note"><Sparkles size={14} /> Demo / connected MT5</span>
      </div>
      <p className="manual-trade-note">
        Watches gold price every 45 seconds. When ask moves {movePercent}% from the reference band, it opens one market
        position (max 1 open position, 3 min cooldown, 20 trades/day).
      </p>
      <form className="broker-form" onSubmit={(event) => void save(true, event)}>
        <div className="broker-form-grid">
          <label>
            Account
            <select value={activeAccountId} onChange={(event) => setAccountId(event.target.value)}>
              {connected.map((account) => (
                <option key={account.id} value={account.id}>
                  {brokerAccountLabel(account)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Symbol
            <SymbolInput value={symbol} onValueChange={setSymbol} maxLength={32} required />
          </label>
          <label>
            Volume (lots)
            <input value={volume} onChange={(event) => setVolume(event.target.value)} inputMode="decimal" required />
          </label>
          <label>
            Move % trigger
            <input value={movePercent} onChange={(event) => setMovePercent(event.target.value)} inputMode="decimal" required />
          </label>
        </div>
        {error && (
          <p className="broker-alert" role="alert">
            <CircleAlert size={15} />
            {error}
          </p>
        )}
        {session?.lastError && !error && (
          <p className="broker-alert" role="status">
            <CircleAlert size={15} />
            {session.lastError}
          </p>
        )}
        {session && (
          <p className="trade-success" role="status">
            Status: {session.enabled ? 'RUNNING' : 'STOPPED'} · Signal {session.lastSignal ?? '—'} · Ask{' '}
            {session.lastAsk ?? '—'} · Ref {session.referenceAsk ?? '—'} · Trades today {session.tradesToday}
            {session.lastOrderTicket ? ` · Ticket ${session.lastOrderTicket}` : ''}
          </p>
        )}
        <div className="manual-trade-actions">
          <button type="submit" className="submit-button trade-buy" disabled={busy || session?.enabled}>
            {busy ? <LoaderCircle size={15} className="spin" /> : <Play size={15} />}
            Start Forex Auto Trade
          </button>
          <button
            type="button"
            className="submit-button trade-sell"
            disabled={busy || !session?.enabled}
            onClick={() => void save(false)}
          >
            {busy ? <LoaderCircle size={15} className="spin" /> : <Pause size={15} />}
            Stop
          </button>
        </div>
      </form>
    </section>
  );
}
