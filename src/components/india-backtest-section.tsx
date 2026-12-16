'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { LoaderCircle, Play, Trash2, X } from 'lucide-react';
import { exitText, indiaApi, istTime, rupees, tone, type Overview } from '@/lib/india-auto-trade';
import { IndiaStrategyFields } from './india-strategy-fields';

type Summary = {
  setups: number; trades: number; noData: number; wins: number; winRate: number;
  gross: number; charges: number; net: number; profitFactor: number | null; maxDrawdown: number;
  /** Missing in backtests from before these were counted. */
  target1Hits?: number; exits?: Record<string, number>;
  /** Only in POINTS: about what the chosen lots made in rupees. */
  estimate?: number; estimateDrawdown?: number;
};
/** POINTS: no option prices were available, so results are index points instead of rupees. */
type Unit = 'RUPEES' | 'POINTS';
type Trade = {
  spotStop: number; spotTarget: number; previousHigh?: number; previousLow?: number;
  /** About the option's price when the index is at that level. */
  stopPremium?: number; target1Premium?: number; targetPremium?: number;
  entryAt: number; exitAt: number; spotAtEntry: number; spotAtExit: number; exitReason: string; optionType: string;
  strike: number; points: number; quantity?: number; entryPrice?: number; exitPrice?: number; charges?: number; net?: number;
  spotTarget1?: number; target1At?: number; target1Price?: number; estimate?: number;
};
type Backtest = {
  _id: string; strategyId: string; underlying: string; timeframe: number; lots: number; slBufferPoints: number;
  from: string; to: string; status: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | 'CANCELLED'; active: boolean; progress: number;
  unit: Unit; error?: string; lotSize?: number; summary?: Summary;
};
type Detail = Backtest & { months?: { month: string; trades: number; net: number; estimate?: number }[]; trades?: Trade[] };

const REFRESH_MS = 3_000;
const PAGE = 100;
/** A date in India, `days` before today, as YYYY-MM-DD. */
const daysAgo = (days: number) => new Date(Date.now() + 19_800_000 - days * 86_400_000).toISOString().slice(0, 10);
const time = (seconds: number) => istTime(new Date(seconds * 1000).toISOString());
const monthName = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const amount = (value: number, unit: Unit) => (unit === 'POINTS'
  ? `${value < 0 ? '−' : ''}${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })} pts` : rupees(value));
const text = (error: unknown) => (error instanceof Error ? error.message : 'Request failed.');

