'use client';

import { useCallback, useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { exitText, indiaApi, istTime, rupees, tone, trailText, type Overview, type ReportFile, type TrailSettings } from '@/lib/india-auto-trade';
import { changedOptions, type StrategyOptions } from '@/lib/ichimoku-options';
import { IndiaBacktestForm } from './india-backtest-form';
import { ReportDownloads } from './report-downloads';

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
  spotStop: number; spotTarget?: number; previousHigh?: number; previousLow?: number;
  /** About the option's price when the index is at that level. */
  stopPremium?: number; target1Premium?: number; targetPremium?: number;
  entryAt: number; exitAt: number; spotAtEntry: number; spotAtExit: number; exitReason: string; optionType: string;
  strike: number; points: number; quantity?: number; entryPrice?: number; exitPrice?: number; charges?: number; net?: number;
  spotTarget1?: number; target1At?: number; target1Price?: number; estimate?: number;
  /** Sold in parts, in order. Older backtests have no lots: one third each. */
  parts?: Array<{ at: number; spot: number; reason: string; lots?: number; price?: number }>;
};
type Month = { month: string; trades: number; net: number; estimate?: number };
/** One strategy on one index. */
type Item = TrailSettings & StrategyOptions & {
  strategyId: string; underlying: string; timeframe: number; slBufferPoints: number;
  lotSize?: number; summary?: Summary; months?: Month[];
};
type Backtest = {
  _id: string; items: Item[]; lots: number;
  from: string; to: string; status: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | 'CANCELLED'; active: boolean; progress: number;
  unit: Unit; error?: string;
  /** All items together. */
  summary?: Summary; months?: Month[];
};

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
  const [detail, setDetail] = useState<Backtest | null>(null);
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

  const itemName = (item: Item) =>
    `${data.options.strategies.find((s) => s.id === item.strategyId)?.name ?? item.strategyId} · ${item.underlying} ${item.timeframe}m${item.trailDistanceR === undefined ? '' : ' · trail'}${changedOptions(item) ? ` · ${changedOptions(item)}` : ''}`;
  const name = (row: Backtest) => {
    if (row.items.length === 1) return itemName(row.items[0]);
    const count = new Set(row.items.map((item) => item.strategyId)).size;
    return `${count} ${count === 1 ? 'strategy' : 'strategies'} · ${[...new Set(row.items.map((item) => item.underlying))].join(', ')}`;
  };

  return (
    <section className="section-panel strategy-config-panel ia-card" id="india-backtest">
      <div className="panel-heading">
        <div className="ia-card-title"><h2>Backtest</h2>{!data.planAllowed ? <span className="ia-badge ia-badge-mint">Free</span> : null}</div>
      </div>
      <p className="ia-bt-intro">
        Test strategies on past prices with the same rules as live paper trading. You can leave this page while it runs. Past results do not promise future profit.
      </p>
      <IndiaBacktestForm
        // India Fusion AI (tradeOnly) is not tested here: it has its own backtest on its page.
        options={{ ...data.options, strategies: data.options.strategies.filter((s) => !s.tradeOnly) }} firstDay={daysAgo(1824)} lastDay={daysAgo(1)} startDay={daysAgo(90)} busy={busy}
        blocked={!unit ? 'Connect a broker first' : running ? 'A backtest is running' : undefined}
        onRun={(request) => void act(() => indiaApi('backtests', 'POST', request))}
      />
      {unit === 'POINTS' ? (
        <p className="ia-bt-intro">
          ≈ amounts are estimated from calculated option prices. Real old option prices need a broker data plan (optional).
        </p>
      ) : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}

      <div className="ia-bt-list">
        <span className="ia-bt-label">Your backtests{rows.length ? ` · ${rows.length}` : ''}</span>
        {rows.length === 0 ? <p className="ia-empty">No backtest yet. Choose strategies above and press Run backtest.</p> : null}
        {rows.map((row) => {
          const open = detail?._id === row._id;
          const status = row.status === 'RUNNING' ? `Running ${row.progress}%`
            : { QUEUED: 'Waiting', DONE: 'Done', FAILED: 'Failed', CANCELLED: 'Cancelled' }[row.status];
          return (
            <article key={row._id} className={`ia-btrow ${open ? 'ia-btrow-open' : ''}`}>
              <div className="ia-btrow-name">
                <strong>{name(row)}</strong>
                <span>{row.from} → {row.to} · {row.lots} {row.lots === 1 ? 'lot' : 'lots'}</span>
              </div>
              <div className="ia-btrow-num"><span>Trades</span><strong>{row.summary?.trades ?? '—'}</strong></div>
              <div className="ia-btrow-num"><span>Win rate</span><strong>{row.summary ? `${row.summary.winRate}%` : '—'}</strong></div>
              <div className="ia-btrow-result">{row.summary ? <Result summary={row.summary} unit={row.unit} items={row.items} /> : <span className="ia-muted">—</span>}</div>
              <span className={`ia-reason ia-reason-${row.status === 'DONE' ? 'good' : row.status === 'FAILED' ? 'bad' : 'neutral'}`}>{status}</span>
              <div className="ia-btrow-actions">
                {row.status === 'DONE' ? (
                  <button
                    type="button" className="ia-btn ia-btn-sm" disabled={busy} aria-expanded={open}
                    onClick={() => (open ? setDetail(null) : void act(async () => setDetail(await indiaApi<Backtest>(`backtests/${row._id}`))))}
                  >
                    {open ? 'Hide' : 'View'}
                  </button>
                ) : null}
                <button
                  type="button" className="ia-icon-btn" disabled={busy} title={row.active ? 'Cancel' : 'Delete'}
                  aria-label={row.active ? `Cancel backtest ${name(row)}` : `Delete backtest ${name(row)}`}
                  onClick={() => void act(async () => {
                    await indiaApi(`backtests/${row._id}`, 'DELETE');
                    if (open) setDetail(null);
                  })}
                >
                  {row.active ? <X size={13} /> : <Trash2 size={13} />}
                </button>
              </div>
              {row.status === 'RUNNING' ? <span className="ia-btrow-progress"><span style={{ width: `${row.progress}%` }} /></span> : null}
              {row.status === 'FAILED' && row.error ? <p className="ia-error ia-btrow-full">{row.error}</p> : null}
            </article>
          );
        })}
      </div>

      {detail?.summary ? (
        <>
          <ReportDownloads key={`dl-${detail._id}`} load={(format) => indiaApi<ReportFile>(`backtests/${detail._id}/export?format=${format}`)} />
          <RunReport key={detail._id} run={detail} title={name(detail)} itemName={itemName} />
        </>
      ) : null}
    </section>
  );
}

