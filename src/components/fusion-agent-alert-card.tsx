'use client';

import type { FusionAlert, FusionMt5Trade } from '@/lib/fusion-agent-fetch';
import {
  formatFusionPrice,
  fusionLevelPips,
  fusionPointsToPipsLabel,
  fusionSymbolEmoji,
  fusionUsd,
  fusionUsdTone,
} from '@/lib/fusion-agent-format';
import { fusionPreferLocal } from '@/lib/fusion-agent-i18n';
import { useFusionLocale } from './fusion-agent-locale';

function formatAlertTime(iso?: string): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function strategyTitle(raw?: string): string | undefined {
  if (raw === 'FUSION_BULLISH') return 'Fusion Bullish (T+N+S)';
  if (raw === 'FUSION_BEARISH') return 'Fusion Bearish (T+N+S)';
  return raw?.replace(/_/g, ' ');
}

function scoreTone(v: number): string {
  return v >= 15 ? 'pos' : v <= -15 ? 'neg' : 'neutral';
}

export function FusionAgentAlertCard({ alert, trades = [] }: { alert: FusionAlert; trades?: FusionMt5Trade[] }) {
  const { tr, locale } = useFusionLocale();
  const side = alert.decision ?? 'WAIT';
  const traded = side !== 'WAIT';
  const sym = alert.symbol ?? '—';
  const result = alert.result;
  const status = result?.status ?? 'LIVE';
  const best = status.startsWith('TP') ? Number(status[2]) : 0;

  const real = trades.length ? trades.reduce((sum, t) => sum + t.usd, 0) : undefined;
  const running = trades.some((t) => t.open);
  const main = real ?? result?.usd;
  const tone = main == null ? 'flat' : fusionUsdTone(main);

  const entry = alert.signalEntry ?? alert.entry;
  const levels = [
    { label: 'SL', price: alert.signalSl ?? alert.sl, hit: status === 'SL', kind: 'sl' },
    { label: tr('colEntry'), price: entry, hit: true, kind: 'entry' },
    { label: 'TP1', price: alert.signalTp1 ?? alert.tp1, hit: best >= 1, kind: 'tp' },
    { label: 'TP2', price: alert.signalTp2 ?? alert.tp2, hit: best >= 2, kind: 'tp' },
    { label: 'TP3', price: alert.signalTp3 ?? alert.tp3, hit: best >= 3, kind: 'tp' },
  ];
  const badge = status === 'SL' ? tr('alertSlHit')
    : best ? `${status} ✓${result?.open ? ` · ${tr('resultRunning')}` : ''}`
      : status === 'NO_DATA' ? tr('resultNoData') : tr('perfLive');

  const t = alert.tradeOutcome;
  const summary = fusionPreferLocal(locale, t?.summaryMr, t?.summaryEn);
  const strategy = strategyTitle(alert.signalStrategy ?? alert.learnedStrategy);
  const scores = [['T', alert.technicalScore], ['N', alert.newsScore], ['S', alert.socialScore]] as const;

  return (
    <article className={`fac tone-${tone}`}>
      <header className="fac-head">
        <span className="fac-icon" aria-hidden>{fusionSymbolEmoji(sym)}</span>
        <div className="fac-title">
          <div>
            <strong>{sym}</strong>
            <span className={`fusion-side-pill ${side.toLowerCase()}`}>{side}</span>
            <span className="fusion-tf-pill">{alert.timeframe ?? '—'}</span>
          </div>
          <small>{[formatAlertTime(alert.createdAt), traded ? strategy : undefined].filter(Boolean).join(' · ')}</small>
        </div>
        {traded && (
          <div className="fac-pnl">
            <strong>{main == null ? '—' : fusionUsd(main)}</strong>
            <small>
              {real != null
                ? <>MT5{running ? ` · ${tr('resultRunning')}` : ''}{result?.usd != null && <> · {tr('resultAlert')} {fusionUsd(result.usd)}</>}</>
                : main != null ? tr('resultEstimate') : null}
            </small>
          </div>
        )}
      </header>

      {traded && entry != null && (
        <div className="fac-ladder">
          <div className="fac-rail" aria-hidden>
            {status === 'SL' && <i className="is-loss" />}
            {best > 0 && <i className="is-win" style={{ width: `${best * 25}%` }} />}
          </div>
          <ul>
            {levels.map((level) => (
              <li key={level.kind + level.label} className={`${level.kind}${level.hit ? ' hit' : ''}`}>
                <i aria-hidden />
                <span>{level.label}{level.hit && level.kind !== 'entry' ? (level.kind === 'sl' ? ' ✕' : ' ✓') : ''}</span>
                <b>{formatFusionPrice(sym, level.price)}</b>
                <small>{level.kind === 'entry' ? '' : fusionLevelPips(sym, entry, level.price)}</small>
              </li>
            ))}
          </ul>
        </div>
      )}

      <footer className="fac-foot">
        {traded && <span className={`fac-badge ${status === 'SL' ? 'sl' : best ? 'tp' : 'live'}`}>{badge}</span>}
        {alert.telegramSentAt && <span className="fusion-foot-chip">Telegram ✓</span>}
        {alert.mt5AutoTradeError
          ? <span className="fusion-foot-chip tone-neg" title={alert.mt5AutoTradeError}>MT5 ✗</span>
          : alert.mt5AutoTradeAt && <span className="fusion-foot-chip">MT5 ✓</span>}
        <details className="fac-details">
          <summary>{tr('resultDetails')}</summary>
          <div>
            <p className="fusion-alert-score-row">
              {scores.map(([label, value]) => value != null && Number.isFinite(value) && (
                <span key={label} className={`fusion-score-chip ${scoreTone(value)}`}>{label} {value.toFixed(1)}</span>
              ))}
              {alert.finalScore != null && (
                <span className="fusion-score-final">{tr('scoreFinal')}: <strong>{alert.finalScore.toFixed(1)}</strong></span>
              )}
            </p>
            {traded && t?.maxHighPts != null && t.maxHighPts > 0.01 && (
              <p>{tr('alertPtsHigh')}: <b>{fusionPointsToPipsLabel(sym, t.maxHighPts)}</b></p>
            )}
            {traded && alert.signalStrategySource && (
              <p>
                {tr('alertLearnedStrategy')}: {alert.signalStrategySource === 'journal'
                  ? `${tr('alertStrategyJournal')}${alert.learnedStrategyCount != null ? ` · ${alert.learnedStrategyCount}×` : ''}`
                  : tr(alert.signalStrategySource === 'ai' ? 'alertStrategyAi' : 'alertStrategyFusion')}
              </p>
            )}
            {trades.map((trade) => (
              <p key={trade.ticket}>
                MT5 #{trade.ticket}{trade.accountLogin ? ` · ${trade.accountLogin}` : ''} · {trade.volume} lot · <b>{fusionUsd(trade.usd)}</b>
                {trade.open ? ` · ${tr('resultRunning')}` : ''}
              </p>
            ))}
            {alert.mt5AutoTradeError && <p>MT5 ✗ {alert.mt5AutoTradeError}</p>}
            {summary && <p>{summary}</p>}
            {(alert.pulseSummary || alert.marketPulse) && <p>{alert.pulseSummary || alert.marketPulse}</p>}
            {alert.geminiExplain && <p className="fusion-alert-gemini">{alert.geminiExplain}</p>}
          </div>
        </details>
      </footer>
    </article>
  );
}
