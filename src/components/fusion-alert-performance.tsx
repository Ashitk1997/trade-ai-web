'use client';

import { useState } from 'react';
import type { FusionPerformance, FusionPnlSummary } from '@/lib/fusion-agent-fetch';
import { fusionUsd, fusionUsdTone } from '@/lib/fusion-agent-format';
import { useFusionLocale } from './fusion-agent-locale';
import { ResultCurve } from './result-charts';

const OUTCOMES = [
  { key: 'TP3', tone: 'tp3' },
  { key: 'TP2', tone: 'tp2' },
  { key: 'TP1', tone: 'tp1' },
  { key: 'SL', tone: 'sl' },
] as const;

const rate = (value: number | null) => (value == null ? '—' : `${value}%`);

/** Real MT5 result first, the alerts' own result under it, and the day by day total of either. */
export function FusionAlertPerformance({ data, stale }: { data: FusionPerformance; stale: boolean }) {
  const { tr } = useFusionLocale();
  const [chosen, setChosen] = useState<'mt5' | 'alerts'>();
  const { mt5, alerts, withoutQuietHours: calm } = data;
  const source = chosen ?? (mt5.trades ? 'mt5' : 'alerts');
  const shown = data[source];
  const counted = OUTCOMES.reduce((sum, o) => sum + alerts.counts[o.key], 0);

  return (
    <section className={`fap${stale ? ' is-stale' : ''}`} aria-busy={stale}>
      <div className="fap-top">
        <div className={`fap-hero tone-${fusionUsdTone(mt5.trades ? mt5.netUsd : 0)}`}>
          <span className="fap-label">{tr('perfMt5Title')}</span>
          <strong className="fap-big">{mt5.trades ? fusionUsd(mt5.netUsd) : '—'}</strong>
          <span className="fap-sub">
            {mt5.trades
              ? tr('perfTradesClosed').replace('{n}', String(mt5.trades))
              : tr('perfNoTrades')}
            {mt5.openTrades > 0 && (
              <> · {tr('perfRunning').replace('{n}', String(mt5.openTrades))} <b>{fusionUsd(mt5.openUsd)}</b></>
            )}
          </span>
          <Tiles summary={mt5} />
        </div>

        <div className="fap-side">
          <span className="fap-label">{tr('perfAlertsTitle')}</span>
          <strong className="fap-mid">{alerts.trades ? fusionUsd(alerts.netUsd) : '—'}</strong>
          <span className="fap-sub">
            {tr('perfAlertsWin')} <b>{rate(alerts.winRate)}</b> · {tr('perfProfitFactor')} <b>{alerts.profitFactor ?? '—'}</b>
          </span>
          {counted > 0 && (
            <>
              <div className="fap-split" role="img" aria-label={OUTCOMES.map((o) => `${o.key} ${alerts.counts[o.key]}`).join(', ')}>
                {OUTCOMES.map((o) => alerts.counts[o.key] > 0 && (
                  <i key={o.key} className={`fap-${o.tone}`} style={{ flexGrow: alerts.counts[o.key] }} title={`${o.key}: ${alerts.counts[o.key]}`} />
                ))}
              </div>
              <ul className="fap-legend">
                {OUTCOMES.map((o) => (
                  <li key={o.key}><i className={`fap-${o.tone}`} /> {o.key} <b>{alerts.counts[o.key]}</b></li>
                ))}
                {alerts.counts.LIVE > 0 && <li><i className="fap-live" /> {tr('perfLive')} <b>{alerts.counts.LIVE}</b></li>}
              </ul>
            </>
          )}
          <p className="fap-note">{tr('perfAlertsNote')}</p>
        </div>
      </div>

      {shown.daily.length > 1 && (
        <div className="fap-curve">
          <div className="fusion-segmented" role="group" aria-label={tr('perfChart')}>
            {(['mt5', 'alerts'] as const).map((key) => (
              <button
                key={key} type="button" aria-pressed={source === key} disabled={!data[key].trades}
                className={`fusion-segmented-btn${source === key ? ' active' : ''}`} onClick={() => setChosen(key)}
              >
                {tr(key === 'mt5' ? 'perfMt5Title' : 'perfAlertsTitle')}
              </button>
            ))}
          </div>
          <ResultCurve daily={shown.daily} money={fusionUsd} unit="USD" />
          <details className="fap-table">
            <summary>{tr('perfTable')}</summary>
            <table>
              <thead><tr><th>{tr('perfDay')}</th><th>{tr('perfTrades')}</th><th>P&amp;L</th><th>{tr('perfTotal')}</th></tr></thead>
              <tbody>
                {[...shown.daily].reverse().map((d) => (
                  <tr key={d.day}><td>{d.day}</td><td>{d.trades}</td><td>{fusionUsd(d.net)}</td><td>{fusionUsd(d.cumulative)}</td></tr>
                ))}
              </tbody>
            </table>
          </details>
        </div>
      )}

      {alerts.trades > calm.alerts.trades && (
        <div className="fap-calm">
          <strong>{tr('perfCalmTitle')}</strong>
          <span>MT5: {fusionUsd(mt5.netUsd)} → <b>{fusionUsd(calm.mt5.netUsd)}</b> · {rate(mt5.winRate)} → <b>{rate(calm.mt5.winRate)}</b></span>
          <span>{tr('perfAlertsTitle')}: {fusionUsd(alerts.netUsd)} → <b>{fusionUsd(calm.alerts.netUsd)}</b> · {rate(alerts.winRate)} → <b>{rate(calm.alerts.winRate)}</b></span>
          <small>{tr('perfCalmNote')}</small>
        </div>
      )}
      {mt5.unsettled > 0 && <p className="fap-note">{tr('perfUnsettled').replace('{n}', String(mt5.unsettled))}</p>}
    </section>
  );
}

function Tiles({ summary }: { summary: FusionPnlSummary }) {
  const { tr } = useFusionLocale();
  return (
    <dl className="fap-tiles">
      <div>
        <dt>{tr('perfWinRate')}</dt>
        <dd>{rate(summary.winRate)}</dd>
        <span className="fap-meter" aria-hidden><i style={{ width: `${summary.winRate ?? 0}%` }} /></span>
        <small>{summary.wins} / {summary.trades}</small>
      </div>
      <div><dt>{tr('perfProfitFactor')}</dt><dd>{summary.profitFactor ?? '—'}</dd><small>{tr('perfPfHint')}</small></div>
      <div><dt>{tr('perfAvgWin')}</dt><dd>{summary.avgWin == null ? '—' : fusionUsd(summary.avgWin)}</dd></div>
      <div><dt>{tr('perfAvgLoss')}</dt><dd>{summary.avgLoss == null ? '—' : fusionUsd(summary.avgLoss)}</dd></div>
    </dl>
  );
}
