'use client';

import type { FusionAlert } from '@/lib/fusion-agent-fetch';
import {
  formatFusionPrice,
  fusionLevelPips,
  fusionPointsToPipsLabel,
  fusionSymbolEmoji,
} from '@/lib/fusion-agent-format';
import { useFusionLocale } from './fusion-agent-locale';
import { fusionPreferLocal } from '@/lib/fusion-agent-i18n';

function confirmedSlHit(alert: FusionAlert): boolean {
  return alert.tradeOutcome?.slHit === true;
}

function outcomeStatus(alert: FusionAlert): { key: string; label: string } {
  const t = alert.tradeOutcome;
  if (confirmedSlHit(alert)) return { key: 'sl', label: 'SL Hit' };
  if (t?.tp3Hit) return { key: 'tp3', label: 'TP③' };
  if (t?.tp2Hit) return { key: 'tp2', label: 'TP②' };
  if (t?.tp1Hit) return { key: 'tp1', label: 'TP①' };
  if (alert.decision === 'WAIT') return { key: 'wait', label: 'Wait' };
  return { key: 'live', label: 'Live' };
}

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

function scoreTone(v: number | undefined): string {
  if (v == null || !Number.isFinite(v)) return 'neutral';
  if (v >= 15) return 'pos';
  if (v <= -15) return 'neg';
  return 'neutral';
}

