'use client';

import { useCallback, useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';

type Period = 'day' | 'week';
type TradeRow = {
  ticket: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  volume: number;
  entry: number;
  stopLoss?: number;
  takeProfit1?: number;
  takeProfit2?: number;
  exit?: number;
  exitReason: string;
  tp1Hit: boolean;
  tp2Hit: boolean;
  slHit: boolean;
  pips: number;
  usd: number;
  inr: number;
  closedAt?: string;
};
type Report = {
  period: Period;
  usdInr: number;
  pipRule: string;
  trades: TradeRow[];
  totals: { trades: number; wins: number; losses: number; pips: number; usd: number; inr: number };
  message?: string;
};

function money(value: number) {
  return value.toFixed(2);
}

export function TradeReports() {
  const [period, setPeriod] = useState<Period>('day');
  const [usdInr, setUsdInr] = useState('84');
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const rate = Number(usdInr) > 0 ? usdInr : '84';
      const response = await fetch(`/api/auto-trade/reports?period=${period}&usdInr=${encodeURIComponent(rate)}`, { cache: 'no-store' });
      const payload = (await response.json()) as Report;
      if (!response.ok) {
        setError(payload.message ?? 'Could not load the report.');
        return;
      }
      setReport(payload);
    } catch {
      setError('Could not reach the report API.');
    } finally {
      setLoading(false);
    }
  }, [period, usdInr]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="section-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">P&amp;L</span>
          <h2>{period === 'day' ? 'Today' : 'This week'} (IST)</h2>
        </div>
        <div className="overview-quick-actions">
          <button type="button" className={`tv-chart-btn ${period === 'day' ? 'active' : ''}`} onClick={() => setPeriod('day')}>Daily</button>
          <button type="button" className={`tv-chart-btn ${period === 'week' ? 'active' : ''}`} onClick={() => setPeriod('week')}>Weekly</button>
        </div>
      </div>
      <p className="manual-trade-note">
        4101 → 4102 = 100 pips = $1 on 0.01 lot. Bigger lots scale the dollar result. INR = USD × the rate below.
      </p>
      <label className="report-rate">
        USD → INR
        <input value={usdInr} onChange={(event) => setUsdInr(event.target.value)} inputMode="decimal" />
      </label>
      {error && <p className="broker-alert" role="alert">{error}</p>}
      {loading && !report ? (
        <div className="open-positions-loading"><LoaderCircle size={16} className="spin" /> Loading report…</div>
      ) : (
        <>
          <div className="metrics-grid report-totals" aria-label="Report totals">
            <article className="metric-panel"><div className="metric-top"><span>TRADES</span></div><strong>{report?.totals.trades ?? 0}</strong><small>{report?.totals.wins ?? 0} wins · {report?.totals.losses ?? 0} losses</small></article>
            <article className="metric-panel"><div className="metric-top"><span>PIPS</span></div><strong>{money(report?.totals.pips ?? 0)}</strong><small>100 pips = $1 / 0.01 lot</small></article>
            <article className="metric-panel"><div className="metric-top"><span>USD</span></div><strong>{money(report?.totals.usd ?? 0)}</strong><small>Total profit and loss</small></article>
            <article className="metric-panel"><div className="metric-top"><span>INR</span></div><strong>{money(report?.totals.inr ?? 0)}</strong><small>At {report?.usdInr ?? usdInr} per dollar</small></article>
          </div>
          <div className="open-positions-table-wrap">
            <table className="open-positions-table">
              <thead>
                <tr>
                  <th>Time</th><th>Side</th><th>Entry</th><th>SL</th><th>TP1</th><th>TP2</th><th>Exit</th><th>Result</th><th>Pips</th><th>USD</th><th>INR</th>
                </tr>
              </thead>
              <tbody>
                {(report?.trades ?? []).map((row) => (
                  <tr key={row.ticket}>
                    <td>{row.closedAt ? new Date(row.closedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—'}</td>
                    <td className={row.side === 'BUY' ? 'pos' : 'neg'}>{row.side}</td>
                    <td>{row.entry}</td>
                    <td>{row.stopLoss ?? '—'}</td>
                    <td>{row.takeProfit1 ?? '—'} {row.tp1Hit ? '✓' : ''}</td>
                    <td>{row.takeProfit2 ?? '—'} {row.tp2Hit ? '✓' : ''}</td>
                    <td>{row.exit ?? '—'}</td>
                    <td>{row.slHit ? 'SL' : row.exitReason}</td>
                    <td className={row.pips >= 0 ? 'pos' : 'neg'}>{money(row.pips)}</td>
                    <td className={row.usd >= 0 ? 'pos' : 'neg'}>{money(row.usd)}</td>
                    <td className={row.inr >= 0 ? 'pos' : 'neg'}>{money(row.inr)}</td>
                  </tr>
                ))}
                {(report?.trades.length ?? 0) === 0 && (
                  <tr><td colSpan={11}>No closed auto-trades in this period yet. New trades are recorded after the next entry.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
