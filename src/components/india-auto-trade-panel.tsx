'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { LoaderCircle, Octagon, Play, Plus, Square, Trash2 } from 'lucide-react';
import { ConfirmActionDialog } from './confirm-action-dialog';

type Stats = { trades: number; wins: number; pnl: number };
type Deployment = {
  _id: string; strategyId: string; underlying: string; timeframe: number; lots: number;
  slBufferPoints: number; enabled: boolean; lastError?: string; stats: Stats;
};
type Trade = {
  _id: string; strategyId: string; underlying: string; timeframe: number; side: 'BUY' | 'SELL'; status: string;
  spotEntry: number; spotStop: number; spotTarget: number; optionSymbol?: string; quantity?: number;
  entryPrice?: number; lastPrice?: number; exitPrice?: number; exitReason?: string; pnl?: number;
  entryAt?: string; exitAt?: string; exitRequested?: boolean;
};
type Overview = {
  planAllowed: boolean;
  engineRunning: boolean;
  options: {
    brokers: { id: string; name: string }[];
    strategies: { id: string; name: string; side: string }[];
    underlyings: string[];
    timeframes: number[];
  };
  account: { brokerId: string; clientId: string; tokenExpiresAt: string; lastError?: string } | null;
  deployments: Deployment[];
  active: Trade[];
  history: Trade[];
  totals: Stats;
};

const REFRESH_MS = 3_000;
const EXIT_LABEL: Record<string, string> = {
  TARGET: 'Target', STOP_LOSS: 'Stop loss', SQUARE_OFF: '3:15 square-off', MANUAL: 'Closed by you',
  LATE_SQUARE_OFF: 'Late square-off', EXPIRED_NO_PRICE: 'Expired, no price',
};
const rupees = (value: number) =>
  `${value < 0 ? '−' : ''}₹${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const istTime = (value?: string) => (value
  ? new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  : '—');
const tone = (value: number) => ({ color: value > 0 ? 'var(--mint)' : value < 0 ? 'var(--red)' : undefined });

async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api/india/${path}`, {
    method,
    cache: 'no-store',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => ({}))) as { message?: string | string[] };
  if (!response.ok) {
    const { message } = payload;
    throw new Error((Array.isArray(message) ? message.join(' ') : message) || `Request failed (${response.status}).`);
  }
  return payload as T;
}

