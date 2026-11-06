'use client';

import { FormEvent, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, CircleAlert, LoaderCircle, TrendingUp } from 'lucide-react';

type ConnectionStatus = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'DEGRADED' | 'UNKNOWN';

type BrokerAccount = {
  id: string;
  platform: 'MT4' | 'MT5';
  brokerName: string;
  accountLogin: string;
  connectionStatus: ConnectionStatus;
};

type OrderResult = {
  side: 'BUY' | 'SELL';
  symbol: string;
  execution?: {
    order?: number;
    deal?: number;
    price?: number;
    volume?: number;
    returnedStringCode?: string;
  };
  message?: string | string[];
};

function errorMessage(message: string | string[] | undefined, fallback: string) {
  return Array.isArray(message) ? message.join(' ') : message ?? fallback;
}

export function ManualTrade({ accounts }: { accounts: BrokerAccount[] }) {
  const connected = useMemo(
    () => accounts.filter((account) => account.platform === 'MT5' && account.connectionStatus === 'CONNECTED'),
    [accounts],
  );
  const [accountId, setAccountId] = useState('');
  const [symbol, setSymbol] = useState('XAUUSD');
  const [volume, setVolume] = useState('0.01');
  const [busySide, setBusySide] = useState<'BUY' | 'SELL' | null>(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OrderResult | null>(null);

  const activeAccountId = accountId || connected[0]?.id || '';

  if (connected.length === 0) return null;

  async function submit(side: 'BUY' | 'SELL', event: FormEvent) {
    event.preventDefault();
    if (!activeAccountId) return;

    setBusySide(side);
    setError('');
    setResult(null);

    const parsedVolume = Number(volume);
    if (!Number.isFinite(parsedVolume) || parsedVolume < 0.01) {
      setError('Volume must be at least 0.01 lots.');
      setBusySide(null);
      return;
    }

    try {
      const response = await fetch(`/api/brokers/accounts/${activeAccountId}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: symbol.trim(),
          side,
          volume: parsedVolume,
        }),
      });
      const payload = (await response.json()) as OrderResult;
      if (!response.ok) {
        setError(errorMessage(payload.message, 'The order could not be placed.'));
        return;
      }
      setResult({ side: payload.side, symbol: payload.symbol, execution: payload.execution });
    } catch {
      setError('Could not reach the trading API.');
    } finally {
      setBusySide(null);
    }
  }

  return (
    <section className="section-panel broker-form-panel manual-trade-panel">
      <div className="panel-heading broker-form-heading">
        <div>
          <span className="eyebrow">DEMO TRADING</span>
          <h2>Place manual order</h2>
        </div>
        <span className="secure-note"><TrendingUp size={14} /> MT5 market order</span>
      </div>
      <p className="manual-trade-note">
        Uses your connected MetaRPC terminal. Gold symbol name must match the broker (try XAUUSD or XAUUSDm).
        Manual orders are <strong>not</strong> closed by AI auto trade — only trades the bot opens use SL/TP and early exit rules.
      </p>
      <form className="broker-form" onSubmit={(event) => event.preventDefault()}>
        <div className="broker-form-grid">
          <label>
            Connected account
            <select
              value={activeAccountId}
              onChange={(event) => setAccountId(event.target.value)}
            >
              {connected.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.brokerName} · {account.accountLogin}
                </option>
              ))}
            </select>
          </label>
          <label>
            Symbol
            <input
              value={symbol}
              onChange={(event) => setSymbol(event.target.value)}
              maxLength={32}
              required
            />
          </label>
          <label>
            Volume (lots)
            <input
              value={volume}
              onChange={(event) => setVolume(event.target.value)}
              inputMode="decimal"
              required
            />
          </label>
        </div>
        {error && (
          <p className="broker-alert" role="alert">
            <CircleAlert size={15} />
            {error}
          </p>
        )}
        {result?.execution && (
          <p className="trade-success" role="status">
            {result.side} {result.symbol} filled at {result.execution.price ?? '—'} · ticket{' '}
            {result.execution.order ?? '—'} · {result.execution.returnedStringCode ?? 'DONE'}
          </p>
        )}
        <div className="manual-trade-actions">
          <button
            type="button"
            className="submit-button trade-buy"
            disabled={busySide !== null}
            onClick={(event) => void submit('BUY', event)}
          >
            {busySide === 'BUY' ? <LoaderCircle size={15} className="spin" /> : <ArrowUp size={15} />}
            Buy
          </button>
          <button
            type="button"
            className="submit-button trade-sell"
            disabled={busySide !== null}
            onClick={(event) => void submit('SELL', event)}
          >
            {busySide === 'SELL' ? <LoaderCircle size={15} className="spin" /> : <ArrowDown size={15} />}
            Sell
          </button>
        </div>
      </form>
    </section>
  );
}
