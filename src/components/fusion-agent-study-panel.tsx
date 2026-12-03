'use client';

import { Loader2 } from 'lucide-react';
import type { FusionJournalStudy } from '@/lib/fusion-agent-fetch';
import { formatFusionPrice, fusionSymbolEmoji } from '@/lib/fusion-agent-format';
import { FusionAgentStudyDetail } from './fusion-agent-study-detail';
import { useFusionLocale } from './fusion-agent-locale';
import { fusionStudyReason } from '@/lib/fusion-agent-i18n';

export function FusionAgentStudyPanel({
  result,
  busy,
  onClose,
  onReStudy,
}: {
  result: FusionJournalStudy;
  busy: boolean;
  onClose: () => void;
  onReStudy: () => void;
}) {
  const { tr, locale } = useFusionLocale();
  const a = result.analysis;
  const strat = a.featuresSummary?.strategy_name ?? a.strategyTags?.[0];
  const conf = a.featuresSummary?.confidence;
  const main = fusionStudyReason(locale, a) ?? '';
  const side = result.entry.side.toUpperCase();
  const sideClass = side === 'BUY' ? 'buy' : side === 'SELL' ? 'sell' : 'wait';
  const studyDetail = a.featuresSummary?.studyDetail;

  return (
    <article className={`fusion-study-panel-premium ${sideClass}`}>
      <div className="fusion-study-shine" aria-hidden />
      <header className="fusion-study-head">
        <div className="fusion-study-title-block">
          <span className="fusion-study-symbol-icon">{fusionSymbolEmoji(result.entry.symbol)}</span>
          <div>
            <h3 className="fusion-study-result-title">
              {tr('studyResult')} — {result.entry.symbol}
            </h3>
            <time className="fusion-study-call-time">
              {new Date(result.entry.callAt).toLocaleString('en-IN', {
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
              })}
            </time>
          </div>
        </div>
        <div className="fusion-study-head-actions">
          {result.meta?.cached && <span className="fusion-study-pill">{tr('studySaved')}</span>}
          <button type="button" className="connect-button" disabled={busy} onClick={onReStudy}>
            {busy ? <Loader2 className="spin" size={14} /> : null}
            {busy ? tr('studying') : tr('studyAgain')}
          </button>
          <button type="button" className="connect-button" disabled={busy} onClick={onClose}>
            {tr('close')}
          </button>
        </div>
      </header>

      {(locale === 'mr' || locale === 'hi') && result.meta?.message_mr && (
        <p className="fusion-hint-mr">{result.meta.message_mr}</p>
      )}
      {locale === 'en' && result.meta?.message_en && <p className="fusion-study-meta">{result.meta.message_en}</p>}

      <span className={`fusion-side-pill ${sideClass}`}>{side}</span>

      <StudyLevels entry={result.entry} />

      <div className="fusion-study-stats">
        <span>
          {tr('candlesUsed')}: <strong>{result.meta?.candlesUsed ?? a.featuresSummary?.candleCount ?? 0}</strong>
          {result.meta?.timeframeUsed && (
            <>
              {' '}
              · TF <strong>{result.meta.timeframeUsed}</strong>
            </>
          )}
        </span>
        {result.meta?.multiTfCounts && Object.keys(result.meta.multiTfCounts).length > 0 && (
          <span className="fusion-study-tf-counts">
            {Object.entries(result.meta.multiTfCounts)
              .map(([tf, n]) => `${tf}:${n}`)
              .join(' · ')}
          </span>
        )}
        {strat && (
          <span>
            {tr('closestStrategy')}: <strong>{strat}</strong>
            {conf ? ` (${conf})` : ''}
          </span>
        )}
      </div>

      {a.strategyTags?.length ? (
        <div className="fusion-study-tags">
          {a.strategyTags.map((tag) => (
            <span key={tag} className="fusion-study-tag">
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      {studyDetail && <FusionAgentStudyDetail detail={studyDetail} />}

      {main && (
        <div className="fusion-study-block highlight">
          <div className="fusion-study-block-label">{tr('explainGemini')}</div>
          <p className="fusion-study-narrative">{main}</p>
        </div>
      )}
    </article>
  );
}

function StudyLevels({ entry }: { entry: FusionJournalStudy['entry'] }) {
  return (
    <div className="fusion-levels-grid fusion-study-levels">
      <LevelBox label="Entry" value={formatFusionPrice(entry.symbol, entry.entry)} kind="entry" />
      <LevelBox label="SL" value={formatFusionPrice(entry.symbol, entry.sl)} kind="sl" />
      <LevelBox label="TP①" value={formatFusionPrice(entry.symbol, entry.tp1)} kind="tp" />
      <LevelBox label="TP②" value={formatFusionPrice(entry.symbol, entry.tp2)} kind="tp" />
      <LevelBox label="TP③" value={formatFusionPrice(entry.symbol, entry.tp3)} kind="tp" />
    </div>
  );
}

function LevelBox({
  label,
  value,
  kind,
}: {
  label: string;
  value: string;
  kind: 'entry' | 'sl' | 'tp';
}) {
  return (
    <div className={`fusion-level-box ${kind}`}>
      <span className="fusion-level-label">{label}</span>
      <span className="fusion-level-value">{value}</span>
    </div>
  );
}