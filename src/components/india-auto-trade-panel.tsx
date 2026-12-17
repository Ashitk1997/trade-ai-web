'use client';

import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import Link from 'next/link';
import { LoaderCircle, Octagon, Play, Plus, Square, Trash2 } from 'lucide-react';
import { exitText, indiaApi as api, istTime, openPnl, rupees, tone, trailText, type Overview } from '@/lib/india-auto-trade';
import { ConfirmActionDialog } from './confirm-action-dialog';
import { IndiaBacktestSection } from './india-backtest-section';
import { IndiaStrategyFields } from './india-strategy-fields';

const REFRESH_MS = 3_000;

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

  // Back from the broker's login page with a one-time id. Remove it from the address before using it.
  useEffect(() => {
    const tokenId = new URLSearchParams(window.location.search).get('tokenId');
    if (!tokenId) return;
    window.history.replaceState(null, '', window.location.pathname);
    setBusy(true);
    api('account/login/finish', 'POST', { tokenId })
      .then(load)
      .catch((error: unknown) => setActionError(error instanceof Error ? error.message : 'Broker login failed.'))
      .finally(() => setBusy(false));
  }, [load]);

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
  const floating = data.active.reduce((sum, t) => sum + openPnl(t), 0);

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
          <div className="suite-stat-chip"><div><span>Open P&amp;L</span><strong style={tone(floating)}>{rupees(floating)}</strong></div></div>
          <div className="suite-stat-chip"><div><span>Closed P&amp;L</span><strong style={tone(data.totals.pnl)}>{rupees(data.totals.pnl)}</strong></div></div>
          <div className="suite-stat-chip"><div><span>Closed trades</span><strong>{data.totals.trades}</strong></div></div>
          <div className="suite-stat-chip"><div><span>Wins</span><strong>{data.totals.wins}</strong></div></div>
        </div>
        <p className="cs-config-hint">P&amp;L is before brokerage and taxes.</p>
      </section>

      <BrokerSection data={data} busy={busy} act={act} onError={setActionError} />

      <section className="section-panel strategy-config-panel">
        <div className="panel-heading"><h2>Strategies</h2></div>
        <AddStrategy data={data} busy={busy} act={act} />
        {data.deployments.length === 0 ? <p className="cs-config-hint">No strategy added yet.</p> : (
          <div className="open-positions-table-wrap">
            <table className="open-positions-table">
              <thead><tr><th>Strategy</th><th>Index</th><th>Timeframe</th><th>Lots</th><th>SL buffer</th><th>SL trail</th><th>Trades</th><th>Wins</th><th>P&amp;L</th><th>Status</th><th /></tr></thead>
              <tbody>
                {data.deployments.map((row) => (
                  <tr key={row._id}>
                    <td>{strategyName(row.strategyId)}</td>
                    <td>{row.underlying}</td>
                    <td>{row.timeframe} min</td>
                    <td>{row.lots}</td>
                    <td>{row.slBufferPoints} pts</td>
                    <td>{trailText(row)}</td>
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
                  const pnl = openPnl(t);
                  const isOpen = t.status === 'OPEN';
                  return (
                    <tr key={t._id}>
                      <td>{strategyName(t.strategyId)} · {t.underlying} {t.timeframe}m</td>
                      <td>{t.spotEntry}</td>
                      <td>
                        {t.trailStop !== undefined ? `${t.trailStop} (trailing)` : t.target1Done ? `${t.spotEntry} (breakeven)` : t.spotStop}
                        {t.trailDistanceR !== undefined ? <div className="cs-config-hint">trail {trailText(t)}</div> : null}
                      </td>
                      <td>
                        {t.spotTarget1 === undefined ? t.spotTarget : (
                          <>
                            <div style={t.target1Done ? { color: 'var(--mint)' } : undefined}>
                              TP1 {t.spotTarget1}{t.target1Done ? ` hit, ${t.target1Quantity} sold at ${t.target1Price}` : ''}
                            </div>
                            <div>TP2 {t.spotTarget}</div>
                          </>
                        )}
                      </td>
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
              <thead><tr><th>Entry time</th><th>Exit time</th><th>Strategy</th><th>Option</th><th>Qty</th><th>Bought at</th><th>Sold at</th><th>Index SL</th><th>Index TP</th><th>Reason</th><th>P&amp;L</th></tr></thead>
              <tbody>
                {data.history.map((t) => (
                  <tr key={t._id}>
                    <td>{istTime(t.entryAt)}</td>
                    <td>{istTime(t.exitAt)}</td>
                    <td>{strategyName(t.strategyId)} · {t.timeframe}m</td>
                    <td>{t.optionSymbol}</td>
                    <td>{t.quantity}</td>
                    <td>{t.entryPrice}</td>
                    <td>{t.target1Done ? `${t.target1Price} / ` : ''}{t.exitPrice ?? '—'}</td>
                    <td>{t.spotStop}</td>
                    <td>{t.spotTarget1 === undefined ? '' : `${t.spotTarget1} / `}{t.spotTarget}</td>
                    <td>{exitText(t.exitReason, t.target1Done)}</td>
                    <td style={tone(t.pnl ?? 0)}>{t.pnl === undefined ? '—' : rupees(t.pnl)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <IndiaBacktestSection data={data} />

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

function BrokerSection({ data, busy, act, onError }: SectionProps & { onError: (message: string) => void }) {
  const { account } = data;
  const expired = account ? new Date(account.tokenExpiresAt).getTime() <= Date.now() : false;
  const [editing, setEditing] = useState(false);
  /** Live prices come from the login, so nothing works without it. */
  const needsLogin = data.options.brokers.find((b) => b.id === account?.brokerId)?.needsLogin ?? true;
  const mustLogIn = expired && needsLogin;
  const showForm = !account || mustLogIn || editing;
  const [brokerId, setBrokerId] = useState(account?.brokerId ?? data.options.brokers[0]?.id ?? '');
  const [clientId, setClientId] = useState(account?.clientId ?? '');
  const [opening, setOpening] = useState(false);
  const broker = data.options.brokers.find((b) => b.id === brokerId);

  async function login() {
    setOpening(true);
    onError('');
    try {
      const { url } = await api<{ url: string }>('account/login', 'POST', { brokerId, clientId: clientId.trim() });
      window.location.assign(url);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Broker login failed.');
      setOpening(false);
    }
  }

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
            {!mustLogIn ? (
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
          {mustLogIn ? 'token has expired, paste a new one' : expired ? 'login has ended; paper trading goes on without it' : `token valid until ${istTime(account.tokenExpiresAt)}`}
        </p>
      ) : null}
      {account?.lastError ? <p className="form-error" style={{ marginTop: 6 }}>{account.lastError}</p> : null}
      {showForm ? (
        <form className="cs-config-grid" style={{ margin: '12px 0' }} onSubmit={(event) => void connect(event)}>
          <label>
            Broker
            <select name="brokerId" value={brokerId} onChange={(event) => setBrokerId(event.target.value)}>
              {data.options.brokers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <label>
            Client ID
            <input name="clientId" required value={clientId} onChange={(event) => setClientId(event.target.value)} autoComplete="off" />
          </label>
          {broker?.login ? (
            <button
              type="button" className="submit-button compact-submit"
              disabled={busy || opening || (broker.login === 'client' && !clientId.trim())}
              onClick={() => void login()}
            >
              {opening ? <LoaderCircle size={14} className="spin" /> : null} Login with {broker.name}
            </button>
          ) : null}
          <label>
            {broker?.login ? 'Or paste an access token' : 'Access token'}
            {/* Not type="password": browsers would fill in the saved website login, also in Client ID. */}
            <input
              name="accessToken" type="text" required autoComplete="off" spellCheck={false}
              style={{ WebkitTextSecurity: 'disc' } as CSSProperties}
            />
          </label>
          <button type="submit" className="submit-button compact-submit" disabled={busy}>
            {busy ? <LoaderCircle size={14} className="spin" /> : null} Connect
          </button>
        </form>
      ) : null}
      {showForm && broker?.tokenSteps ? (
        <div className="cs-config-hint" style={{ maxWidth: 'none' }}>
          <b>How to get the {broker.name} access token</b>
          <ol style={{ margin: '6px 0 0', paddingLeft: 18 }}>
            {broker.tokenSteps.map((step) => <li key={step}>{step}</li>)}
          </ol>
        </div>
      ) : null}
      {showForm && broker?.login ? (
        <p className="cs-config-hint">
          Login opens {broker.name}&apos;s own page. Your mobile number, OTP and PIN are entered there and are never seen by this app.
        </p>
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
      ...(form.get('trailDistanceR') === null ? {} : {
        trailStartR: Number(form.get('trailStartR')),
        trailDistanceR: Number(form.get('trailDistanceR')),
        trailRemoveTarget: form.get('trailRemoveTarget') === 'on',
      }),
    });
  }

  return (
    <form className="cs-config-grid" style={{ margin: '12px 0' }} onSubmit={(event) => void add(event)}>
      <IndiaStrategyFields options={data.options} />
      <button type="submit" className="submit-button compact-submit" disabled={busy}><Plus size={14} /> Add</button>
    </form>
  );
}
