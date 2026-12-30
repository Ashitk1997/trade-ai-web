'use client';

import { aboutPremium } from '@/lib/ichimoku-options';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock, LoaderCircle, Receipt, TrendingDown, TrendingUp, Wallet, X, Zap } from 'lucide-react';
import {
  indiaApi as api, istTime, rupees, tone,
  type HighFields, type HistoryResult, type IndiaClosedPosition, type IndiaPosition, type IndiaPositionHistory, type IndiaPositions, type PositionFilter,
} from '@/lib/india-auto-trade';
import { ConfirmActionDialog } from './confirm-action-dialog';
import { ClosedInsights, ReportActions } from './india-closed-insights';

/** The engine prices open trades every second; with nothing open, a slower refresh is enough. */
const LIVE_MS = 1_000;
const IDLE_MS = 3_000;
const FILTERS: Array<{ id: PositionFilter; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'PAPER', label: 'Paper' },
  { id: 'LIVE', label: 'Live' },
];

type Which = 'PROFIT' | 'LOSS';
type Tab = 'OPEN' | 'CLOSED' | 'WAITING';

const EXIT_LABEL: Record<string, string> = {
  TARGET: 'Target', CONVERSION: 'Conversion line', BASE: 'Base line', CLOUD: 'Cloud exit', STOP_LOSS: 'Stop loss', BREAKEVEN: 'Cost (SL at entry)', TRAILING_STOP: 'Trailing stop',
  SQUARE_OFF: '3:15 square-off', LATE_SQUARE_OFF: 'Late square-off', MANUAL: 'Closed by you', DAILY_LOSS_LIMIT: 'Daily loss limit',
  BROKER_STOP: 'Broker stop', SESSION_END: 'Session end', STOPPED: 'Strategy stopped', PLAN_ENDED: 'Plan ended',
};

