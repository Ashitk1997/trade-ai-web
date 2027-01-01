'use client';

import { useCallback, useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { LoaderCircle, Octagon, Plug, Plus, Settings, ShieldAlert, Sparkles, Trash2, Zap } from 'lucide-react';
import {
  exitText, indiaApi as api, istTime, loginReturn, openPnl, rupees, tone, trailText, type Deployment, type Overview, type RefusedTrade, type Trade,
} from '@/lib/india-auto-trade';
import { TelegramOnly } from './telegram-only';
import { ConfirmActionDialog } from './confirm-action-dialog';
import { IndiaBacktestSection } from './india-backtest-section';
import { IndiaOrderTest } from './india-order-test';
import { IndiaPreview } from './india-preview';
import {
  addForEach, changeEach, combos, joinResults, picksProblem, raisedNote, readIndexPicks, readStrategyPicks, rowBody, type Combo,
} from '@/lib/india-index-picks';
import { alertsApi } from '@/lib/india-strategies';
import { aboutPremium, changedOptions } from '@/lib/ichimoku-options';
import { IndiaStrategyConfig } from './india-strategy-config';
import { IndiaStrategyFields, trailChange, type TrailInput } from './india-strategy-fields';
import { BulkLine, BulkTrail } from './india-bulk';
import { slTrailBuiltIn } from './sl-trail-select';

const REFRESH_MS = 3_000;

export function IndiaAutoTradePanel() {
  const [data, setData] = useState<Overview | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  /** Strategy waiting for the user to confirm real orders. */
  const [confirmLive, setConfirmLive] = useState<{ id: string; name: string; lots: number } | null>(null);
  /** Strategy whose settings are open. */
  const [configId, setConfigId] = useState('');
  const [tab, setTab] = useState<Tab>('live');

  const load = useCallback(async () => {
    try {
      setData(await api<Overview>('overview'));
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load India auto trade.');
    }
  }, []);

  // Back from the broker's login page (Dhan: tokenId, Zerodha: request_token, Angel One: auth_token).
  // Remove it from the address before using it.
  useEffect(() => {
    const back = loginReturn(new URLSearchParams(window.location.search));
    if (!back) return;
    window.history.replaceState(null, '', window.location.pathname);
    setBusy(true);
    api('account/login/finish', 'POST', back)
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
    setNotice('');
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

  /** For each job (auto trade, alerts), one request per index; shows what was added and why anything was not. */
  const addMany: AddMany = async (rows, jobs, problem) => {
    setActionError('');
    setNotice('');
    if (problem) {
      setActionError(problem);
      return;
    }
    setBusy(true);
    try {
      const results = [];
      for (const job of jobs) {
        const mine = job.only ? rows.filter(job.only) : rows;
        if (mine.length) results.push(await addForEach(mine, job.send, jobs.length > 1 ? job.label : ''));
      }
      await load();
      const result = joinResults(...results, { notice: raisedNote(rows), error: '' });
      setNotice(result.notice);
      setActionError(result.error);
    } finally {
      setBusy(false);
    }
  };

  /** One change on many strategies at once. */
  async function changeAll<T>(rows: T[], nameOf: (row: T) => string, send: (row: T) => Promise<unknown>, done: string) {
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      const result = await changeEach(rows, nameOf, send, done);
      await load();
      setNotice(result.notice);
      setActionError(result.error);
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return loadError
      ? <p className="form-error">{loadError}</p>
      : <p className="secure-note"><LoaderCircle size={14} className="spin" /> Loading India auto trade…</p>;
  }

  // Never used and not in the plan: show what it is, the plans and the free backtest.
  if (!data.planAllowed && !data.deployments.length && !data.active.length && !data.history.length) {
    return <IndiaPreview data={data} loadError={loadError} />;
  }

  const strategyName = (id: string) => data.options.strategies.find((s) => s.id === id)?.name ?? id;
  const rowName = (row: Deployment) => `${strategyName(row.strategyId)} ${row.underlying}`;
  const deployments = data.deployments;
  /** Real orders are started one by one, never with "Start all". */
  const startable = deployments.filter((row) => !row.enabled && row.mode !== 'LIVE');
  const stepRows = deployments.filter((row) => !slTrailBuiltIn(row.strategyId));
  const trailRows = deployments.filter((row) => !data.options.strategies.find((s) => s.id === row.strategyId)?.noTrail);
  const setRunning = (enabled: boolean) => void changeAll(
    enabled ? startable : deployments.filter((row) => row.enabled), rowName, (row) => api(`deployments/${row._id}`, 'PATCH', { enabled }), enabled ? 'Started' : 'Stopped',
  );
  const setSlTrail = (slTrail: boolean) => void changeAll(
    stepRows.filter((row) => Boolean(row.slTrail) !== slTrail), rowName, (row) => api(`deployments/${row._id}`, 'PATCH', { slTrail }), slTrail ? 'SL trail at TP1 on' : 'SL trail at TP1 off',
  );
  const setTrail = (trail: TrailInput) => void changeAll(
    trailRows.filter((row) => Object.keys(trailChange(row, trail)).length), rowName, (row) => api(`deployments/${row._id}`, 'PATCH', trailChange(row, trail)), trail.on ? 'Trailing SL (R) set' : 'Trailing SL (R) off',
  );
  const floating = data.active.reduce((sum, t) => sum + openPnl(t), 0);
  const openCount = data.active.filter((t) => t.status === 'OPEN').length;
  const running = data.deployments.filter((d) => d.enabled).length;
  const winRate = data.totals.trades ? Math.round((100 * data.totals.wins) / data.totals.trades) : 0;
  const brokerName = data.account ? data.options.brokers.find((b) => b.id === data.account!.brokerId)?.name ?? data.account.brokerId : '';
  const liveRunning = data.deployments.some((d) => d.enabled && d.mode === 'LIVE');
  const paperRunning = data.deployments.some((d) => d.enabled && d.mode !== 'LIVE');
  /** Live controls appear once live trading is open to the user, or while something is still live. */
  const showLive = Boolean(data.live?.allowed) || data.deployments.some((d) => d.mode === 'LIVE') || data.active.some((t) => t.mode === 'LIVE');

  const brokerNeedsLogin = data.options.brokers.find((b) => b.id === data.account?.brokerId)?.needsLogin ?? true;
  /** Nothing works without the broker, so then it comes first. */
  const brokerFirst = !data.account || (brokerNeedsLogin && new Date(data.account.tokenExpiresAt).getTime() <= Date.now());

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'live', label: 'Live', count: data.active.length },
    { id: 'strategies', label: 'Strategies', count: data.deployments.length },
    { id: 'history', label: 'History', count: data.history.length },
    { id: 'backtest', label: 'Backtest' },
  ];

  return (
    <div className="ia-page">
      {loadError ? <p className="form-error">{loadError} Showing the last known data.</p> : null}
      {actionError ? <p className="form-error" role="alert">{actionError}</p> : null}
      {notice ? <p className="secure-note">{notice}</p> : null}
      {!data.engineRunning ? (
        <p className="form-error" role="alert">
          The trading engine is not running. No setup is checked and open trades are not closed until it is started.
        </p>
      ) : null}
      {!data.planAllowed ? (
        <div className="ia-upsell">
          <Sparkles size={18} />
          <div>
            <strong>Your plan does not include India auto trade</strong>
            <span>Nothing new is traded. Open trades are still managed to their stop, target or 3:15.</span>
          </div>
          <Link className="ia-btn ia-btn-primary" href="/billing?feature=india_auto_trade">See plans</Link>
        </div>
      ) : null}

      <section className="ia-bar">
        <div className="ia-bar-title">
          <h1>India Index Options</h1>
          <div className="ia-bar-pills">
            {liveRunning ? <span className="ia-pill ia-pill-live"><Zap size={11} /> Live</span> : null}
            {paperRunning || !liveRunning ? <span className="ia-pill ia-pill-paper">Paper</span> : null}
            <span className={`ia-pill ${data.engineRunning ? 'ia-pill-ok' : 'ia-pill-bad'}`}>
              <span className={`ia-dot ${data.engineRunning ? 'ia-dot-live' : 'ia-dot-off'}`} /> {data.engineRunning ? 'Engine on' : 'Engine off'}
            </span>
            <span className={`ia-pill ${data.account ? 'ia-pill-ok' : 'ia-pill-bad'}`}>
              <Plug size={12} /> {data.account ? brokerName : 'No broker'}
            </span>
          </div>
        </div>
        <dl className="ia-bar-stats">
          <div><dt>Open P&amp;L</dt><dd style={tone(floating)}>{rupees(floating)}</dd></div>
          <div><dt>Closed P&amp;L</dt><dd style={tone(data.totals.pnl)}>{rupees(data.totals.pnl)}</dd></div>
          <div><dt>Win rate</dt><dd>{data.totals.trades ? `${winRate}%` : '—'} <small>{data.totals.wins}/{data.totals.trades}</small></dd></div>
          <div><dt>Running</dt><dd>{running} <small>of {data.deployments.length}</small></dd></div>
        </dl>
        <button type="button" className="ia-btn ia-btn-danger" disabled={busy} onClick={() => setConfirmStop(true)}>
          <Octagon size={14} /> Stop everything
        </button>
      </section>

      {data.live?.haltedToday ? (
        <p className="form-error" role="alert">
          The daily loss limit for live trading was reached. Live trades were sold and no new live trade is bought until tomorrow.
        </p>
      ) : null}

      {brokerFirst ? <BrokerSection data={data} busy={busy} act={act} onError={setActionError} /> : null}

      <nav className="ia-tabs" role="tablist" aria-label="India auto trade">
        {tabs.map(({ id, label, count }) => (
          <button
            key={id} type="button" role="tab" aria-selected={tab === id}
            className={`ia-tab ${tab === id ? 'ia-tab-on' : ''}`} onClick={() => setTab(id)}
          >
            {label}{count ? <span className="ia-count">{count}</span> : null}
          </button>
        ))}
      </nav>

      {tab === 'live' ? (
        <section className="section-panel ia-card" role="tabpanel">
          {data.active.length === 0 ? (
            <div className="ia-empty-box">
              <p className="ia-empty">
                {running ? `No trade right now. ${running} ${running === 1 ? 'strategy is' : 'strategies are'} watching the index.` : 'No strategy is running.'}
              </p>
              {running ? null : <button type="button" className="ia-btn ia-btn-primary" onClick={() => setTab('strategies')}>Start a strategy</button>}
            </div>
          ) : (
            <div className="ia-rows">
              {openCount ? <p className="ia-muted ia-rows-note">{openCount} open · {data.active.length - openCount} waiting</p> : null}
              {data.active.map((t) => (
                <TradeRow key={t._id} trade={t} name={strategyName(t.strategyId)} busy={busy} onClose={() => void act(`trades/${t._id}/close`, 'POST')} />
              ))}
            </div>
          )}
        </section>
      ) : null}
      {tab === 'live' && data.refused?.length ? <RefusedTrades rows={data.refused} strategyName={strategyName} /> : null}

      {tab === 'strategies' ? (
        <div className="ia-grid" role="tabpanel">
          <Card title="Your strategies" count={data.deployments.length}>
            {data.deployments.length === 0 ? <Empty>No strategy added yet. Add one with the form.</Empty> : (
              <div className="ia-rows">
                {deployments.length > 1 ? (
                  <div className="ia-bulk">
                    <BulkLine
                      label="Strategies" note={deployments.some((row) => !row.enabled && row.mode === 'LIVE') ? 'start LIVE ones one by one' : undefined} on={running} total={deployments.length}
                      startable={data.account && data.planAllowed ? startable.length : 0} busy={busy} onText="Start all" offText="Stop all" onSet={setRunning}
                      confirmOff="No new trade is taken until you start them again, and setups that still wait for their entry are cancelled. Open trades are managed to their exit."
                    />
                    {stepRows.length ? (
                      <BulkLine
                        label="SL trail at TP1" note="closes 50% at TP1 and moves the SL to the entry" on={stepRows.filter((row) => row.slTrail).length}
                        total={stepRows.length} busy={busy} onSet={setSlTrail}
                      />
                    ) : null}
                    {trailRows.length ? (
                      <BulkTrail on={trailRows.filter((row) => row.trailDistanceR !== undefined).length} total={trailRows.length} busy={busy} onApply={setTrail} />
                    ) : null}
                  </div>
                ) : null}
                {data.deployments.map((row) => {
                  const blocked = !row.enabled && (!data.account || !data.planAllowed);
                  const rate = row.stats.trades ? Math.round((100 * row.stats.wins) / row.stats.trades) : 0;
                  const name = strategyName(row.strategyId);
                  return (
                    <article key={row._id} className={`ia-srow ${row.enabled ? 'ia-srow-on' : ''}`}>
                      <button
                        type="button" role="switch" aria-checked={row.enabled} className="ia-switch"
                        aria-label={`${row.enabled ? 'Stop' : 'Start'} ${name}`}
                        disabled={busy || blocked}
                        title={!row.enabled && !data.account ? 'Connect a broker first' : !row.enabled && !data.planAllowed ? 'Not in your plan' : undefined}
                        onClick={() => void act(`deployments/${row._id}`, 'PATCH', { enabled: !row.enabled })}
                      >
                        <span />
                      </button>
                      <div className="ia-srow-name">
                        <strong>{name}</strong>
                        <span>
                          <span className={`ia-ix ia-ix-${row.underlying}`}>{row.underlying}</span>
                          {row.timeframe}m · {row.lots} {row.lots === 1 ? 'lot' : 'lots'}
                          {row.entryUntil ? ` · entries till ${row.entryUntil}` : ''}
                          {row.trailDistanceR !== undefined ? <span className="ia-tag-mint ia-mini">Trail</span> : null}
                          {row.mode === 'LIVE' ? <span className="ia-tag-live ia-mini">LIVE</span> : null}
                        </span>
                        {changedOptions(row) ? <span>{changedOptions(row)}</span> : null}
                      </div>
                      <div className="ia-srow-nums">
                        <div className="ia-srow-num"><span>P&amp;L</span><strong style={tone(row.stats.pnl)}>{rupees(row.stats.pnl)}</strong></div>
                        <div className="ia-srow-num"><span>Trades · win</span><strong>{row.stats.trades}{row.stats.trades ? ` · ${rate}%` : ''}</strong></div>
                      </div>
                      <div className="ia-srow-actions">
                      {showLive ? (
                        <button
                          type="button" className={`ia-btn ia-btn-sm ${row.mode === 'LIVE' ? '' : 'ia-btn-live'}`}
                          disabled={busy || (row.mode !== 'LIVE' && !data.live?.allowed)}
                          title={row.mode === 'LIVE' ? 'Trade this strategy on paper' : 'Place real orders with your broker'}
                          onClick={() => (row.mode === 'LIVE'
                            ? void act(`deployments/${row._id}`, 'PATCH', { mode: 'PAPER' })
                            : setConfirmLive({ id: row._id, name, lots: row.lots }))}
                        >
                          {row.mode === 'LIVE' ? 'Switch to paper' : <><Zap size={12} /> Go live</>}
                        </button>
                      ) : null}
                      <button
                        type="button" className="ia-icon-btn" disabled={busy} title="Configuration"
                        aria-label={`Configuration of ${name}`} aria-expanded={configId === row._id}
                        onClick={() => setConfigId(configId === row._id ? '' : row._id)}
                      >
                        <Settings size={13} />
                      </button>
                      {!row.enabled ? (
                        <button
                          type="button" className="ia-icon-btn" disabled={busy}
                          aria-label={`Remove ${name}`} title="Remove"
                          onClick={() => void act(`deployments/${row._id}`, 'DELETE')}
                        >
                          <Trash2 size={13} />
                        </button>
                      ) : <span className="ia-status-on">Running</span>}
                      </div>
                      {configId === row._id ? (
                        <IndiaStrategyConfig
                          row={row} strategy={data.options.strategies.find((s) => s.id === row.strategyId)} busy={busy}
                          liveMaxLots={row.mode === 'LIVE' ? data.live?.maxLots : undefined}
                          onSave={(body) => act(`deployments/${row._id}`, 'PATCH', body)} onClose={() => setConfigId('')}
                        />
                      ) : null}
                      {row.enabled && row.note && !row.lastError ? <p className="ia-muted ia-srow-error">{row.note}</p> : null}
                      {row.enabled && row.lastError ? <p className="ia-error ia-srow-error">{row.lastError}</p> : null}
                    </article>
                  );
                })}
              </div>
            )}
          </Card>
          <div className="ia-col">
            {brokerFirst ? null : <BrokerSection data={data} busy={busy} act={act} onError={setActionError} />}
            {showLive && data.live ? <LiveLimits data={data} busy={busy} act={act} /> : null}
            {data.account ? (
              <Card title="Test order"><IndiaOrderTest underlyings={data.options.underlyings} brokerName={brokerName} busy={busy} /></Card>
            ) : null}
            <Card title="Add a strategy">
              <AddStrategy data={data} busy={busy} act={act} addMany={addMany} />
            </Card>
          </div>
        </div>
      ) : null}

      {tab === 'history' ? (
        <section className="section-panel ia-card" role="tabpanel">
          {data.history.length === 0 ? <Empty>No closed trades yet.</Empty> : (
            <div className="open-positions-table-wrap">
              <table className="open-positions-table ia-table">
                <thead><tr><th>Exit</th><th>Option</th><th>Strategy</th><th>Lots</th><th>Bought → Sold</th><th>Reason</th><th>P&amp;L</th></tr></thead>
                <tbody>
                  {data.history.map((t) => (
                    <tr key={t._id}>
                      <td>{istTime(t.exitAt)}</td>
                      <td><OptionName trade={t} />{t.mode === 'LIVE' ? <span className="ia-tag-live ia-mini">LIVE</span> : null}</td>
                      <td>{strategyName(t.strategyId)} <span className="ia-muted">{t.timeframe}m</span></td>
                      <td>{lotsText(t)}</td>
                      <td>{t.entryPrice ?? '—'} → {t.target1Price !== undefined ? `${Math.round((t.target1Price ?? 0) * 100) / 100} / ` : ''}{t.exitPrice ?? '—'}</td>
                      <td><span className={`ia-reason ia-reason-${reasonTone(t.exitReason)}`}>{exitText(t.exitReason, t.target1Done)}</span></td>
                      <td><strong style={tone(t.pnl ?? 0)}>{t.pnl === undefined ? '—' : rupees(t.pnl)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.history.length ? <p className="ia-muted ia-rows-note">Last 100 trades, before brokerage and taxes.</p> : null}
        </section>
      ) : null}

      {tab === 'backtest' ? <IndiaBacktestSection data={data} /> : null}

      <ConfirmActionDialog
        open={confirmStop}
        title="Stop everything?"
        subtitle="All strategies stop, waiting setups are cancelled and open trades are sold at the next price. Live trades are sold with real orders."
        confirmLabel="Stop everything"
        onCancel={() => setConfirmStop(false)}
        onConfirm={() => { setConfirmStop(false); void act('stop-all', 'POST'); }}
      />
      <ConfirmActionDialog
        open={confirmLive !== null}
        eyebrow="Real money"
        title={`Trade ${confirmLive?.name ?? ''} live?`}
        subtitle={`From the next setup this strategy buys and sells real options in your ${brokerName || 'broker'} account (${confirmLive?.lots ?? 0} ${confirmLive?.lots === 1 ? 'lot' : 'lots'}), with a stop order at the broker. Losses are real. Live trades stop for the day at a loss of ${rupees(data.live?.maxDailyLoss ?? 0)}.`}
        confirmLabel="Yes, trade live"
        confirmIcon={<Zap size={14} />}
        onCancel={() => setConfirmLive(null)}
        onConfirm={() => {
          const row = confirmLive;
          setConfirmLive(null);
          if (row) void act(`deployments/${row.id}`, 'PATCH', { mode: 'LIVE', confirmLive: true });
        }}
      />
    </div>
  );
}

type Tab = 'live' | 'strategies' | 'history' | 'backtest';

const reasonTone = (reason?: string) =>
  (reason === 'TARGET' || reason === 'TRAILING_STOP' ? 'good' : reason === 'STOP_LOSS' ? 'bad' : 'neutral');

/** "2 lots × 65 = 130"; before the entry the lot size is not known yet. */
const lotsText = (t: Trade) => {
  const lots = `${t.lots} ${t.lots === 1 ? 'lot' : 'lots'}`;
  return t.quantity && t.lots ? `${lots} × ${t.quantity / t.lots} = ${t.quantity}` : lots;
};
const expiryText = (expiry?: string) => (expiry
  ? new Date(`${expiry.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' }) : '');

/** Index and option, e.g. NIFTY · 25700 CE · 22 Dec. */
function OptionName({ trade: t }: { trade: Pick<Trade, 'side' | 'underlying' | 'strike' | 'expiry'> }) {
  const type = t.side === 'BUY' ? 'CE' : 'PE';
  return (
    <span className="ia-optname">
      <span className={`ia-ix ia-ix-${t.underlying}`}>{t.underlying}</span>
      <span className={`ia-opt ${type === 'CE' ? 'ia-opt-ce' : 'ia-opt-pe'}`}>{t.strike ? `${t.strike} ` : ''}{type}</span>
      {t.expiry ? <span className="ia-muted">{expiryText(t.expiry)}</span> : null}
    </span>
  );
}

export function Card({ title, count, note, actions, children }: {
  title: string; count?: number; note?: string; actions?: ReactNode; children: ReactNode;
}) {
  return (
    <section className="section-panel ia-card">
      <div className="panel-heading">
        <div className="ia-card-title">
          <h2>{title}</h2>
          {count === undefined ? null : <span className="ia-count">{count}</span>}
          {note ? <span className="ia-muted">{note}</span> : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="ia-empty">{children}</p>;

/** Where `value` lies from the stop (0) to the target (1; without a target, 3 times the risk); works for buy and sell setups. */
const place = (t: Trade, value: number) => Math.min(1, Math.max(0, (value - t.spotStop) / ((t.spotTarget ?? 4 * t.spotEntry - 3 * t.spotStop) - t.spotStop || 1)));

/** One trade in a compact row: what is held, the money, and the index between stop and target. */
function TradeRow({ trade: t, name, busy, onClose }: { trade: Trade; name: string; busy: boolean; onClose: () => void }) {
  const isOpen = t.status === 'OPEN';
  const pnl = openPnl(t);
  const live = t.mode === 'LIVE';
  const entry = place(t, t.spotEntry);
  const now = t.lastSpot === undefined || !isOpen ? undefined : place(t, t.lastSpot);
  const stop = t.trailStop !== undefined ? place(t, t.trailStop) : t.target1Done ? entry : 0;
  const sl = t.trailStop ?? (t.target1Done ? t.spotEntry : t.spotStop);
  return (
    <article className={`ia-trow ${isOpen ? (pnl >= 0 ? 'ia-trow-up' : 'ia-trow-down') : 'ia-trow-wait'}`}>
      <div className="ia-trow-top">
        <span className="ia-optname">
          <OptionName trade={t} />
          {live ? <span className="ia-tag-live ia-mini">LIVE</span> : null}
        </span>
        <span className="ia-trow-lots">{lotsText(t)}</span>
        <span className="ia-trow-px">
          {t.liveStep === 'ENTERING' ? <>Buying at the broker…</>
            : isOpen ? <>Buy <b>{t.entryPrice}</b> → Now <b>{t.lastPrice ?? '—'}</b></> : <>Waiting for index <b>{t.spotEntry}</b></>}
        </span>
        <strong className="ia-trow-pnl" style={isOpen ? tone(pnl) : undefined}>{isOpen ? rupees(pnl) : 'Waiting'}</strong>
        {isOpen ? (
          <button type="button" className="ia-btn ia-btn-sm" disabled={busy || t.exitRequested || t.liveStep === 'EXITING'} onClick={onClose}>
            {t.exitRequested || t.liveStep === 'EXITING' ? 'Closing…' : 'Close'}
          </button>
        ) : <span />}
      </div>
      <div className="ia-trow-bottom">
        <span className="ia-trow-strat">{name} · {t.timeframe}m</span>
        <div className="ia-mini-levels" aria-label={`Index: stop loss ${sl}, entry ${t.spotEntry}, target ${t.spotTarget ?? 'none'}`}>
          <span className="ia-mini-sl">SL {sl}{t.trailStop !== undefined ? ' (trail)' : t.target1Done ? ' (cost)' : ''}{aboutPremium(t.premiumStop)}</span>
          <div className="ia-levels-track" style={{ '--entry': `${entry * 100}%` } as CSSProperties}>
            {stop > 0 ? <span className="ia-levels-locked" style={{ width: `${stop * 100}%` }} /> : null}
            {now === undefined ? null : (
              <span
                className={`ia-levels-fill ${now >= entry ? 'ia-levels-up' : 'ia-levels-down'}`}
                style={{ left: `${Math.min(entry, now) * 100}%`, width: `${Math.abs(now - entry) * 100}%` }}
              />
            )}
            <span className="ia-levels-entry" style={{ left: `${entry * 100}%` }} title={`Entry ${t.spotEntry}`} />
            {t.spotTarget1 === undefined ? null : <span className="ia-levels-tp1" style={{ left: `${place(t, t.spotTarget1) * 100}%` }} title={`TP1 ${t.spotTarget1}`} />}
            {now === undefined ? null : <span className="ia-levels-now" style={{ left: `${now * 100}%` }} title={`Index ${t.lastSpot}`} />}
          </div>
          <span className="ia-mini-tp">{t.spotTarget === undefined ? 'Own exits' : t.trailRemoveTarget ? 'No target' : `TP ${t.spotTarget}${aboutPremium(t.premiumTarget)}`}</span>
        </div>
        <span className="ia-trow-meta">
          Entry {t.spotEntry}{now !== undefined ? ` · Index ${t.lastSpot}` : ''}
          {t.spotTarget1 === undefined ? '' : t.target1Done ? (t.target1Quantity ? ` · TP1 hit, ${t.target1Quantity} sold at ${t.target1Price}` : ' · TP1 hit, lot held') : ` · TP1 ${t.spotTarget1}${aboutPremium(t.premiumTarget1)}`}
          {t.partSales?.length ? ` · ${t.target1Quantity} sold at ${Math.round((t.target1Price ?? 0) * 100) / 100}` : ''}
          {t.trailDistanceR !== undefined ? ` · Trail ${trailText(t)}` : ''}
        </span>
        {t.orderText ? <span className="ia-trow-meta">{t.orderText}</span> : null}
        {live && t.liveError ? <p className="ia-error ia-trow-error">{t.liveError}</p> : null}
      </div>
    </article>
  );
}

/** Live setups that were not bought, with what the broker said. */
function RefusedTrades({ rows, strategyName }: { rows: RefusedTrade[]; strategyName: (id: string) => string }) {
  return (
    <Card title="Live orders not placed or filled" count={rows.length} note="last 7 days">
      <div className="ia-rows">
        {rows.map((t) => (
          <article key={t._id} className="ia-trow ia-trow-down">
            <div className="ia-refused">
              <OptionName trade={t} />
              <span className="ia-reason ia-reason-bad">{exitText(t.exitReason)}</span>
              <span className="ia-muted">{strategyName(t.strategyId)} · {t.timeframe}m · {t.lots} {t.lots === 1 ? 'lot' : 'lots'} · {istTime(t.updatedAt)}</span>
            </div>
            {t.orderText ? <span className="ia-muted">{t.orderText}</span> : null}
            {t.liveError ? <p className="ia-error ia-trow-error">{t.liveError}</p> : null}
          </article>
        ))}
      </div>
    </Card>
  );
}

/** `only`: the rows this job is for (all when missing). */
type AddJob = { label: string; send: (row: Combo) => Promise<unknown>; only?: (row: Combo) => boolean };
type AddMany = (rows: Combo[], jobs: AddJob[], problem: string) => Promise<void>;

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
  /** The brokers the owner offers. One turned off stays listed only for the account already connected to it. */
  const offered = data.options.brokers.filter((b) => b.enabled !== false);
  const [brokerId, setBrokerId] = useState(
    offered.some((b) => b.id === account?.brokerId) ? account!.brokerId : offered[0]?.id ?? '',
  );
  const [clientId, setClientId] = useState(account?.clientId ?? '');
  const [opening, setOpening] = useState(false);
  const broker = offered.find((b) => b.id === brokerId);
  /** Zerodha and Angel One work only with their login page; Dhan also takes a pasted token. */
  const canPaste = Boolean(broker?.tokenSteps);
  const accountBroker = data.options.brokers.find((b) => b.id === account?.brokerId);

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

  const state = !account ? 'Not connected' : mustLogIn ? 'Token expired' : expired ? 'Login ended' : 'Connected';
  return (
    <Card
      title="Broker"
      actions={account ? (
        <div className="ia-row">
          {!mustLogIn ? (
            <button type="button" className="ia-btn" disabled={busy} onClick={() => setEditing(!editing)}>
              {editing ? 'Cancel' : accountBroker?.tokenSteps ? 'Change token' : 'Log in again'}
            </button>
          ) : null}
          <button type="button" className="ia-btn" disabled={busy} onClick={() => void act('account', 'DELETE')}>Disconnect</button>
        </div>
      ) : undefined}
    >
      {account ? (
        <div className="ia-broker">
          <span className={`ia-broker-logo ${mustLogIn ? 'ia-broker-bad' : ''}`}><Plug size={16} /></span>
          <div>
            <strong>{data.options.brokers.find((b) => b.id === account.brokerId)?.name ?? account.brokerId} · {account.clientId}</strong>
            <span>
              <span className={mustLogIn ? 'ia-status-bad' : 'ia-status-on'}>{state}</span>
              {' · '}
              {mustLogIn ? (accountBroker?.login ? 'log in again' : 'paste a new token')
                : expired ? 'paper trading goes on without it; log in again for live trades' : `valid until ${istTime(account.tokenExpiresAt)}`}
            </span>
          </div>
        </div>
      ) : (
        <p className="ia-empty">
          {offered.length ? `Connect your ${offered.map((b) => b.name).join(' / ')} account.` : 'No broker is offered right now.'}
        </p>
      )}
      {account && accountBroker?.enabled === false ? (
        <p className="cs-config-hint">{accountBroker.name} is no longer offered. It keeps working until you disconnect it.</p>
      ) : null}
      {account?.lastError ? <p className="ia-error">{account.lastError}</p> : null}
      {showForm && offered.length ? (
        <form className="cs-config-grid ia-form" onSubmit={(event) => void connect(event)}>
          <label>
            Broker
            <select name="brokerId" value={brokerId} onChange={(event) => setBrokerId(event.target.value)}>
              {offered.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          {canPaste || broker?.login === 'client' ? (
            <label>
              Client ID
              <input name="clientId" required value={clientId} onChange={(event) => setClientId(event.target.value)} autoComplete="off" />
            </label>
          ) : null}
          {broker?.login ? (
            <button
              type="button" className="submit-button compact-submit"
              disabled={busy || opening || (broker.login === 'client' && !clientId.trim())}
              onClick={() => void login()}
            >
              {opening ? <LoaderCircle size={14} className="spin" /> : null} Login with {broker.name}
            </button>
          ) : null}
          {canPaste ? (
            <>
              <label className="cs-config-field-wide">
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
            </>
          ) : null}
          {!canPaste && !broker?.login ? (
            <p className="cs-config-hint cs-config-field-wide">Login with {broker?.name} is not set up yet. Try again later.</p>
          ) : null}
        </form>
      ) : null}
      {showForm && broker?.tokenSteps ? (
        <details className="ia-steps">
          <summary>How to get the {broker.name} access token</summary>
          <ol>{broker.tokenSteps.map((step) => <li key={step}>{step}</li>)}</ol>
        </details>
      ) : null}
      {showForm && broker?.login ? (
        <p className="cs-config-hint">
          Login opens {broker.name}&apos;s own page. Your mobile number, OTP and PIN are entered there and are never seen by this app.
        </p>
      ) : null}
    </Card>
  );
}

/** Live trading limits, today's live result, and what the broker needs. */
function LiveLimits({ data, busy, act }: SectionProps) {
  const live = data.live!;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await act('account/live', 'PATCH', { maxLots: Number(form.get('maxLots')), maxDailyLoss: Number(form.get('maxDailyLoss')) });
  }
  return (
    <Card title="Live trading" note={live.allowed ? undefined : 'not open for this account'}>
      <div className="ia-live-today">
        <span><ShieldAlert size={14} /> Today live</span>
        <strong style={tone(live.todayPnl)}>{rupees(live.todayPnl)}</strong>
        <span className="ia-muted">{live.todayTrades} closed{live.haltedToday ? ' · stopped for today' : ''}</span>
      </div>
      <form className="cs-config-grid ia-form" onSubmit={(event) => void save(event)}>
        <label>
          Max lots per trade
          <input name="maxLots" type="number" min={1} max={50} step={1} defaultValue={live.maxLots} required />
        </label>
        <label>
          Stop for the day at a loss of (₹)
          <input name="maxDailyLoss" type="number" min={500} max={1000000} step={100} defaultValue={live.maxDailyLoss} required />
        </label>
        <button type="submit" className="submit-button compact-submit" disabled={busy || !data.account}>Save limits</button>
      </form>
      <p className="cs-config-hint">
        Live orders go to your broker from this server. Dhan accepts API orders only from an IP address you whitelist
        (Dhan Web, Profile, Trading &amp; Data APIs): add this server&apos;s static IP there first. Entries are limit orders
        a little above the last price; a stop order is kept at the broker while the option is held.
      </p>
    </Card>
  );
}

function AddStrategy({ data, busy, addMany }: SectionProps & { addMany: AddMany }) {
  const [alerts, setAlerts] = useState(false);
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const strategies = readStrategyPicks(form, data.options.strategies);
    const indices = readIndexPicks(form, data.options.underlyings);
    const trail = {
      ...(form.get('trailDistanceR') === null ? {} : {
        trailStartR: Number(form.get('trailStartR')),
        trailDistanceR: Number(form.get('trailDistanceR')),
        trailRemoveTarget: form.get('trailRemoveTarget') === 'on',
      }),
    };
    const targetR = Number(form.get('targetR'));
    const slTrail = form.get('slTrail') === 'on';
    const jobs: AddJob[] = [{
      label: 'Auto trade',
      send: (row) => api('deployments', 'POST', { ...rowBody(row), ...trail, ...(slTrail ? { slTrail: true } : {}), ...(targetR && !row.fixedTarget ? { targetR } : {}), ...(row.stopPoints ? { stopPoints: row.stopPoints } : {}) }),
    }];
    // Alerts go to the default Telegram group; the trailing stop, the SL and the target are only for trading. India Fusion AI has its own alerts.
    if (alerts) {
      jobs.push({ label: 'Alerts', send: (row) => alertsApi('settings', 'POST', rowBody(row)), only: (row) => !row.tradeOnly });
    }
    await addMany(combos(strategies, indices), jobs, picksProblem(strategies, indices));
  }

  return (
    <form className="cs-config-grid ia-form" onSubmit={(event) => void add(event)}>
      <IndiaStrategyFields options={data.options} />
      <TelegramOnly>
        <label className="cs-config-check cs-config-field-wide">
          <span>
            <input type="checkbox" checked={alerts} onChange={(event) => setAlerts(event.target.checked)} />{' '}
            Also send Telegram alerts
          </span>
          <small>Same strategy, indices, lots and SL buffer, to your default group on India Index Strategies.</small>
        </label>
      </TelegramOnly>
      <button type="submit" className="submit-button compact-submit ia-form-submit" disabled={busy}>
        <Plus size={14} /> {alerts ? 'Add strategy + alerts' : 'Add strategy'}
      </button>
    </form>
  );
}
