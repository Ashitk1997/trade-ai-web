'use client';

import type { FusionStudyDetail } from '@/lib/fusion-agent-fetch';
import { useFusionLocale } from './fusion-agent-locale';

export function FusionAgentStudyDetail({ detail }: { detail: FusionStudyDetail }) {
  const { tr, locale } = useFusionLocale();
  const useMr = locale === 'mr' || locale === 'hi';
  const entry = useMr ? detail.entryWhy?.mr : detail.entryWhy?.en;
  const sl = useMr ? detail.slWhy?.mr : detail.slWhy?.en;
  const outcome = useMr ? detail.outcome?.whyMissedMr : detail.outcome?.whyMissedEn;
  const tpNote = useMr ? detail.tpBasis?.noteMr : detail.tpBasis?.noteEn;

  const hits = [
    detail.outcome?.tp1Hit && 'TP1 ✓',
    detail.outcome?.tp2Hit && 'TP2 ✓',
    detail.outcome?.tp3Hit && 'TP3 ✓',
    detail.outcome?.slHit && 'SL ✗',
  ].filter(Boolean);

  const tpLines = [
    detail.tpBasis?.tp1 && (useMr ? detail.tpBasis.tp1.basisMr : detail.tpBasis.tp1.basisEn),
    detail.tpBasis?.tp2 && (useMr ? detail.tpBasis.tp2.basisMr : detail.tpBasis.tp2.basisEn),
    detail.tpBasis?.tp3 && (useMr ? detail.tpBasis.tp3.basisMr : detail.tpBasis.tp3.basisEn),
    tpNote,
  ]
    .filter(Boolean)
    .join('\n');

  const profitSummary = detail.outcome?.profit
    ? useMr
      ? detail.outcome.profit.summaryMr
      : detail.outcome.profit.summaryEn
    : undefined;

  return (
    <div className="fusion-study-detail-grid">
      <DetailBlock title={tr('studyWhyEntry')} text={entry} />
      <DetailBlock title={tr('studyWhySl')} text={sl} />
      <DetailBlock title={tr('studyTpBasis')} text={tpLines || undefined} />
      <DetailBlock
        title={tr('studyOutcome')}
        text={outcome}
        badges={hits.length ? hits.join(' · ') : tr('studyNoHit')}
      />
      {profitSummary && <DetailBlock title={tr('studyProfitTitle')} text={profitSummary} />}
    </div>
  );
}

function DetailBlock({ title, text, badges }: { title: string; text?: string; badges?: string }) {
  if (!text && !badges) return null;
  return (
    <div className="fusion-study-block">
      <div className="fusion-study-block-label">{title}</div>
      {badges && <p className="fusion-study-outcome-badges">{badges}</p>}
      {text && <p className="fusion-study-block-text">{text}</p>}
    </div>
  );
}