const pnlOf = (row: { pnl?: number }) => row.pnl ?? 0;
const matches = (row: { mode: string }, filter: PositionFilter) => filter === 'ALL' || row.mode === filter;
const num = (value?: number) => (value === undefined ? '—' : value.toLocaleString('en-IN', { maximumFractionDigits: 2 }));
const money = (value?: number) => (value === undefined ? '—' : `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`);
const signedPts = (value?: number) => (value === undefined ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value)} pts`);
const clockText = (at: Date) => at.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const round2 = (value: number) => Math.round(value * 100) / 100;
const sum = <T,>(rows: T[], pick: (row: T) => number | undefined) => round2(rows.reduce((total, row) => total + (pick(row) ?? 0), 0));

/** Rupees that flash green or red for a moment when the value goes up or down. */
function LivePnl({ value, className }: { value?: number; className?: string }) {
  const last = useRef(value);
  const [flash, setFlash] = useState<{ dir: 'up' | 'down'; n: number } | null>(null);
  useEffect(() => {
    const before = last.current;
    last.current = value;
    if (before === undefined || value === undefined || before === value) return;
    setFlash((old) => ({ dir: value > before ? 'up' : 'down', n: (old?.n ?? 0) + 1 }));
  }, [value]);
  return (
    <strong
      key={flash?.n ?? 0}
      className={`${className ?? ''} ip-live-num${flash ? ` ip-flash-${flash.dir}` : ''}`}
      style={tone(value ?? 0)}
    >
      {value === undefined ? '—' : rupees(round2(value))}
    </strong>
  );
}

function ModeTag({ mode }: { mode: 'PAPER' | 'LIVE' }) {
  return mode === 'LIVE' ? <span className="ia-tag-live ia-mini"><Zap size={10} /> LIVE</span> : <span className="ip-paper">PAPER</span>;
}

/** Indian market → Positions, laid out like a broker's: open, closed today and waiting, with capital and charges. */
export function IndiaPositionsPanel() {
  const [data, setData] = useState<IndiaPositions | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<PositionFilter>('ALL');
  const [tab, setTab] = useState<Tab>('OPEN');
  const [confirm, setConfirm] = useState<Which | null>(null);
  const [cancelAll, setCancelAll] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<IndiaPositions>('positions'));
      setUpdatedAt(new Date());
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load India positions.');
    }
  }, []);

  const hasOpen = Boolean(data?.open.length);
  // The next call starts after the previous one ends, so a slow answer never piles up calls.
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      if (!document.hidden) await load();
      if (active) timer = setTimeout(() => void poll(), hasOpen ? LIVE_MS : IDLE_MS);
    };
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [load, hasOpen]);

  const open = useMemo(() => (data?.open ?? []).filter((row) => matches(row, filter)), [data, filter]);
  const closed = useMemo(() => (data?.closed ?? []).filter((row) => matches(row, filter)), [data, filter]);
  const waiting = useMemo(() => (data?.waiting ?? []).filter((row) => matches(row, filter)), [data, filter]);
  const ready = open.filter((row) => !row.closing);
  const profitable = ready.filter((row) => pnlOf(row) > 0);
  const losing = ready.filter((row) => pnlOf(row) < 0);
  const liveCount = (rows: IndiaPosition[]) => rows.filter((row) => row.mode === 'LIVE').length;

  // Today = open now + closed today, on the chosen paper/live filter.
  const openPnl = sum(open, (row) => row.pnl);
  const closedPnl = sum(closed, (row) => row.pnl);
  const charges = round2(sum(open, (row) => row.charges) + sum(closed, (row) => row.charges));
  const gross = round2(openPnl + closedPnl);
  const net = round2(gross - charges);
  const capitalInUse = sum(open, (row) => row.capital);

  async function closeOne(id: string) {
    setBusy(true);
    setActionError('');
    try {
      await api(`trades/${id}/close`, 'POST');
      setNotice('Closing the position at the next price.');
      await load();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not close the position.');
    } finally {
      setBusy(false);
    }
  }

  async function cancelOne(id: string) {
    setBusy(true);
    setActionError('');
    try {
      const result = await api<{ cancelled: number; closing: number }>(`trades/${id}/cancel`, 'POST');
      setNotice(result.closing ? 'The buy order was already sent: the option is sold as soon as it fills.' : 'Setup cancelled. The strategy keeps looking for the next one.');
      await load();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not cancel the setup.');
    } finally {
      setBusy(false);
    }
  }

  async function cancelWaiting() {
    setBusy(true);
    setActionError('');
    try {
      const result = await api<{ cancelled: number; closing: number }>('positions/cancel-waiting', 'POST', { mode: filter });
      setNotice(`${result.cancelled} ${result.cancelled === 1 ? 'setup' : 'setups'} cancelled${
        result.closing ? `; ${result.closing} with a buy order already sent will be sold as soon as it fills` : ''}.`);
      await load();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not cancel the setups.');
    } finally {
      setBusy(false);
      setCancelAll(false);
    }
  }

  async function closeAll(which: Which) {
    setBusy(true);
    setActionError('');
    try {
      const result = await api<{ closing: number }>('positions/close', 'POST', { which, mode: filter });
      setNotice(result.closing
        ? `Closing ${result.closing} ${which === 'PROFIT' ? 'profitable' : 'losing'} ${result.closing === 1 ? 'position' : 'positions'} at the next price.`
        : `No ${which === 'PROFIT' ? 'profitable' : 'losing'} position to close.`);
      await load();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not close the positions.');
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  if (!data) {
    return (
      <div className="ip-page">
        {loadError ? <p className="form-error">{loadError}</p> : <p className="ia-muted"><LoaderCircle size={14} className="spin" /> Loading positions…</p>}
      </div>
    );
  }

  const pending = confirm === 'PROFIT' ? profitable : losing;
  const pendingLive = liveCount(pending);
  const tabs: Array<{ id: Tab; label: string; count: number }> = [
    { id: 'OPEN', label: 'Open positions', count: open.length },
    { id: 'CLOSED', label: 'Closed positions', count: closed.length },
    { id: 'WAITING', label: 'Waiting for entry', count: waiting.length },
  ];

  return (
    <div className="ip-page">
      {loadError ? <p className="form-error">{loadError} Showing the last known data.</p> : null}
      {actionError ? <p className="form-error" role="alert">{actionError}</p> : null}
      {notice ? <p className="secure-note">{notice}</p> : null}

      <section className="ip-hero">
        <div className="ip-hero-main">
          <span className="ip-kicker">
            <Wallet size={13} /> Today&apos;s net P&amp;L {filter === 'ALL' ? '' : `· ${filter.toLowerCase()}`}
            {open.length ? <span className="ip-live"><i /> LIVE</span> : null}
          </span>
          <LivePnl value={net} className="ip-total" />
          <div className="ip-breakup">
            <span>Gross <b style={tone(gross)}>{rupees(gross)}</b></span>
            <span><Receipt size={12} /> Brokerage &amp; taxes <b className="ip-down">−{rupees(charges)}</b></span>
          </div>
          <span className="ia-muted">
            Est. charges at today&apos;s rates{updatedAt ? ` · updated ${clockText(updatedAt)}` : ''}
          </span>
        </div>
        <dl className="ip-stats">
          <div><dt>Unrealised</dt><dd style={tone(openPnl)}>{rupees(openPnl)}</dd></div>
          <div><dt>Realised</dt><dd style={tone(closedPnl)}>{rupees(closedPnl)}</dd></div>
          <div><dt>Capital in use</dt><dd>{money(capitalInUse)}</dd></div>
          <div><dt>Profit · Loss</dt><dd><span className="ip-up">{profitable.length}</span> · <span className="ip-down">{losing.length}</span></dd></div>
        </dl>
      </section>

      <section className="section-panel ip-card">
        <div className="ip-tabs" role="tablist" aria-label="Positions">
          {tabs.map((item) => (
            <button
              key={item.id} type="button" role="tab" aria-selected={tab === item.id}
              className={tab === item.id ? 'ip-tab-on' : ''} onClick={() => setTab(item.id)}
            >
              {item.label} <span className="ip-tab-count">{item.count}</span>
            </button>
          ))}
        </div>

        <div className="ip-toolbar">
          <div className="ip-filter" role="tablist" aria-label="Paper or live">
            {FILTERS.map((item) => (
              <button
                key={item.id} type="button" role="tab" aria-selected={filter === item.id}
                className={filter === item.id ? 'ip-filter-on' : ''} onClick={() => setFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          {tab === 'OPEN' ? (
            <>
              <button type="button" className="ip-btn ip-btn-profit" disabled={busy || !profitable.length} onClick={() => setConfirm('PROFIT')}>
                <TrendingUp size={15} /> Close all profitable positions <span className="ip-btn-count">{profitable.length}</span>
              </button>
              <button type="button" className="ip-btn ip-btn-loss" disabled={busy || !losing.length} onClick={() => setConfirm('LOSS')}>
                <TrendingDown size={15} /> Close all losing positions <span className="ip-btn-count">{losing.length}</span>
              </button>
            </>
          ) : null}
        </div>

        {tab === 'WAITING' && waiting.length ? (
          <div className="ip-toolbar ip-toolbar-end">
            <button type="button" className="ip-btn ip-btn-loss" disabled={busy} onClick={() => setCancelAll(true)}>
              <X size={15} /> Cancel all waiting <span className="ip-btn-count">{waiting.length}</span>
            </button>
          </div>
        ) : null}

        {tab === 'OPEN' ? (
          <OpenTable rows={open} filter={filter} busy={busy} onClose={(id) => void closeOne(id)} />
        ) : tab === 'CLOSED' ? (
          <ClosedHistory filter={filter} closedToday={data.summary.closed} />
        ) : (
          <WaitingTable rows={waiting} filter={filter} busy={busy} onCancel={(id) => void cancelOne(id)} />
        )}
      </section>

      <ConfirmActionDialog
        open={confirm !== null}
        busy={busy}
        title={confirm === 'PROFIT' ? 'Close all profitable positions?' : 'Close all losing positions?'}
        subtitle={`${pending.length} ${pending.length === 1 ? 'position' : 'positions'} ${confirm === 'PROFIT' ? 'in profit' : 'in loss'} right now will be sold at the next price.${
          pendingLive ? ` ${pendingLive} ${pendingLive === 1 ? 'is a LIVE trade' : 'are LIVE trades'}: real sell orders go to your broker.` : ''
        } The list is checked again on the server, so a position that crossed zero meanwhile is left alone.`}
        confirmLabel={confirm === 'PROFIT' ? 'Close profitable' : 'Close losing'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => { if (confirm) void closeAll(confirm); }}
      />
      <ConfirmActionDialog
        open={cancelAll}
        busy={busy}
        title="Cancel all waiting setups?"
        subtitle={`${waiting.length} ${waiting.length === 1 ? 'setup' : 'setups'} not bought yet${filter === 'ALL' ? '' : ` (${filter.toLowerCase()})`} will be cancelled. Your strategies keep running and look for the next setup. A live buy order already sent is sold as soon as it fills.`}
        confirmLabel="Cancel setups"
        onCancel={() => setCancelAll(false)}
        onConfirm={() => void cancelWaiting()}
      />
    </div>
  );
}

function Empty({ text, filter }: { text: string; filter: PositionFilter }) {
  return (
    <div className="ia-empty-box">
      <p className="ia-empty">{text}{filter === 'ALL' ? '' : ` on ${filter.toLowerCase()}`}.</p>
      <Link className="ia-btn ia-btn-primary" href="/indian/auto-trade">Open auto trade</Link>
    </div>
  );
}

function PnlCell({ pnl, charges, netPnl, live }: { pnl?: number; charges?: number; netPnl?: number; live?: boolean }) {
  return (
    <td>
      {live ? <LivePnl value={pnl} className="ip-pnl" /> : <strong className="ip-pnl" style={tone(pnl ?? 0)}>{pnl === undefined ? '—' : rupees(pnl)}</strong>}
      <small className="ip-sub">
        Chg −{charges === undefined ? '—' : rupees(charges)} · Net <b style={tone(netPnl ?? 0)}>{netPnl === undefined ? '—' : rupees(netPnl)}</b>
      </small>
    </td>
  );
}

/** Best option price since the entry, its points, and the rupees had the whole quantity been held to it. */
function HighCell({ row }: { row: HighFields & { entryPrice?: number } }) {
  if (row.premiumHigh === undefined) return <td className="ia-muted">—</td>;
  return (
    <td>
      <span className="ip-high">₹{num(row.premiumHigh)} <b>{signedPts(row.highPoints)}</b></span>
      <small className="ip-sub">{row.highPnl === undefined ? '' : <b style={tone(row.highPnl)}>{rupees(row.highPnl)}</b>}</small>
    </td>
  );
}

function OpenTable({ rows, filter, busy, onClose }: { rows: IndiaPosition[]; filter: PositionFilter; busy: boolean; onClose: (id: string) => void }) {
  if (!rows.length) return <Empty text="No open India position" filter={filter} />;
  return (
    <div className="ip-table-wrap">
      <table className="ip-table">
        <thead>
          <tr>
            <th>Position</th>
            <th>Qty</th>
            <th>Avg → LTP</th>
            <th>Capital</th>
            <th>Points</th>
            <th>P&amp;L</th>
            <th>High</th>
            <th>Index SL · TP</th>
            <th aria-label="Close" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const pnl = pnlOf(row);
            return (
              <tr key={row.id} className={pnl > 0 ? 'ip-row-up' : pnl < 0 ? 'ip-row-down' : ''}>
                <td>
                  <div className="ip-pos">
                    <strong>
                      <span className={`ia-opt ${row.contract.endsWith('PE') ? 'ia-opt-pe' : 'ia-opt-ce'}`}>{row.contract}</span>
                      <ModeTag mode={row.mode} />
                    </strong>
                    <span className="ia-muted">{row.strategyName} · {row.timeframe}m · {istTime(row.entryAt)}</span>
                    {row.orderText ? <span className="ia-muted">{row.orderText}</span> : null}
                    {row.liveError ? <span className="ia-error">{row.liveError}</span> : null}
                  </div>
                </td>
                <td>{row.lots} {row.lots === 1 ? 'lot' : 'lots'}<small className="ip-sub">{row.quantity ?? '—'} qty</small></td>
                <td>₹{num(row.entryPrice)} → <b>₹{num(row.lastPrice)}</b></td>
                <td><b>{money(row.capital)}</b>{row.target1Done ? <small className="ip-sub">{row.target1Quantity === 0 ? 'TP1 hit, lot held' : 'half sold at TP1'}</small> : row.partsSold ? <small className="ip-sub">{row.lotsSold} of {row.lots} lots sold at ₹{num(row.partsPrice)}</small> : null}</td>
                <td style={tone(row.points ?? 0)}>{signedPts(row.points)}</td>
                <PnlCell pnl={row.pnl} charges={row.charges} netPnl={row.netPnl} live />
                <HighCell row={row} />
                <td>
                  <span className="ip-levels">
                    SL {num(row.target1Done ? row.spotEntry : row.spotStop)}{row.target1Done ? ' (cost)' : ''}{aboutPremium(row.premiumStop)} · {row.spotTarget === undefined ? 'own exits' : `TP ${num(row.spotTarget)}${aboutPremium(row.premiumTarget)}`}
                  </span>
                  <small className="ip-sub">Index {num(row.lastSpot)}</small>
                </td>
                <td>
                  <button
                    type="button" className="ia-btn ia-btn-sm" disabled={busy || row.closing}
                    onClick={() => onClose(row.id)} aria-label={`Close ${row.contract}`}
                  >
                    {row.closing ? 'Closing…' : <><X size={12} /> Close</>}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

type Range = 'TODAY' | 'YESTERDAY' | 'D7' | 'D30' | 'MONTH' | 'CUSTOM';
const RANGES: Array<{ id: Range; label: string }> = [
  { id: 'TODAY', label: 'Today' },
  { id: 'YESTERDAY', label: 'Yesterday' },
  { id: 'D7', label: '7 days' },
  { id: 'D30', label: '30 days' },
  { id: 'MONTH', label: 'This month' },
  { id: 'CUSTOM', label: 'Custom' },
];
/** IST calendar day, YYYY-MM-DD. */
const istDay = (at: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(at);
const shiftDay = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
function rangeDays(range: Range, custom: { from: string; to: string }): { from: string; to: string } {
  const today = istDay(new Date());
  switch (range) {
    case 'YESTERDAY': return { from: shiftDay(today, -1), to: shiftDay(today, -1) };
    case 'D7': return { from: shiftDay(today, -6), to: today };
    case 'D30': return { from: shiftDay(today, -29), to: today };
    case 'MONTH': return { from: `${today.slice(0, 8)}01`, to: today };
    case 'CUSTOM': return custom;
    default: return { from: today, to: today };
  }
}
const dayTitle = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', {
  timeZone: 'UTC', weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
});

/** Closed positions: today by default, or any days of the last year, with filters, totals and days. */
function ClosedHistory({ filter, closedToday }: { filter: PositionFilter; closedToday: number }) {
  const today = istDay(new Date());
  const [range, setRange] = useState<Range>('TODAY');
  const [custom, setCustom] = useState({ from: shiftDay(today, -6), to: today });
  const [underlying, setUnderlying] = useState('');
  const [strategyId, setStrategyId] = useState('');
  const [result, setResult] = useState<HistoryResult>('ALL');
  const [page, setPage] = useState(1);
  const [history, setHistory] = useState<IndiaPositionHistory | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const days = rangeDays(range, custom);

  const filters = new URLSearchParams({ from: days.from, to: days.to, mode: filter, result });
  if (underlying) filters.set('underlying', underlying);
  if (strategyId) filters.set('strategyId', strategyId);
  const reportQuery = filters.toString();
  const key = `${reportQuery}&page=${page}`;

  // Again when a trade closes today (closedToday changes), so Today stays current.
  useEffect(() => {
    let active = true;
    setLoading(true);
    api<IndiaPositionHistory>(`positions/history?${key}`)
      .then((next) => { if (active) { setHistory(next); setError(''); } })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load the history.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [key, closedToday]);

  const change = <T,>(set: (value: T) => void) => (value: T) => { set(value); setPage(1); };
  const rows = history?.rows ?? [];
  const groups = rows.reduce<Array<{ day: string; rows: typeof rows }>>((list, row) => {
    const last = list[list.length - 1];
    if (last?.day === row.tradingDay) last.rows.push(row);
    else list.push({ day: row.tradingDay, rows: [row] });
    return list;
  }, []);
  const many = days.from !== days.to;

  return (
    <div className="ip-history">
      <div className="ip-ranges" role="tablist" aria-label="Days">
        {RANGES.map((item) => (
          <button
            key={item.id} type="button" role="tab" aria-selected={range === item.id}
            className={range === item.id ? 'ip-range-on' : ''} onClick={() => change(setRange)(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="ip-history-filters">
        {range === 'CUSTOM' ? (
          <label className="ip-dates">
            <CalendarDays size={14} />
            <input
              type="date" value={custom.from} min={history?.oldest} max={custom.to}
              onChange={(event) => change(setCustom)({ ...custom, from: event.target.value || custom.from })} aria-label="From"
            />
            <span>to</span>
            <input
              type="date" value={custom.to} min={custom.from} max={today}
              onChange={(event) => change(setCustom)({ ...custom, to: event.target.value || custom.to })} aria-label="To"
            />
          </label>
        ) : null}
        <select value={underlying} onChange={(event) => change(setUnderlying)(event.target.value)} aria-label="Index">
          <option value="">All indices</option>
          <option value="NIFTY">NIFTY</option>
          <option value="BANKNIFTY">BANKNIFTY</option>
          <option value="SENSEX">SENSEX</option>
        </select>
        <select value={strategyId} onChange={(event) => change(setStrategyId)(event.target.value)} aria-label="Strategy">
          <option value="">All strategies</option>
          {(history?.strategies ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select value={result} onChange={(event) => change(setResult)(event.target.value as HistoryResult)} aria-label="Result">
          <option value="ALL">Profit &amp; loss</option>
          <option value="PROFIT">Profit only</option>
          <option value="LOSS">Loss only</option>
        </select>
        {loading ? <LoaderCircle size={15} className="spin ip-history-spin" /> : null}
        <ReportActions query={reportQuery} disabled={!history || history.total === 0} />
      </div>

      {error ? <p className="form-error">{error}</p> : null}
      {history ? <ClosedInsights history={history} /> : null}

      {!history ? (
        error ? null : <p className="ia-muted"><LoaderCircle size={14} className="spin" /> Loading closed positions…</p>
      ) : rows.length === 0 ? (
        <Empty text={range === 'TODAY' ? 'No India position closed today' : 'No closed India position for these filters'} filter={filter} />
      ) : (
        <div className="ip-table-wrap">
          <table className="ip-table">
            <thead>
              <tr>
                <th>Position</th>
                <th>Qty</th>
                <th>Buy → Sell</th>
                <th>Capital</th>
                <th>Points</th>
                <th>P&amp;L</th>
                <th>High</th>
                <th>Exit</th>
              </tr>
            </thead>
            {groups.map((group) => {
              const total = history.days.find((item) => item.day === group.day);
              return (
                <tbody key={group.day}>
                  {many ? (
                    <tr className="ip-day-row">
                      <td colSpan={8}>
                        <span>{dayTitle(group.day)}</span>
                        {total ? (
                          <span className="ip-day-total">
                            {total.trades} {total.trades === 1 ? 'trade' : 'trades'}
                            {' '}· <span className="ip-up">{total.wins}W</span> <span className="ip-down">{total.trades - total.wins}L</span>
                            {' '}· Net <b className={`ip-day-net ${total.netPnl >= 0 ? 'ip-day-net-up' : 'ip-day-net-down'}`}>{rupees(total.netPnl)}</b>
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  ) : null}
                  {group.rows.map((row) => <ClosedRow key={row.id} row={row} />)}
                </tbody>
              );
            })}
          </table>
        </div>
      )}

      {history && history.pages > 1 ? (
        <div className="ip-pager">
          <button type="button" className="ia-btn ia-btn-sm" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>
            <ChevronLeft size={13} /> Newer
          </button>
          <span className="ia-muted">Page {history.page} of {history.pages} · {history.total} trades</span>
          <button type="button" className="ia-btn ia-btn-sm" disabled={page >= history.pages || loading} onClick={() => setPage(page + 1)}>
            Older <ChevronRight size={13} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Colour of the exit badge: target green, stop red, the rest neutral. */
function exitTone(reason?: string): 'win' | 'loss' | 'cost' | 'plain' {
  if (reason === 'TARGET' || reason === 'TRAILING_STOP') return 'win';
  if (reason === 'STOP_LOSS' || reason === 'BROKER_STOP' || reason === 'DAILY_LOSS_LIMIT') return 'loss';
  if (reason === 'BREAKEVEN') return 'cost';
  return 'plain';
}

function ClosedRow({ row }: { row: IndiaClosedPosition }) {
  const pnl = pnlOf(row);
  return (
    <tr className={pnl > 0 ? 'ip-row-up' : pnl < 0 ? 'ip-row-down' : ''}>
      <td>
        <div className="ip-pos">
          <strong>
            <span className={`ia-opt ${row.contract.endsWith('PE') ? 'ia-opt-pe' : 'ia-opt-ce'}`}>{row.contract}</span>
            <ModeTag mode={row.mode} />
          </strong>
          <span className="ia-muted">{row.strategyName} · {row.timeframe}m</span>
        </div>
      </td>
      <td>{row.lots} {row.lots === 1 ? 'lot' : 'lots'}<small className="ip-sub">{row.quantity ?? '—'} qty</small></td>
      <td>
        ₹{num(row.entryPrice)} → <b>₹{num(row.exitPrice)}</b>
        {row.target1Done ? <small className="ip-sub">TP1 ✓{row.target1Price === undefined ? '' : ` at ₹${num(row.target1Price)}`}</small>
          : row.partsSold ? <small className="ip-sub">{row.lotsSold} of {row.lots} lots at ₹{num(row.partsPrice)}</small> : null}
      </td>
      <td><b>{money(row.capital)}</b></td>
      <td style={tone(row.points ?? 0)}>{signedPts(row.points)}</td>
      <PnlCell pnl={row.pnl} charges={row.charges} netPnl={row.netPnl} />
      <HighCell row={row} />
      <td>
        <span className={`ip-exit ip-exit-${exitTone(row.exitReason)}`}><CheckCircle2 size={11} /> {EXIT_LABEL[row.exitReason ?? ''] ?? row.exitReason ?? '—'}</span>
        <small className="ip-sub">{istTime(row.entryAt)} → {istTime(row.exitAt)}</small>
      </td>
    </tr>
  );
}

function WaitingTable({ rows, filter, busy, onCancel }: {
  rows: IndiaPositions['waiting']; filter: PositionFilter; busy: boolean; onCancel: (id: string) => void;
}) {
  if (!rows.length) return <Empty text="No setup waiting for entry" filter={filter} />;
  return (
    <>
      <p className="ia-muted ip-note"><Clock size={12} /> Not bought yet. Cancel one, or all with the button above; the strategy keeps running and looks for the next setup.</p>
      <div className="ip-table-wrap">
        <table className="ip-table">
          <thead>
            <tr>
              <th>Setup</th>
              <th>Entry (index)</th>
              <th>SL · TP</th>
              <th>Qty</th>
              <th>Est. premium</th>
              <th>Capital</th>
              <th>Since</th>
              <th aria-label="Cancel" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <div className="ip-pos">
                    <strong>
                      <span className={`ia-ix ia-ix-${row.underlying}`}>{row.underlying}</span>
                      {row.side === 'BUY' ? 'CE' : 'PE'}
                      <ModeTag mode={row.mode} />
                    </strong>
                    <span className="ia-muted">{row.strategyName} · {row.timeframe}m</span>
                    {row.orderText ? <span className="ia-muted">{row.orderText}</span> : null}
                    {row.liveError ? <span className="ia-error">{row.liveError}</span> : null}
                  </div>
                </td>
                <td>{row.entryType === 'MARKET' ? 'Now, near' : row.entryType === 'LIMIT' ? 'Back to' : row.side === 'BUY' ? 'Above' : 'Below'} <b>{num(row.spotEntry)}</b></td>
                <td><span className="ip-levels">SL {num(row.spotStop)}{aboutPremium(row.premiumStop)} · {row.spotTarget === undefined ? 'own exits' : `TP ${num(row.spotTarget)}${aboutPremium(row.premiumTarget)}`}</span></td>
                <td>{row.lots} {row.lots === 1 ? 'lot' : 'lots'}</td>
                <td>{row.premium === undefined ? '—' : `~₹${num(row.premium)}`}</td>
                <td><b>{row.capital === undefined ? '—' : `~${money(row.capital)}`}</b></td>
                <td>{istTime(row.createdAt)}</td>
                <td>
                  <button type="button" className="ia-btn ia-btn-sm" disabled={busy} onClick={() => onCancel(row.id)} aria-label={`Cancel ${row.underlying} setup`}>
                    <X size={12} /> Cancel
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