export function FusionAgentAlertCard({ alert }: { alert: FusionAlert }) {
  const { tr, locale } = useFusionLocale();
  const side = alert.decision ?? 'WAIT';
  const color = side === 'BUY' ? 'buy' : side === 'SELL' ? 'sell' : 'wait';
  const outcome = outcomeStatus(alert);
  const sym = alert.symbol ?? '—';
  const rawStrategy = alert.signalStrategy ?? alert.learnedStrategy;
  const strategyName = rawStrategy
    ? rawStrategy === 'FUSION_BULLISH'
      ? 'Fusion Bullish (T+N+S)'
      : rawStrategy === 'FUSION_BEARISH'
        ? 'Fusion Bearish (T+N+S)'
        : rawStrategy.replace(/_/g, ' ')
    : undefined;
  const showLevels = side !== 'WAIT' && alert.entry != null;
  const t = alert.tradeOutcome;
  const slHit = confirmedSlHit(alert);
  const slWickOnly = Boolean(t?.slWickOnly && !slHit);
  const summary = fusionPreferLocal(locale, t?.summaryMr, t?.summaryEn);
  const levelPipSub = (level?: number) => fusionLevelPips(sym, alert.entry, level);

  return (
    <article className={`fusion-alert-card-premium ${color}`}>
      <div className="fusion-alert-shine" aria-hidden />
      <header className="fusion-alert-head">
        <div className="fusion-alert-title-block">
          {strategyName && side !== 'WAIT' ? (
            <span className="fusion-alert-strategy-title">{strategyName}</span>
          ) : null}
          <div className="fusion-alert-symbol-row">
            <span className="fusion-alert-symbol-icon" aria-hidden>
              {fusionSymbolEmoji(sym)}
            </span>
            <span className="fusion-alert-symbol-name">{sym}</span>
            <span className="fusion-tf-pill">{alert.timeframe ?? '—'}</span>
          </div>
        </div>
        <span className={`fusion-side-pill ${color}`}>{side}</span>
        {alert.createdAt && <time className="fusion-alert-time">{formatAlertTime(alert.createdAt)}</time>}
      </header>

      {showLevels && (
        <div className="fusion-alert-levels-grid" role="group" aria-label="Levels">
          <LevelBox label={tr('colEntry')} value={formatFusionPrice(sym, alert.entry)} kind="entry" />
          <LevelBox
            label="SL"
            value={formatFusionPrice(sym, alert.sl)}
            sub={levelPipSub(alert.sl)}
            kind="sl"
            hit={slHit}
          />
          <LevelBox
            label="TP①"
            value={formatFusionPrice(sym, alert.tp1)}
            sub={levelPipSub(alert.tp1)}
            kind="tp"
            hit={t?.tp1Hit || !!alert.telegramTp1At}
          />
          <LevelBox
            label="TP②"
            value={formatFusionPrice(sym, alert.tp2)}
            sub={levelPipSub(alert.tp2)}
            kind="tp"
            hit={t?.tp2Hit || !!alert.telegramTp2At}
          />
          <LevelBox
            label="TP③"
            value={formatFusionPrice(sym, alert.tp3)}
            sub={levelPipSub(alert.tp3)}
            kind="tp"
            hit={t?.tp3Hit || !!alert.telegramTp3At}
          />
        </div>
      )}

      {t && side !== 'WAIT' && (
        <div className="fusion-alert-result-block">
          <div className="fusion-alert-result-head">{tr('alertResultTitle')}</div>
          {slHit ? (
            <p className="fusion-alert-hit-badges">
              <span className="fusion-hit-badge sl">{tr('alertSlHit')}</span>
            </p>
          ) : (
            <>
              <p className="fusion-alert-hit-badges">
                <HitChip label="TP①" on={!!t.tp1Hit} />
                <HitChip label="TP②" on={!!t.tp2Hit} />
                <HitChip label="TP③" on={!!t.tp3Hit} />
              </p>
              {slWickOnly && <p className="fusion-alert-result-summary muted">{tr('alertSlWickOnly')}</p>}
            </>
          )}
          <div className="fusion-alert-pts-row">
            {slHit && t.slLossPts != null ? (
              <span>
                {tr('alertSlLoss')}: <strong>{fusionPointsToPipsLabel(sym, t.slLossPts)}</strong>
              </span>
            ) : (
              <>
                {t.maxHighPts != null && t.maxHighPts > 0.01 && (
                  <span>
                    {tr('alertPtsHigh')}: <strong>{fusionPointsToPipsLabel(sym, t.maxHighPts)}</strong>
                  </span>
                )}
                {t.bestHitPts != null && t.bestHitPts > 0.01 && (
                  <span>
                    {tr('alertPtsBest')}: <strong>{fusionPointsToPipsLabel(sym, t.bestHitPts)}</strong>
                  </span>
                )}
                {t.returnFromHighPts != null && t.returnFromHighPts > 0.01 && (
                  <span>
                    {tr('alertPtsReturn')}: <strong>{fusionPointsToPipsLabel(sym, t.returnFromHighPts)}</strong>
                  </span>
                )}
              </>
            )}
          </div>
          {summary ? (
            <p className="fusion-alert-result-summary">{summary}</p>
          ) : !slHit && !t.tp1Hit && !t.tp2Hit && !t.tp3Hit ? (
            <p className="fusion-alert-result-summary muted">{tr('alertLivePending')}</p>
          ) : null}
        </div>
      )}

      {(alert.technicalScore != null || alert.finalScore != null) && (
        <div className="fusion-alert-score-row">
          <ScoreChip label="T" value={alert.technicalScore} />
          <ScoreChip label="N" value={alert.newsScore} />
          <ScoreChip label="S" value={alert.socialScore} />
          {alert.finalScore != null && (
            <span className="fusion-score-final">
              {tr('scoreFinal')}: <strong>{alert.finalScore.toFixed(1)}</strong>
            </span>
          )}
        </div>
      )}

      {(alert.signalStrategy || alert.learnedStrategy) && side !== 'WAIT' && (
        <p className="fusion-alert-strategy">
          <span className="fusion-strategy-source-pill">
            {alert.signalStrategySource === 'journal'
              ? `${tr('alertStrategyJournal')}${alert.learnedStrategyCount != null ? ` · ${alert.learnedStrategyCount}×` : ''}`
              : alert.signalStrategySource === 'ai'
                ? tr('alertStrategyAi')
                : tr('alertStrategyFusion')}
          </span>
        </p>
      )}

      {(alert.pulseSummary || alert.marketPulse) && (
        <p className="fusion-alert-summary">{alert.pulseSummary || alert.marketPulse}</p>
      )}
      {alert.geminiExplain && <p className="fusion-alert-gemini">{alert.geminiExplain}</p>}

      <footer className="fusion-alert-foot">
        <span className={`fusion-outcome-badge ${outcome.key}`}>{slHit ? tr('alertSlHit') : outcome.label}</span>
        {alert.telegramSentAt && <span className="fusion-foot-chip">Telegram ✓</span>}
        {alert.mt5AutoTradeAt && <span className="fusion-foot-chip">MT5 ✓</span>}
        {(alert.mt5TradeExecutions ?? []).map((e) => (
          <span key={e.tradeTicket} className="fusion-foot-chip">
            Ticket #{e.tradeTicket}
            {e.tradePending ? ' pending' : ''}
          </span>
        ))}
        {alert.mt5AutoTradeError && (
          <span className="fusion-foot-chip tone-neg" title={alert.mt5AutoTradeError}>
            MT5 ✗
          </span>
        )}
      </footer>
    </article>
  );
}

function HitChip({ label, on }: { label: string; on: boolean }) {
  return <span className={`fusion-hit-badge${on ? ' on' : ' off'}`}>{on ? `${label} ✓` : `${label} —`}</span>;
}

function LevelBox({
  label,
  value,
  sub,
  kind,
  hit,
}: {
  label: string;
  value: string;
  sub?: string;
  kind: 'entry' | 'sl' | 'tp';
  hit?: boolean;
}) {
  return (
    <div className={`fusion-level-box ${kind}${hit ? ' hit' : ''}`}>
      <span className="fusion-level-label">{label}</span>
      <span className="fusion-level-value">{value}</span>
      {sub ? <span className="fusion-level-pips">{sub}</span> : null}
    </div>
  );
}

function ScoreChip({ label, value }: { label: string; value?: number }) {
  if (value == null || !Number.isFinite(value)) return null;
  return (
    <span className={`fusion-score-chip ${scoreTone(value)}`}>
      {label} {value.toFixed(1)}
    </span>
  );
}