/** Points of different indices cannot be added: one NIFTY point is not one SENSEX point. */
const oneIndex = (items: Item[]) => new Set(items.map((item) => item.underlying)).size === 1;

function Result({ summary, unit, items }: { summary: Summary; unit: Unit; items: Item[] }) {
  const showNet = unit === 'RUPEES' || oneIndex(items);
  return (
    <>
      {showNet ? <div style={tone(summary.net)}>{amount(summary.net, unit)}</div> : null}
      {summary.estimate === undefined ? (showNet ? null : '—') : <div style={tone(summary.estimate)}>≈ {rupees(summary.estimate)}</div>}
    </>
  );
}

/** The opened trades are below two tables, so bring them into view. */
const scrollTo = (element: HTMLElement | null) => element?.scrollIntoView({ behavior: 'smooth', block: 'start' });

/** One run: every strategy and index side by side, best first, by month, and the trades of the one that is opened. */
function RunReport({ run, title, itemName }: { run: Backtest; title: string; itemName: (item: Item) => string }) {
  const [open, setOpen] = useState(run.items.length === 1 ? 0 : -1);
  const [trades, setTrades] = useState<Record<number, Trade[]>>({});
  const [error, setError] = useState('');
  useEffect(() => {
    if (open < 0 || trades[open]) return;
    setError('');
    indiaApi<{ trades: Trade[] }>(`backtests/${run._id}/trades/${open}`)
      .then((result) => setTrades((current) => ({ ...current, [open]: result.trades })))
      .catch((problem: unknown) => setError(text(problem)));
  }, [open, run._id, trades]);

  const report = (index: number) => {
    const item = run.items[index];
    if (error) return <p className="form-error" role="alert">{error}</p>;
    if (!trades[index]) return <p className="cs-config-hint">Loading trades…</p>;
    return <Report key={index} title={itemName(item)} run={run} item={item} summary={item.summary!} trades={trades[index]} />;
  };
  if (run.items.length === 1) return report(0);

  const { summary: total } = run;
  const rupeeTotals = run.unit === 'RUPEES' || run.items.every((item) => item.summary?.estimate !== undefined || !item.summary?.trades);
  const money = (value: number) => (rupeeTotals ? rupees(value) : amount(value, run.unit));
  const drawdown = (summary: Summary) => (run.unit === 'POINTS' && rupeeTotals ? summary.estimateDrawdown ?? 0 : summary.maxDrawdown);
  const value = (row: { net: number; estimate?: number }) => (run.unit === 'POINTS' && rupeeTotals ? row.estimate ?? 0 : row.net);
  const canAdd = rupeeTotals || oneIndex(run.items);
  const rows = run.items.map((item, index) => ({ item, index, summary: item.summary! })).sort((a, b) => value(b.summary) - value(a.summary));
  const months = run.months ?? [];
  const approx = run.unit === 'POINTS' && rupeeTotals ? '≈ ' : '';

  return (
    <div style={{ marginTop: 20 }}>
      <h3>{title} · {run.from} to {run.to} · {run.lots} {run.lots === 1 ? 'lot' : 'lots'}</h3>
      <p className="cs-config-hint" style={{ maxWidth: 'none' }}>
        Best result first. The total is the result if all of these had traded at the same time.
        {approx ? ' Amounts marked with ≈ are estimated from calculated option prices, after charges; the real result is probably lower.' : ''}
      </p>
      <div className="open-positions-table-wrap">
        <table className="open-positions-table">
          <thead>
            <tr><th>Strategy</th><th>SL buffer</th><th>Trades</th><th>Win rate</th><th>Profit factor</th><th>Index points</th><th>{approx ? 'Estimated P&L' : 'P&L'}</th><th>Max drawdown</th><th /></tr>
          </thead>
          <tbody>
            {rows.map(({ item, index, summary }) => (
                <tr key={index}>
                  <td>{itemName(item)}</td>
                  <td>{item.slBufferPoints} pts</td>
                  <td>{summary.trades}{summary.noData ? ` (+${summary.noData} no data)` : ''}</td>
                  <td>{summary.winRate}%</td>
                  <td>{summary.profitFactor ?? '—'}</td>
                  <td>{run.unit === 'POINTS' ? <span style={tone(summary.net)}>{amount(summary.net, 'POINTS')}</span> : '—'}</td>
                  <td style={tone(value(summary))}>{approx}{money(value(summary))}</td>
                  <td>{money(drawdown(summary))}</td>
                  <td>
                    <button type="button" className="connect-button" aria-expanded={open === index} onClick={() => setOpen(open === index ? -1 : index)}>
                      {open === index ? 'Hide' : 'View'}
                    </button>
                  </td>
                </tr>
            ))}
            {total ? (
              <tr>
                <td><strong>Total</strong></td>
                <td>—</td>
                <td><strong>{total.trades}</strong></td>
                <td><strong>{total.winRate}%</strong></td>
                <td>{canAdd && oneIndex(run.items) ? total.profitFactor ?? '—' : '—'}</td>
                <td>{run.unit === 'POINTS' && oneIndex(run.items) ? amount(total.net, 'POINTS') : '—'}</td>
                <td style={tone(canAdd ? value(total) : 0)}><strong>{canAdd ? `${approx}${money(value(total))}` : '—'}</strong></td>
                <td>{canAdd ? money(drawdown(total)) : '—'}</td>
                <td />
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {months.length ? (
        <>
          <h3 style={{ marginTop: 16 }}>{approx ? 'Estimated P&L by month' : 'By month'}</h3>
          <div className="open-positions-table-wrap">
            <table className="open-positions-table">
              <thead><tr><th>Strategy</th>{months.map(({ month }) => <th key={month}>{monthName(month)}</th>)}</tr></thead>
              <tbody>
                {rows.map(({ item, index }) => (
                  <tr key={index}>
                    <td>{itemName(item)}</td>
                    {months.map(({ month }) => {
                      const row = item.months?.find((one) => one.month === month);
                      return <td key={month} style={tone(row ? value(row) : 0)}>{row ? money(value(row)) : '—'}</td>;
                    })}
                  </tr>
                ))}
                {canAdd ? (
                  <tr>
                    <td><strong>Total</strong></td>
                    {months.map((row) => <td key={row.month} style={tone(value(row))}><strong>{money(value(row))}</strong></td>)}
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
      {open >= 0 ? <div key={open} ref={scrollTo}>{report(open)}</div> : null}
    </div>
  );
}

/** An index level with about what the option costs there. */
function Level({ label = '', index, premium }: { label?: string; index: number; premium?: number }) {
  return <div>{label}{premium === undefined ? '' : `≈ ₹${premium} `}<small>(index {index})</small></div>;
}

function Report({ title, run, item, summary, trades }: {
  title: string; run: Backtest; item: Item; summary: Summary; trades: Trade[];
}) {
  const [shown, setShown] = useState(PAGE);
  const points = run.unit === 'POINTS';
  const money = (value: number) => amount(value, run.unit);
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
    ...(item.lotSize ? [['Quantity', `${run.lots} × ${item.lotSize} = ${run.lots * item.lotSize}`]] as [string, string][] : []),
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
      ...(item.trailDistanceR !== undefined || exits.TRAILING_STOP ? [['Trailing SL hit', String(exits.TRAILING_STOP ?? 0)]] : []),
      ['Closed at 3:15', String(exits.SQUARE_OFF ?? 0)],
    ] as [string, string][] : []),
  ];
  return (
    <div style={{ marginTop: 20 }}>
      <h3>{title} · {run.from} to {run.to} · SL buffer {item.slBufferPoints} pts{item.trailDistanceR === undefined ? '' : ` · trailing SL ${trailText(item)}`}</h3>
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
          ? 'Points show how far the index moved for or against each trade. Option prices marked with ≈ are calculated from the index, India VIX and the days left to expiry; they are usually within 10 to 15 percent of the real ones. The estimated P&L uses them, after charges. Expect the real result to be lower: in a check against real prices the calculated one was too good, and it is least certain on expiry days. A broker login with a data plan gives real option prices.'
          : `Every trade uses today's lot size (${item.lotSize}) and charges (brokerage ₹20 per order, STT, exchange fees, GST, stamp duty).`}{' '}
        Prices are checked per minute: if stop loss and
        target fall in the same minute, the stop loss counts. Slippage is not included.
        {twoTargets ? ' Half is sold at TP1 and the stop loss then moves to the entry; points are the average of both parts. Only whole lots are sold: 1 lot is held and only its stop loss moves.' : ''}
      </p>
      {item.months?.length ? (
        <div className="open-positions-table-wrap" style={{ marginTop: 12 }}>
          <table className="open-positions-table">
            <thead><tr><th>Month</th><th>Trades</th><th>{points ? 'Points' : 'Net P&L'}</th>{estimated ? <th>Estimated P&amp;L</th> : null}</tr></thead>
            <tbody>
              {item.months.map((row) => (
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
                    {t.spotTarget === undefined
                      ? t.parts?.map((part, i) => <div key={i} className="ia-muted">{part.lots === undefined ? `${i + 1}/3` : `${part.lots} lot${part.lots === 1 ? '' : 's'}`} {exitText(part.reason)} {part.price === undefined ? part.spot : `₹${part.price}`}</div>)
                      : <Level label={t.spotTarget1 === undefined ? '' : 'TP2 '} index={t.spotTarget} premium={t.targetPremium} />}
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
