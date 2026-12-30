'use client';

import { useCallback, useEffect, useState } from 'react';
import { FlaskConical, Play, Trash2, X } from 'lucide-react';
import type { ReportFile } from '@/lib/india-auto-trade';
import {
  ALERT_UNTIL_CHOICES, fusionApi, fusionDayTime, fusionTime, FUSION_INDICES, type AlertUntil, type FusionBacktest, type FusionBacktestGroup,
  type FusionBacktestStats,
} from '@/lib/india-fusion';
import { ReportDownloads } from './report-downloads';

const REFRESH_MS = 3_000;
const PAGE = 100;
/** A date in India, `days` before today, as YYYY-MM-DD. */
const daysAgo = (days: number) => new Date(Date.now() + 19_800_000 - days * 86_400_000).toISOString().slice(0, 10);
const money = (value?: number) => (value === undefined ? '—' : `${value < 0 ? '−' : value > 0 ? '+' : ''}₹${Math.abs(Math.round(value)).toLocaleString('en-IN')}`);
const rs = (value: number) => `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 1 })}`;
const signedR = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value)}R`;
const tone = (value?: number) => ((value ?? 0) > 0 ? 'ifz-up' : (value ?? 0) < 0 ? 'ifz-down' : '');
const monthName = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const EXIT: Record<string, string> = { TARGET: 'TP2', STOP_LOSS: 'Stop loss', BREAKEVEN: 'SL at entry', SQUARE_OFF: '3:15 close', REVERSED: 'Reversed' };
const PRESETS = [{ label: '1 month', days: 30 }, { label: '3 months', days: 91 }, { label: '6 months', days: 183 }, { label: '1 year', days: 365 }];
const text = (error: unknown) => (error instanceof Error ? error.message : 'Request failed.');

/** India Fusion AI backtest: the live alert and paper-trade rules on past candles, with PDF, image and CSV reports. */
export function IndiaFusionBacktest({ alertUntil }: { alertUntil: AlertUntil }) {
  const [rows, setRows] = useState<FusionBacktest[]>([]);
  const [detail, setDetail] = useState<FusionBacktest | null>(null);
  const [from, setFrom] = useState(daysAgo(183));
  const [to, setTo] = useState(daysAgo(1));
  const [indices, setIndices] = useState<string[]>(['NIFTY', 'SENSEX']);
  const [until, setUntil] = useState<AlertUntil>(alertUntil);
  const [slTrail, setSlTrail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = rows.find((row) => row.active);

  const load = useCallback(async () => {
    try {
      setRows(await fusionApi<FusionBacktest[]>('backtests'));
    } catch (problem) {
      setError(text(problem));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const runningId = running?._id;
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

  const name = (row: FusionBacktest) => `${row.underlyings.join(' + ')} · alerts to ${row.alertUntil}${row.slTrail ? ' · SL trail' : ''}`;

  return (
    <section className="ifz-panel" id="india-fusion-backtest">
      <header className="ifz-panel-head">
        <h2><FlaskConical size={16} /> Backtest</h2>
        <span className="ifz-panel-note">The live rules on past candles · technical part only · calculated option prices</span>
      </header>

      <form className="ifz-bt-form" onSubmit={(event) => { event.preventDefault(); void act(() => fusionApi('backtests', 'POST', { from, to, underlyings: indices, alertUntil: until, ...(slTrail ? { slTrail: true } : {}) })); }}>
        <div className="ifz-bt-field">
          <b>Dates</b>
          <div className="ifz-bt-dates">
            <input type="date" value={from} min="2022-01-01" max={to} onChange={(event) => setFrom(event.target.value)} aria-label="From" />
            <span>→</span>
            <input type="date" value={to} min={from} max={daysAgo(1)} onChange={(event) => setTo(event.target.value)} aria-label="To" />
          </div>
          <div className="ifz-bt-presets">
            {PRESETS.map((preset) => (
              <button key={preset.label} type="button" className={from === daysAgo(preset.days) && to === daysAgo(1) ? 'on' : ''}
                onClick={() => { setFrom(daysAgo(preset.days)); setTo(daysAgo(1)); }}>{preset.label}</button>
            ))}
          </div>
        </div>
        <div className="ifz-bt-field">
          <b>Indices</b>
          <div className="ifz-seg">
            {FUSION_INDICES.map((index) => {
              const on = indices.includes(index);
              return (
                <button key={index} type="button" aria-pressed={on} className={on ? 'on' : ''}
                  onClick={() => setIndices(on ? indices.filter((row) => row !== index) : [...indices, index])}>{index}</button>
              );
            })}
          </div>
        </div>
        <div className="ifz-bt-field">
          <b>Alerts until</b>
          <div className="ifz-seg" role="radiogroup" aria-label="Alerts until">
            {ALERT_UNTIL_CHOICES.map((choice) => (
              <button key={choice.value} type="button" role="radio" aria-checked={until === choice.value} className={until === choice.value ? 'on' : ''}
                onClick={() => setUntil(choice.value)}>{choice.label}</button>
            ))}
          </div>
        </div>
        <div className="ifz-bt-field">
          <b>SL trail at TP1</b>
          <div className="ifz-seg" role="radiogroup" aria-label="SL trail at TP1" title="At TP1 the SL moves to the entry. The backtest trades 1 lot, which cannot be halved, so nothing is sold at TP1.">
            {[false, true].map((on) => (
              <button key={String(on)} type="button" role="radio" aria-checked={slTrail === on} className={slTrail === on ? 'on' : ''}
                onClick={() => setSlTrail(on)}>{on ? 'On' : 'Off'}</button>
            ))}
          </div>
        </div>
        <button type="submit" className="ifz-btn-primary ifz-bt-run" disabled={busy || Boolean(running) || indices.length === 0}>
          <Play size={15} /> {running ? 'A backtest is running' : 'Run backtest'}
        </button>
      </form>
      {error ? <p className="form-error" role="alert">{error}</p> : null}

      {rows.length === 0 ? <p className="ia-empty">No backtest yet. Pick dates and indices and press Run backtest; you can leave the page while it runs.</p> : (
        <div className="ifz-bt-list">
          {rows.map((row) => {
            const open = detail?._id === row._id;
            const status = row.status === 'RUNNING' ? `Running ${row.progress}%` : { QUEUED: 'Waiting', DONE: 'Done', FAILED: 'Failed', CANCELLED: 'Cancelled' }[row.status];
            const s = row.summary;
            return (
              <article key={row._id} className={`ifz-bt-row${open ? ' open' : ''}`}>
                <div className="ifz-bt-name"><strong>{name(row)}</strong><span>{row.from} → {row.to}</span></div>
                <div className="ifz-bt-num"><span>Trades</span><b>{s?.trades ?? '—'}</b></div>
                <div className="ifz-bt-num"><span>Win rate</span><b>{s ? `${s.winRate}%` : '—'}</b></div>
                <div className="ifz-bt-num"><span>Avg</span><b className={tone(s?.avgR)}>{s ? signedR(s.avgR) : '—'}</b></div>
                <div className="ifz-bt-num"><span>≈ Net</span><b className={tone(s?.netPnl)}>{s ? money(s.netPnl) : '—'}</b></div>
                <span className={`ia-reason ia-reason-${row.status === 'DONE' ? 'good' : row.status === 'FAILED' ? 'bad' : 'neutral'}`}>{status}</span>
                <div className="ifz-bt-actions">
                  {row.status === 'DONE' ? (
                    <button type="button" className="ia-btn ia-btn-sm" disabled={busy} aria-expanded={open}
                      onClick={() => (open ? setDetail(null) : void act(async () => setDetail(await fusionApi<FusionBacktest>(`backtests/${row._id}`))))}>
                      {open ? 'Hide' : 'View'}
                    </button>
                  ) : null}
                  <button type="button" className="ia-icon-btn" disabled={busy} title={row.active ? 'Cancel' : 'Delete'} aria-label={row.active ? 'Cancel backtest' : 'Delete backtest'}
                    onClick={() => void act(async () => { await fusionApi(`backtests/${row._id}`, 'DELETE'); if (open) setDetail(null); })}>
                    {row.active ? <X size={13} /> : <Trash2 size={13} />}
                  </button>
                </div>
                {row.status === 'RUNNING' ? <span className="ia-btrow-progress"><span style={{ width: `${row.progress}%` }} /></span> : null}
                {row.status === 'FAILED' && row.error ? <p className="ia-error ifz-bt-full">{row.error}</p> : null}
              </article>
            );
          })}
        </div>
      )}

      {detail?.summary ? <Result key={detail._id} run={detail} /> : null}
    </section>
  );
}

function Result({ run }: { run: FusionBacktest }) {
  const [shown, setShown] = useState(PAGE);
  const s = run.summary!;
  const trades = run.trades ?? [];
  const tiles: Array<[string, string, number?]> = [
    ['≈ Net P&L', money(s.netPnl), s.netPnl],
    ['Trades', String(s.trades)],
    ['Win rate', `${s.winRate}%`],
    ['Avg a trade', signedR(s.avgR), s.avgR],
    ['Profit factor', s.profitFactor === null ? '—' : String(s.profitFactor), s.profitFactor === null ? 0 : s.profitFactor - 1],
    ['Max drawdown', money(-s.maxDrawdown), s.maxDrawdown ? -1 : 0],
    ['TP1 · TP2 hit', `${s.target1Hits} · ${s.targets}`],
    ['Stop loss', String(s.stops)],
    ['Reversed · 3:15', `${s.reversed} · ${s.squareOff}`],
    ['Charges', money(-s.charges)],
  ];
  return (
    <div className="ifz-bt-result">
      <h3>{run.underlyings.join(' + ')} · {run.from} to {run.to} · alerts to {run.alertUntil}</h3>
      <ReportDownloads load={(format) => fusionApi<ReportFile>(`backtests/${run._id}/export?format=${format}`)} />
      <div className="ifz-bt-tiles">
        {tiles.map(([label, value, sign]) => <div key={label}><span>{label}</span><strong className={tone(sign)}>{value}</strong></div>)}
      </div>
      <div className="ifz-bt-groups">
        <Groups title="By index" rows={run.byIndex ?? []} />
        <Groups title="By alert hour" rows={run.byHour ?? []} />
      </div>
      {run.months?.length ? (
        <div className="ifx-table-wrap">
          <table className="ia-table ifz-table">
            <thead><tr><th>Month</th><th>Trades</th><th>≈ Net P&amp;L</th></tr></thead>
            <tbody>{run.months.map((row) => <tr key={row.month}><td>{monthName(row.month)}</td><td>{row.trades}</td><td className={tone(row.netPnl)}><b>{money(row.netPnl)}</b></td></tr>)}</tbody>
          </table>
        </div>
      ) : null}
      {trades.length ? (
        <div className="ifx-table-wrap">
          <table className="ia-table ifz-table">
            <thead><tr><th>Alert</th><th>Option</th><th>Index in → out</th><th>≈ Premium in → out</th><th>High</th><th>R</th><th>≈ Net</th><th>Exit</th></tr></thead>
            <tbody>
              {trades.slice(0, shown).map((trade) => (
                <tr key={`${trade.underlying}-${trade.entryAt}`} className={trade.netPnl > 0 ? 'ifz-row-win' : trade.netPnl < 0 ? 'ifz-row-loss' : ''}>
                  <td>{fusionDayTime(trade.entryAt)}<small className="ifz-muted"> → {fusionTime(trade.exitAt)}</small></td>
                  <td><span className={`ifz-badge ${trade.optionType === 'CE' ? 'ifz-ce' : 'ifz-pe'}`}>{trade.underlying} {trade.strike} {trade.optionType}</span></td>
                  <td>{trade.spotEntry} → {trade.spotExit}</td>
                  <td>{rs(trade.premiumEntry)} → {rs(trade.premiumExit)}</td>
                  <td className="ifz-gold">{rs(trade.premiumHigh)}</td>
                  <td className={tone(trade.r)}>{signedR(trade.r)}</td>
                  <td className={tone(trade.netPnl)}><b>{money(trade.netPnl)}</b></td>
                  <td><span className={`ifz-exit ifz-exit-${trade.exitReason.toLowerCase()}`}>{EXIT[trade.exitReason]}</span>{trade.target1At !== undefined && trade.exitReason !== 'TARGET' ? <small className="ifz-muted"> after TP1</small> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {trades.length > shown ? (
        <button type="button" className="ia-btn ia-btn-sm" onClick={() => setShown(shown + PAGE)}>Show more ({trades.length - shown} left)</button>
      ) : null}
      <p className="ia-disclaimer">
        Every 5 minutes on past one-minute candles, with the live rules: a new BUY CE / BUY PE from 9:30, at most every 15 minutes per index, one
        paper trade per index, stop loss before TP2 in the same minute, 3:15 PM closes all. Only the technical part (60% of the live score) can be
        tested: past option chains and news are not available. Option prices are calculated (≈) from the index and India VIX, with today&apos;s lot
        sizes ({Object.entries(run.lotSizes ?? {}).map(([index, size]) => `${index} ${size}`).join(', ')}) and charges. Past results do not promise future profit.
      </p>
    </div>
  );
}

function Groups({ title, rows }: { title: string; rows: FusionBacktestGroup[] }) {
  const best = Math.max(1, ...rows.map((row) => Math.abs(row.stats.netPnl)));
  return (
    <div className="ifz-bt-group">
      <b>{title}</b>
      {rows.map(({ name, stats }: { name: string; stats: FusionBacktestStats }) => (
        <div key={name} className="ifz-bt-grow">
          <div><span>{name}</span><strong className={tone(stats.netPnl)}>{money(stats.netPnl)}</strong></div>
          <i><em className={stats.netPnl >= 0 ? 'up' : 'down'} style={{ width: `${(Math.abs(stats.netPnl) / best) * 100}%` }} /></i>
          <small>{stats.trades} trades · {stats.winRate}% won · avg {signedR(stats.avgR)}</small>
        </div>
      ))}
    </div>
  );
}