export function IndiaAutoTradePanel() {
  const [data, setData] = useState<Overview | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api<Overview>('overview'));
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load India auto trade.');
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => { if (!document.hidden) void load(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  async function act(path: string, method: string, body?: unknown): Promise<boolean> {
    setBusy(true);
    setActionError('');
    try {
      await api(path, method, body);
      await load();
      return true;
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Request failed.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return loadError
      ? <p className="form-error">{loadError}</p>
      : <p className="secure-note"><LoaderCircle size={14} className="spin" /> Loading India auto trade…</p>;
  }

  const strategyName = (id: string) => data.options.strategies.find((s) => s.id === id)?.name ?? id;
  const openPnl = data.active.reduce(
    (sum, t) => sum + (t.status === 'OPEN' ? ((t.lastPrice ?? 0) - (t.entryPrice ?? 0)) * (t.quantity ?? 0) : 0), 0,
  );

  return (
    <div className="strategy-lab-layout">
      {loadError ? <p className="form-error">{loadError} Showing the last known data.</p> : null}
      {actionError ? <p className="form-error" role="alert">{actionError}</p> : null}
      {!data.engineRunning ? (
        <p className="form-error" role="alert">
          The trading engine is not running. No setup is checked and open trades are not closed until it is started.
        </p>
      ) : null}
      {!data.planAllowed ? (
        <p className="form-error">
          Your plan does not include India auto trade, so nothing new is traded. Open trades are still managed.{' '}
          <Link href="/billing?feature=india_auto_trade">Open Billing</Link>
        </p>
      ) : null}

      <section className="section-panel strategy-config-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">PAPER TRADING · NO REAL ORDERS</span>
            <h2>Index options auto trade</h2>
          </div>
          <button type="button" className="connect-button" disabled={busy} onClick={() => setConfirmStop(true)}>
            <Octagon size={14} /> Stop everything
          </button>
        </div>
        <p className="lab-strategy-desc">
          The setup is found on the index chart. When the index reaches the entry, the at-the-money option of the nearest
          expiry is bought: CE for a buy setup, PE for a sell setup. Stop loss and target are index levels. Open trades are
          closed at 3:15 PM.
        </p>
        <div className="fusion-stat-row">
          <div className="suite-stat-chip"><div><span>Open P&amp;L</span><strong style={tone(openPnl)}>{rupees(openPnl)}</strong></div></div>
          <div className="suite-stat-chip"><div><span>Closed P&amp;L</span><strong style={tone(data.totals.pnl)}>{rupees(data.totals.pnl)}</strong></div></div>
          <div className="suite-stat-chip"><div><span>Closed trades</span><strong>{data.totals.trades}</strong></div></div>
          <div className="suite-stat-chip"><div><span>Wins</span><strong>{data.totals.wins}</strong></div></div>
        </div>
        <p className="cs-config-hint">P&amp;L is before brokerage and taxes.</p>
      </section>

      <BrokerSection data={data} busy={busy} act={act} />

      <section className="section-panel strategy-config-panel">
        <div className="panel-heading"><h2>Strategies</h2></div>
        <AddStrategy data={data} busy={busy} act={act} />
        {data.deployments.length === 0 ? <p className="cs-config-hint">No strategy added yet.</p> : (
          <div className="open-positions-table-wrap">
            <table className="open-positions-table">
              <thead><tr><th>Strategy</th><th>Index</th><th>Timeframe</th><th>Lots</th><th>SL buffer</th><th>Trades</th><th>Wins</th><th>P&amp;L</th><th>Status</th><th /></tr></thead>
              <tbody>
                {data.deployments.map((row) => (
                  <tr key={row._id}>
                    <td>{strategyName(row.strategyId)}</td>
                    <td>{row.underlying}</td>
                    <td>{row.timeframe} min</td>
                    <td>{row.lots}</td>
                    <td>{row.slBufferPoints} pts</td>
                    <td>{row.stats.trades}</td>
                    <td>{row.stats.wins}</td>
                    <td style={tone(row.stats.pnl)}>{rupees(row.stats.pnl)}</td>
                    <td>
                      {row.enabled ? 'Running' : 'Stopped'}
                      {row.enabled && row.lastError ? <div style={{ color: 'var(--red)' }}>{row.lastError}</div> : null}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button" className="connect-button" disabled={busy || (!row.enabled && (!data.account || !data.planAllowed))}
                          title={!data.account ? 'Connect a broker first' : !data.planAllowed ? 'Not in your plan' : undefined}
                          onClick={() => void act(`deployments/${row._id}`, 'PATCH', { enabled: !row.enabled })}
                        >
                          {row.enabled ? <><Square size={12} /> Stop</> : <><Play size={12} /> Start</>}
                        </button>
                        {!row.enabled ? (
                          <button
                            type="button" className="connect-button" disabled={busy}
                            aria-label={`Remove ${strategyName(row.strategyId)}`}
                            onClick={() => void act(`deployments/${row._id}`, 'DELETE')}
                          >
                            <Trash2 size={12} />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="section-panel strategy-config-panel">
        <div className="panel-heading"><h2>Active trades</h2></div>
        {data.active.length === 0 ? <p className="cs-config-hint">No setup is waiting and no trade is open.</p> : (
          <div className="open-positions-table-wrap">
            <table className="open-positions-table">
              <thead><tr><th>Strategy</th><th>Index entry</th><th>Index SL</th><th>Index target</th><th>Option</th><th>Qty</th><th>Bought at</th><th>Now</th><th>P&amp;L</th><th /></tr></thead>
              <tbody>
                {data.active.map((t) => {
                  const pnl = ((t.lastPrice ?? 0) - (t.entryPrice ?? 0)) * (t.quantity ?? 0);
                  const isOpen = t.status === 'OPEN';
                  return (
                    <tr key={t._id}>
                      <td>{strategyName(t.strategyId)} · {t.underlying} {t.timeframe}m</td>
                      <td>{t.spotEntry}</td>
                      <td>{t.spotStop}</td>
                      <td>{t.spotTarget}</td>
                      <td>{isOpen ? t.optionSymbol : `Waiting (${t.side === 'BUY' ? 'CE' : 'PE'})`}</td>
                      <td>{t.quantity ?? '—'}</td>
                      <td>{t.entryPrice ?? '—'}</td>
                      <td>{isOpen ? t.lastPrice : '—'}</td>
                      <td style={isOpen ? tone(pnl) : undefined}>{isOpen ? rupees(pnl) : '—'}</td>
                      <td>
                        {isOpen ? (
                          <button
                            type="button" className="connect-button" disabled={busy || t.exitRequested}
                            onClick={() => void act(`trades/${t._id}/close`, 'POST')}
                          >
                            {t.exitRequested ? 'Closing…' : 'Close'}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="section-panel strategy-config-panel">
        <div className="panel-heading"><h2>Closed trades (last 100)</h2></div>
        {data.history.length === 0 ? <p className="cs-config-hint">No closed trades yet.</p> : (
          <div className="open-positions-table-wrap">
            <table className="open-positions-table">
              <thead><tr><th>Entry time</th><th>Exit time</th><th>Strategy</th><th>Option</th><th>Qty</th><th>Bought at</th><th>Sold at</th><th>Reason</th><th>P&amp;L</th></tr></thead>
              <tbody>
                {data.history.map((t) => (
                  <tr key={t._id}>
                    <td>{istTime(t.entryAt)}</td>
                    <td>{istTime(t.exitAt)}</td>
                    <td>{strategyName(t.strategyId)} · {t.timeframe}m</td>
                    <td>{t.optionSymbol}</td>
                    <td>{t.quantity}</td>
                    <td>{t.entryPrice}</td>
                    <td>{t.exitPrice ?? '—'}</td>
                    <td>{EXIT_LABEL[t.exitReason ?? ''] ?? t.exitReason}</td>
                    <td style={tone(t.pnl ?? 0)}>{t.pnl === undefined ? '—' : rupees(t.pnl)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmActionDialog
        open={confirmStop}
        title="Stop everything?"
        subtitle="All strategies stop, waiting setups are cancelled and open paper trades are sold at the next price."
        confirmLabel="Stop everything"
        onCancel={() => setConfirmStop(false)}
        onConfirm={() => { setConfirmStop(false); void act('stop-all', 'POST'); }}
      />
    </div>
  );
}

type SectionProps = {
  data: Overview;
  busy: boolean;
  act: (path: string, method: string, body?: unknown) => Promise<boolean>;
};

function BrokerSection({ data, busy, act }: SectionProps) {
  const { account } = data;
  const expired = account ? new Date(account.tokenExpiresAt).getTime() <= Date.now() : false;
  const [editing, setEditing] = useState(false);
  const showForm = !account || expired || editing;

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (await act('account', 'POST', values)) {
      form.reset();
      setEditing(false);
    }
  }

  return (
    <section className="section-panel strategy-config-panel">
      <div className="panel-heading">
        <h2>Broker</h2>
        {account ? (
          <div style={{ display: 'flex', gap: 6 }}>
            {!expired ? (
              <button type="button" className="connect-button" disabled={busy} onClick={() => setEditing(!editing)}>
                {editing ? 'Cancel' : 'Change token'}
              </button>
            ) : null}
            <button type="button" className="connect-button" disabled={busy} onClick={() => void act('account', 'DELETE')}>Disconnect</button>
          </div>
        ) : null}
      </div>
      {account ? (
        <p className="cs-config-hint" style={{ maxWidth: 'none' }}>
          {data.options.brokers.find((b) => b.id === account.brokerId)?.name ?? account.brokerId} · {account.clientId} ·{' '}
          {expired ? 'token has expired, paste a new one' : `token valid until ${istTime(account.tokenExpiresAt)}`}
        </p>
      ) : null}
      {account?.lastError ? <p className="form-error" style={{ marginTop: 6 }}>{account.lastError}</p> : null}
      {showForm ? (
        <form className="cs-config-grid" style={{ margin: '12px 0' }} onSubmit={(event) => void connect(event)}>
          <label>
            Broker
            <select name="brokerId" defaultValue={account?.brokerId}>
              {data.options.brokers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <label>
            Client ID
            <input name="clientId" required defaultValue={account?.clientId} autoComplete="off" />
          </label>
          <label>
            Access token
            <input name="accessToken" type="password" required autoComplete="off" />
          </label>
          <button type="submit" className="submit-button compact-submit" disabled={busy}>
            {busy ? <LoaderCircle size={14} className="spin" /> : null} Connect
          </button>
        </form>
      ) : null}
    </section>
  );
}

function AddStrategy({ data, busy, act }: SectionProps) {
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await act('deployments', 'POST', {
      strategyId: form.get('strategyId'),
      underlying: form.get('underlying'),
      timeframe: Number(form.get('timeframe')),
      lots: Number(form.get('lots')),
      slBufferPoints: Number(form.get('slBufferPoints')),
    });
  }

  return (
    <form className="cs-config-grid" style={{ margin: '12px 0' }} onSubmit={(event) => void add(event)}>
      <label>
        Strategy
        <select name="strategyId">
          {data.options.strategies.map((s) => (
            <option key={s.id} value={s.id}>{s.name}{s.side === 'BUY' ? ' (CE)' : s.side === 'SELL' ? ' (PE)' : ''}</option>
          ))}
        </select>
      </label>
      <label>
        Index
        <select name="underlying">{data.options.underlyings.map((u) => <option key={u}>{u}</option>)}</select>
      </label>
      <label>
        Timeframe
        <select name="timeframe" defaultValue={15}>
          {data.options.timeframes.map((t) => <option key={t} value={t}>{t} min</option>)}
        </select>
      </label>
      <label>
        Lots
        <input name="lots" type="number" min={1} max={1000} step={1} defaultValue={1} required />
      </label>
      <label>
        SL buffer (index points)
        <input name="slBufferPoints" type="number" min={0} max={1000} step={0.05} defaultValue={5} required />
      </label>
      <button type="submit" className="submit-button compact-submit" disabled={busy}><Plus size={14} /> Add</button>
    </form>
  );
}
