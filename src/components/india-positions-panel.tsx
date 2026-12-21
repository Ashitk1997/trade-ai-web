'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Clock, LoaderCircle, TrendingDown, TrendingUp, Wallet, X, Zap } from 'lucide-react';
import {
  indiaApi as api, istTime, rupees, tone, type IndiaPosition, type IndiaPositions, type PositionFilter,
} from '@/lib/india-auto-trade';
import { ConfirmActionDialog } from './confirm-action-dialog';

/** The engine prices open trades every second; with nothing open, a slower refresh is enough. */
const LIVE_MS = 1_000;
const IDLE_MS = 3_000;
const FILTERS: Array<{ id: PositionFilter; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'PAPER', label: 'Paper' },
  { id: 'LIVE', label: 'Live' },
];

type Which = 'PROFIT' | 'LOSS';

const pnlOf = (row: IndiaPosition) => row.pnl ?? 0;
const matches = (row: { mode: string }, filter: PositionFilter) => filter === 'ALL' || row.mode === filter;
const num = (value?: number) => (value === undefined ? '—' : value.toLocaleString('en-IN', { maximumFractionDigits: 2 }));
const signedPts = (value?: number) => (value === undefined ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value)} pts`);
const clockText = (at: Date) => at.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit' });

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
      {value === undefined ? '—' : rupees(Math.round(value * 100) / 100)}
    </strong>
  );
}

/** Indian market → Positions: every open India trade with its profit or loss now, and close-all buttons. */
export function IndiaPositionsPanel() {
  const [data, setData] = useState<IndiaPositions | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<PositionFilter>('ALL');
  const [confirm, setConfirm] = useState<Which | null>(null);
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
  const waiting = useMemo(() => (data?.waiting ?? []).filter((row) => matches(row, filter)), [data, filter]);
  const ready = open.filter((row) => !row.closing);
  const profitable = ready.filter((row) => pnlOf(row) > 0);
  const losing = ready.filter((row) => pnlOf(row) < 0);
  const total = open.reduce((sum, row) => sum + pnlOf(row), 0);
  const liveCount = (rows: IndiaPosition[]) => rows.filter((row) => row.mode === 'LIVE').length;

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

  return (
    <div className="ip-page">
      {loadError ? <p className="form-error">{loadError} Showing the last known data.</p> : null}
      {actionError ? <p className="form-error" role="alert">{actionError}</p> : null}
      {notice ? <p className="secure-note">{notice}</p> : null}

      <section className="ip-hero">
        <div className="ip-hero-main">
          <span className="ip-kicker">
            <Wallet size={13} /> Open P&amp;L {filter === 'ALL' ? '' : `· ${filter.toLowerCase()}`}
            {open.length ? <span className="ip-live"><i /> LIVE</span> : null}
          </span>
          <LivePnl value={total} className="ip-total" />
          <span className="ia-muted">
            {open.length} open · {waiting.length} waiting{updatedAt ? ` · updated ${clockText(updatedAt)}` : ''}
          </span>
        </div>
        <dl className="ip-stats">
          <div><dt>Profitable</dt><dd className="ip-up">{profitable.length}</dd></div>
          <div><dt>Losing</dt><dd className="ip-down">{losing.length}</dd></div>
          <div><dt>Paper P&amp;L</dt><dd style={tone(data.summary.paperPnl)}>{rupees(data.summary.paperPnl)}</dd></div>
          <div><dt>Live P&amp;L</dt><dd style={tone(data.summary.livePnl)}>{rupees(data.summary.livePnl)}</dd></div>
        </dl>
        <div className="ip-actions">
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
          <button type="button" className="ip-btn ip-btn-profit" disabled={busy || !profitable.length} onClick={() => setConfirm('PROFIT')}>
            <TrendingUp size={15} /> Close all profitable positions <span className="ip-btn-count">{profitable.length}</span>
          </button>
          <button type="button" className="ip-btn ip-btn-loss" disabled={busy || !losing.length} onClick={() => setConfirm('LOSS')}>
            <TrendingDown size={15} /> Close all losing positions <span className="ip-btn-count">{losing.length}</span>
          </button>
        </div>
      </section>

      <section className="section-panel ip-card">
        <header className="ip-card-head">
          <h2>Open positions</h2>
          <span className="ia-count">{open.length}</span>
        </header>
        {open.length === 0 ? (
          <div className="ia-empty-box">
            <p className="ia-empty">No open India position{filter === 'ALL' ? '' : ` on ${filter.toLowerCase()}`}.</p>
            <Link className="ia-btn ia-btn-primary" href="/indian/auto-trade">Open auto trade</Link>
          </div>
        ) : (
          <div className="ip-table-wrap">
            <table className="ip-table">
              <thead>
                <tr>
                  <th>Position</th>
                  <th>Qty</th>
                  <th>Buy → Now</th>
                  <th>Points</th>
                  <th>P&amp;L</th>
                  <th>Index SL · TP</th>
                  <th aria-label="Close" />
                </tr>
              </thead>
              <tbody>
                {open.map((row) => {
                  const pnl = pnlOf(row);
                  return (
                    <tr key={row.id} className={pnl > 0 ? 'ip-row-up' : pnl < 0 ? 'ip-row-down' : ''}>
                      <td>
                        <div className="ip-pos">
                          <strong>
                            <span className={`ia-opt ${row.contract.endsWith('PE') ? 'ia-opt-pe' : 'ia-opt-ce'}`}>{row.contract}</span>
                            {row.mode === 'LIVE' ? <span className="ia-tag-live ia-mini"><Zap size={10} /> LIVE</span> : <span className="ip-paper">PAPER</span>}
                          </strong>
                          <span className="ia-muted">{row.strategyName} · {row.timeframe}m · {istTime(row.entryAt)}</span>
                          {row.liveError ? <span className="ia-error">{row.liveError}</span> : null}
                        </div>
                      </td>
                      <td>{row.lots} {row.lots === 1 ? 'lot' : 'lots'}<small className="ip-sub">{row.quantity ?? '—'} qty</small></td>
                      <td>₹{num(row.entryPrice)} → <b>₹{num(row.lastPrice)}</b></td>
                      <td style={tone(row.points ?? 0)}>{signedPts(row.points)}</td>
                      <td><LivePnl value={row.pnl} className="ip-pnl" /></td>
                      <td>
                        <span className="ip-levels">
                          SL {num(row.target1Done ? row.spotEntry : row.spotStop)}{row.target1Done ? ' (cost)' : ''} · TP {num(row.spotTarget)}
                        </span>
                        <small className="ip-sub">Index {num(row.lastSpot)}</small>
                      </td>
                      <td>
                        <button
                          type="button" className="ia-btn ia-btn-sm" disabled={busy || row.closing}
                          onClick={() => void closeOne(row.id)} aria-label={`Close ${row.contract}`}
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
        )}
      </section>

      {waiting.length ? (
        <section className="section-panel ip-card">
          <header className="ip-card-head">
            <h2><Clock size={15} /> Waiting for entry</h2>
            <span className="ia-count">{waiting.length}</span>
          </header>
          <p className="ia-muted ip-note">Not bought yet, so the close buttons leave these alone. Stop a strategy on the Auto trade page to cancel its setup.</p>
          <div className="ip-waiting">
            {waiting.map((row) => (
              <article key={row.id} className="ip-wait">
                <strong>
                  <span className={`ia-ix ia-ix-${row.underlying}`}>{row.underlying}</span>
                  {row.side === 'BUY' ? 'CE' : 'PE'} · {row.strategyName}
                  {row.mode === 'LIVE' ? <span className="ia-tag-live ia-mini">LIVE</span> : null}
                </strong>
                <span className="ia-muted">
                  {row.entryType === 'LIMIT' ? 'Back to' : row.side === 'BUY' ? 'Above' : 'Below'} {num(row.spotEntry)} · SL {num(row.spotStop)} · TP {num(row.spotTarget)} · {row.lots} {row.lots === 1 ? 'lot' : 'lots'}
                </span>
              </article>
            ))}
          </div>
        </section>
      ) : null}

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
    </div>
  );
}
