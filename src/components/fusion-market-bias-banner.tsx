'use client';

import { TrendingDown, TrendingUp, Minus } from 'lucide-react';
import type { FusionMarketBias } from '@/lib/fusion-agent-fetch';
import { useFusionLocale } from './fusion-agent-locale';

export function FusionMarketBiasBanner({ bias }: { bias: FusionMarketBias | null | undefined }) {
  const { locale, tr } = useFusionLocale();
  if (!bias) {
    return (
      <div className="fusion-market-bias tone-neutral fusion-market-bias--empty">
        <p>{tr('marketBiasPending')}</p>
      </div>
    );
  }

  const displayLean =
    bias.buyCount === 0 && bias.sellCount === 0 && bias.scoreLean ? bias.scoreLean : bias.bias;
  const tone =
    displayLean === 'BULLISH' ? 'tone-bull' : displayLean === 'BEARISH' ? 'tone-bear' : 'tone-neutral';
  const Icon =
    displayLean === 'BULLISH' ? TrendingUp : displayLean === 'BEARISH' ? TrendingDown : Minus;
  const label =
    locale === 'mr' ? bias.label_mr : locale === 'hi' ? bias.label_hi : bias.label_en;
  const action =
    locale === 'mr'
      ? bias.action_mr ?? bias.action_en
      : locale === 'hi'
        ? bias.action_hi ?? bias.action_en
        : bias.action_en ?? bias.action_mr;
  const evaluated = new Date(bias.evaluatedAt).toLocaleString('en-IN');
  const closest = bias.closestToSignal;

  return (
    <div className={`fusion-market-bias ${tone}`} role="status">
      <BiasIcon icon={Icon} bias={displayLean} />
      <div className="fusion-market-bias-body">
        <strong>
          {tr('marketBiasTitle')}: {bias.bias}
          {bias.buyCount === 0 && bias.sellCount === 0 && bias.scoreLean && bias.scoreLean !== 'NEUTRAL' ? (
            <span className="fusion-market-bias-lean">
              {' '}
              · {tr('scoreLean')}: {bias.scoreLean}
            </span>
          ) : null}
        </strong>
        <p>{label}</p>
        {action ? (
          <p className="fusion-market-bias-action">
            <strong>{tr('marketBiasActionTitle')}</strong> {action}
          </p>
        ) : null}
        {closest ? (
          <p className="fusion-market-bias-closest">
            {tr('marketBiasClosest')}: {closest.symbol} {closest.timeframe} → {closest.neededSide}{' '}
            <span className="fusion-muted">
              ({tr('marketBiasScore')} {closest.finalScore.toFixed(1)}, {closest.pointsAway} {tr('marketBiasPtsToAlert')}{' '}
              ±{bias.minScoreForAlert ?? 7})
            </span>
          </p>
        ) : null}
        <p className="fusion-market-bias-counts">
          BUY {bias.buyCount} · SELL {bias.sellCount} · WAIT {bias.waitCount}
          {bias.minScoreForAlert != null ? ` · ${tr('alertThreshold')} ±${bias.minScoreForAlert}` : ''}
        </p>
        {bias.waitRows && bias.waitRows.length > 0 && bias.buyCount === 0 && bias.sellCount === 0 ? (
          <ul className="fusion-market-bias-waits">
            {bias.waitRows.map((row) => (
              <li key={`${row.symbol}-${row.timeframe}`}>
                <span>
                  {row.symbol} {row.timeframe}: score {row.finalScore.toFixed(1)}
                </span>
                <span className="fusion-muted">{row.pulseSummary}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="fusion-muted fusion-market-bias-time">{tr('marketBiasUpdated')}: {evaluated}</p>
      </div>
    </div>
  );
}

function BiasIcon({ icon: Icon, bias }: { icon: typeof TrendingUp; bias: string }) {
  return (
    <div className={`fusion-market-bias-icon ${bias === 'BULLISH' ? 'up' : bias === 'BEARISH' ? 'down' : 'flat'}`}>
      <Icon size={28} aria-hidden />
    </div>
  );
}