export function IndiaBacktestSection({ data }: { data: Overview }) {
  const [rows, setRows] = useState<Backtest[]>([]);
  const [unit, setUnit] = useState<Unit | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const running = rows.find((row) => row.active);

  const load = useCallback(async () => {
    try {
      setRows(await indiaApi<Backtest[]>('backtests'));
    } catch (problem) {
      setError(text(problem));
    }
  }, []);
  const runningId = running?._id;

  useEffect(() => { void load(); }, [load]);
  const { tokenExpiresAt } = data.account ?? {};
  useEffect(() => {
    indiaApi<{ unit: Unit | null }>('backtests/unit').then((result) => setUnit(result.unit)).catch(() => undefined);
  }, [tokenExpiresAt]);
  useEffect(() => {
    if (!runningId) return undefined;
    const timer = setInterval(() => { if (!document.hidden) void load(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [runningId, load]);

  async function act(work: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await work();
      await load();
    } catch (problem) {
      setError(text(problem));
    } finally {
      setBusy(false);
    }
  }

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void act(() => indiaApi('backtests', 'POST', {
      strategyId: form.get('strategyId'),
      underlying: form.get('underlying'),
      timeframe: Number(form.get('timeframe')),
      lots: Number(form.get('lots')),
      slBufferPoints: Number(form.get('slBufferPoints')),
      from: form.get('from'),
      to: form.get('to'),
    }));
  }

  const name = (row: Backtest) =>
    `${data.options.strategies.find((s) => s.id === row.strategyId)?.name ?? row.strategyId} · ${row.underlying} ${row.timeframe}m`;

  return (
    <section className="section-panel strategy-config-panel">
      <div className="panel-heading"><h2>Backtest</h2></div>
      <p className="cs-config-hint" style={{ maxWidth: 'none' }}>
        Runs a strategy on past prices with the same rules as live paper trading. A long period can take several minutes; you
        can leave this page. Past results do not promise future profit.
      </p>
      <form className="cs-config-grid" style={{ margin: '12px 0' }} onSubmit={start}>
        <IndiaStrategyFields options={data.options} />
        <label>
          From
          <input name="from" type="date" min={daysAgo(1824)} max={daysAgo(1)} defaultValue={daysAgo(90)} required />
        </label>
        <label>
          To (at most 1 year)
          <input name="to" type="date" min={daysAgo(1824)} max={daysAgo(1)} defaultValue={daysAgo(1)} required />
        </label>
        <button
          type="submit" className="submit-button compact-submit"
          disabled={busy || Boolean(running) || !unit || !data.planAllowed}
          title={!unit ? 'Connect a broker first' : !data.planAllowed ? 'Not in your plan' : running ? 'A backtest is running' : undefined}
        >
          {busy ? <LoaderCircle size={14} className="spin" /> : <Play size={14} />} Run backtest
        </button>
      </form>
      {unit === 'POINTS' ? (
        <p className="cs-config-hint" style={{ maxWidth: 'none' }}>
          Without a connected broker the result is in index points with an estimated P&amp;L for your lots: old option prices come from your broker login.
        </p>
      ) : null}
      {unit === null ? <p className="cs-config-hint">Connect a broker above to run a backtest.</p> : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}

      {rows.length > 0 ? (
        <div className="open-positions-table-wrap">
          <table className="open-positions-table">
            <thead><tr><th>Strategy</th><th>Period</th><th>Lots</th><th>SL buffer</th><th>Trades</th><th>Win rate</th><th>Result</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row._id}>
                  <td>{name(row)}</td>
                  <td>{row.from} to {row.to}</td>
                  <td>{row.lots}</td>
                  <td>{row.slBufferPoints} pts</td>
                  <td>{row.summary?.trades ?? '—'}</td>
                  <td>{row.summary ? `${row.summary.winRate}%` : '—'}</td>
                  <td style={tone(row.summary?.net ?? 0)}>
                    {row.summary ? amount(row.summary.net, row.unit) : '—'}
                    {row.summary?.estimate === undefined ? null : (
                      <div style={tone(row.summary.estimate)}>≈ {rupees(row.summary.estimate)}</div>
                    )}
                  </td>
                  <td>
                    {row.status === 'RUNNING' ? `Running ${row.progress}%`
                      : { QUEUED: 'Waiting to start', DONE: 'Done', FAILED: 'Failed', CANCELLED: 'Cancelled' }[row.status]}
                    {row.status === 'FAILED' && row.error ? <div style={{ color: 'var(--red)' }}>{row.error}</div> : null}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {row.status === 'DONE' ? (
                        <button
                          type="button" className="connect-button" disabled={busy}
                          onClick={() => (detail?._id === row._id
                            ? setDetail(null)
                            : void act(async () => setDetail(await indiaApi<Detail>(`backtests/${row._id}`))))}
                        >
                          {detail?._id === row._id ? 'Hide' : 'View'}
                        </button>
                      ) : null}
                      <button
                        type="button" className="connect-button" disabled={busy}
                        aria-label={row.active ? `Cancel backtest ${name(row)}` : `Delete backtest ${name(row)}`}
                        onClick={() => void act(async () => {
                          await indiaApi(`backtests/${row._id}`, 'DELETE');
                          if (detail?._id === row._id) setDetail(null);
                        })}
                      >
                        {row.active ? <><X size={12} /> Cancel</> : <Trash2 size={12} />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="cs-config-hint">No backtest yet.</p>}

      {detail?.summary ? <Report key={detail._id} title={name(detail)} detail={detail} summary={detail.summary} /> : null}
    </section>
  );
}

/** An index level with about what the option costs there. */
function Level({ label = '', index, premium }: { label?: string; index: number; premium?: number }) {
  return <div>{label}{premium === undefined ? '' : `≈ ₹${premium} `}<small>(index {index})</small></div>;
}

function Report({ title, detail, summary }: { title: string; detail: Detail; summary: Summary }) {
  const [shown, setShown] = useState(PAGE);
  const trades = detail.trades ?? [];
  const points = detail.unit === 'POINTS';
  const money = (value: number) => amount(value, detail.unit);
  const twoTargets = trades.some((t) => t.spotTarget1 !== undefined);
  const { exits } = summary;
  const estimated = summary.estimate !== undefined;
  const chips: [string, string, number?][] = [
    [points ? 'Index points' : 'Net P&L', money(summary.net), summary.net],
    ...(points ? [] : [
      ['Before charges', money(summary.gross), summary.gross],
      ['Charges', money(summary.charges)],
    ] as [string, string, number?][]),
    ...(summary.estimate === undefined ? [] : [['Estimated P&L', rupees(summary.estimate), summary.estimate]] as [string, string, number][]),
    ...(detail.lotSize ? [['Quantity', `${detail.lots} × ${detail.lotSize} = ${detail.lots * detail.lotSize}`]] as [string, string][] : []),
    ['Trades', String(summary.trades)],
    ['Winning', String(summary.wins)],
    ['Losing', String(summary.trades - summary.wins)],
    ['Win rate', `${summary.winRate}%`],
    ['Profit factor', summary.profitFactor === null ? '—' : String(summary.profitFactor)],
    ['Max drawdown', money(summary.maxDrawdown)],
    ...(estimated ? [['Max drawdown (estimated)', rupees(summary.estimateDrawdown ?? 0)]] as [string, string][] : []),
    ...(exits ? [
      ...(twoTargets ? [['TP1 hit', String(summary.target1Hits ?? 0)]] : []),
      [twoTargets ? 'TP2 hit' : 'Target hit', String(exits.TARGET ?? 0)],
      ['Stop loss hit', String(exits.STOP_LOSS ?? 0)],
      ...(twoTargets ? [['Breakeven hit', String(exits.BREAKEVEN ?? 0)]] : []),
      ['Closed at 3:15', String(exits.SQUARE_OFF ?? 0)],
    ] as [string, string][] : []),
  ];
  return (
    <div style={{ marginTop: 20 }}>
      <h3>{title} · {detail.from} to {detail.to}</h3>
      <div className="fusion-stat-row">
        {chips.map(([label, value, signed]) => (
          <div key={label} className="suite-stat-chip"><div><span>{label}</span><strong style={tone(signed ?? 0)}>{value}</strong></div></div>
        ))}
      </div>
      {summary.noData > 0 ? (
        <p className="form-error">
          {summary.noData} {summary.noData === 1 ? 'trade has' : 'trades have'} no price data and {summary.noData === 1 ? 'is' : 'are'} not
          in these totals.
        </p>
      ) : null}
      <p className="cs-config-hint" style={{ maxWidth: 'none', marginTop: 10 }}>
        {summary.setups} setups were found; the others never reached the entry.{' '}
        {points
          ? 'Points show how far the index moved for or against each trade. Option prices marked with ≈ are calculated from the index, India VIX and the days left to expiry; they are usually within 10 to 15 percent of the real ones. The estimated P&L uses them, after charges. Expect the real result to be lower: in a check against real prices the calculated one was too good, and it is least certain on expiry days. Connect a broker for real option prices.'
          : `Every trade uses today's lot size (${detail.lotSize}) and charges (brokerage ₹20 per order, STT, exchange fees, GST, stamp duty).`}{' '}
        Prices are checked per minute: if stop loss and
        target fall in the same minute, the stop loss counts. Slippage is not included.
        {twoTargets ? ' Half is sold at TP1 and the stop loss then moves to the entry; points are the average of both halves.' : ''}
      </p>
      {detail.months?.length ? (
        <div className="open-positions-table-wrap" style={{ marginTop: 12 }}>
          <table className="open-positions-table">
            <thead><tr><th>Month</th><th>Trades</th><th>{points ? 'Points' : 'Net P&L'}</th>{estimated ? <th>Estimated P&amp;L</th> : null}</tr></thead>
            <tbody>
              {detail.months.map((row) => (
                <tr key={row.month}><td>{monthName(row.month)}</td><td>{row.trades}</td><td style={tone(row.net)}>{money(row.net)}</td>{estimated ? <td style={tone(row.estimate ?? 0)}>{rupees(row.estimate ?? 0)}</td> : null}</tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {trades.length > 0 ? (
        <div className="open-positions-table-wrap" style={{ marginTop: 12 }}>
          <table className="open-positions-table">
            <thead><tr><th>Entry time</th><th>Exit time</th><th>ATM option</th><th>Premium in → out</th><th>SL</th><th>TP</th><th>Reason</th><th>Index in → out</th><th>Previous day high / low</th><th>Points</th><th>Qty</th><th>Charges</th><th>{points ? 'Estimated P&L' : 'Net P&L'}</th></tr></thead>
            <tbody>
              {trades.slice(0, shown).map((t, i) => (
                <tr key={i}>
                  <td>{time(t.entryAt)}</td>
                  <td>{time(t.exitAt)}</td>
                  <td>{t.strike} {t.optionType}</td>
                  <td>
                    {t.entryPrice === undefined ? '—' : (
                      <>
                        {points ? '≈ ' : ''}₹{t.entryPrice} → {t.target1Price === undefined ? '' : `₹${t.target1Price} / `}₹{t.exitPrice}
                      </>
                    )}
                  </td>
                  <td><Level index={t.spotStop} premium={t.stopPremium} /></td>
                  <td>
                    {t.spotTarget1 === undefined ? null : <Level label="TP1 " index={t.spotTarget1} premium={t.target1Premium} />}
                    <Level label={t.spotTarget1 === undefined ? '' : 'TP2 '} index={t.spotTarget} premium={t.targetPremium} />
                  </td>
                  <td>{exitText(t.exitReason, t.target1At !== undefined)}</td>
                  <td>{t.spotAtEntry} → {t.spotAtExit}</td>
                  <td>{t.previousHigh === undefined ? '—' : `${t.previousHigh} / ${t.previousLow}`}</td>
                  <td style={tone(t.points)}>{t.points}</td>
                  <td>{t.quantity ?? '—'}</td>
                  <td>{t.charges === undefined ? '—' : rupees(t.charges)}</td>
                  {points
                    ? <td style={tone(t.estimate ?? 0)}>{t.estimate === undefined ? '—' : rupees(t.estimate)}</td>
                    : <td style={tone(t.net ?? 0)}>{t.net === undefined ? 'No data' : rupees(t.net)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {trades.length > shown ? (
        <button type="button" className="connect-button" style={{ marginTop: 10 }} onClick={() => setShown(shown + PAGE)}>
          Show more ({trades.length - shown} left)
        </button>
      ) : null}
    </div>
  );
}
