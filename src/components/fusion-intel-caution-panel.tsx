'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Shield, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { fusionAgentApi, type FusionIntelCaution } from '@/lib/fusion-agent-fetch';
import { useFusionLocale } from './fusion-agent-locale';

export function FusionIntelCautionPanel({
  symbol,
  onError,
}: {
  symbol: 'ALL' | 'XAUUSD' | 'BTCUSD';
  onError?: (msg: string) => void;
}) {
  const { locale, tr } = useFusionLocale();
  const [data, setData] = useState<FusionIntelCaution | null>(null);
  const [busy, setBusy] = useState(true);

  const sym = symbol === 'ALL' ? 'XAUUSD' : symbol;

  const load = useCallback(async () => {
    try {
      const row = await fusionAgentApi.intelCaution(sym);
      setData(row);
    } catch (e) {
      onError?.(String(e));
    } finally {
      setBusy(false);
    }
  }, [sym, onError]);

  useEffect(() => {
    setBusy(true);
    void load();
    const t = setInterval(() => void load(), 60_000);
    return () => clearInterval(t);
  }, [load]);

  if (busy && !data) {
    return (
      <div className="fusion-intel-caution fusion-intel-caution--loading" role="status">
        <Loader2 className="spin" size={18} aria-hidden />
        <span>{tr('intelCautionLoading')}</span>
      </div>
    );
  }

  if (!data) return null;

  const lean = data.directionLean;
  const tone =
    lean === 'BUY' ? 'tone-bull' : lean === 'SELL' ? 'tone-bear' : 'tone-neutral';
  const Icon = lean === 'BUY' ? TrendingUp : lean === 'SELL' ? TrendingDown : Minus;
  const label =
    locale === 'mr' ? data.label_mr : locale === 'hi' ? data.label_hi : data.label_en;
  const waitMode = data.tradeMode === 'wait';
  const riskClass =
    data.eventRisk === 'extreme' ? 'risk-extreme' : data.eventRisk === 'elevated' ? 'risk-elevated' : 'risk-normal';

  return (
    <section className={`fusion-intel-caution ${tone} ${riskClass}`} aria-label={tr('intelCautionTitle')}>
      <div
        className={`fusion-intel-caution-icon ${lean === 'BUY' ? 'up' : lean === 'SELL' ? 'down' : 'flat'}`}
        aria-hidden
      >
        <Icon size={26} />
      </div>
      <div className="fusion-intel-caution-body">
        <header className="fusion-intel-caution-head">
          <strong>
            {tr('intelCautionTitle')} · {data.symbol}
          </strong>
          <span className={`fusion-intel-caution-pill ${waitMode ? 'wait' : 'ok'}`}>
            {waitMode ? tr('intelCautionWait') : tr('intelCautionCautious')}
          </span>
        </header>
        <p className="fusion-intel-caution-summary">{label}</p>
        <CardGrid data={data} tr={tr} waitMode={waitMode} lean={lean} />
        {data.candlesMissing ? (
          <p className="fusion-muted fusion-intel-caution-hint">
            <AlertTriangle size={13} aria-hidden /> {tr('intelCautionNoCandles')}
          </p>
        ) : null}
      </div>
    </section>
  );
}

function CardGrid({
  data,
  tr,
  waitMode,
  lean,
}: {
  data: FusionIntelCaution;
  tr: (k: import('@/lib/fusion-agent-i18n').FusionI18nKey) => string;
  waitMode: boolean;
  lean: string;
}) {
  return (
    <div className="fusion-intel-caution-grid">
      <div className="fusion-intel-caution-stat">
        <span className="fusion-intel-caution-stat-k">{tr('intelCautionSpot')}</span>
        <span className="fusion-intel-caution-stat-v">{data.priceLabel ?? '—'}</span>
      </div>
      <div className="fusion-intel-caution-stat">
        <span className="fusion-intel-caution-stat-k">{tr('intelCautionLean')}</span>
        <span className="fusion-intel-caution-stat-v">{lean}</span>
      </div>
      <div className="fusion-intel-caution-stat">
        <span className="fusion-intel-caution-stat-k">{tr('intelCautionRange')}</span>
        <span className="fusion-intel-caution-stat-v">
          {data.rangeLowLabel ?? '—'} – {data.rangeHighLabel ?? '—'}
        </span>
      </div>
      <div className="fusion-intel-caution-stat">
        <span className="fusion-intel-caution-stat-k">{tr('intelCautionStretch')}</span>
        <span className="fusion-intel-caution-stat-v">
          {lean === 'SELL' ? data.stretchLowLabel : lean === 'BUY' ? data.stretchHighLabel : '—'}
        </span>
      </div>
      <div className="fusion-intel-caution-stat">
        <span className="fusion-intel-caution-stat-k">ATR 15m</span>
        <span className="fusion-intel-caution-stat-v">{data.atrLabel ?? '—'}</span>
      </div>
      <div className="fusion-intel-caution-stat">
        <span className="fusion-intel-caution-stat-k">{tr('sentiment')}</span>
        <span className="fusion-intel-caution-stat-v">{data.avgNewsSentiment.toFixed(0)}</span>
      </div>
      {data.nearestHighEvent ? (
        <div className="fusion-intel-caution-stat span-2">
          <span className="fusion-intel-caution-stat-k">{tr('intelCautionNextHigh')}</span>
          <span className="fusion-intel-caution-stat-v">
            {data.nearestHighEvent.title} · {data.nearestHighEvent.minutesUntil}m
          </span>
        </div>
      ) : null}
      {waitMode ? (
        <div className="fusion-intel-caution-stat span-2 fusion-intel-caution-wait">
          <Shield size={14} aria-hidden />
          <span>{tr('intelCautionWaitHint')}</span>
        </div>
      ) : null}
    </div>
  );
}