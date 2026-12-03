'use client';

import type { FusionNewsItem } from '@/lib/fusion-agent-fetch';
import { fusionSymbolEmoji } from '@/lib/fusion-agent-format';
import { useFusionLocale } from './fusion-agent-locale';
import { fusionPreferLocal } from '@/lib/fusion-agent-i18n';

function impactClass(impact: string): 'high' | 'medium' | 'low' {
  const i = impact.toLowerCase();
  if (i === 'high') return 'high';
  if (i === 'medium') return 'medium';
  return 'low';
}

function sentimentTone(v: number): 'pos' | 'neg' | 'neutral' {
  if (v >= 12) return 'pos';
  if (v <= -12) return 'neg';
  return 'neutral';
}

export function FusionAgentNewsCard({ item }: { item: FusionNewsItem }) {
  const { tr, locale } = useFusionLocale();
  const impact = impactClass(item.impact || 'low');
  const impactLabel =
    impact === 'high' ? tr('impactHigh') : impact === 'medium' ? tr('impactMed') : tr('impactLow');
  const score = Math.max(0, Math.min(100, item.impactScore ?? 0));

  return (
    <article className={`fusion-news-card-premium impact-${impact}`}>
      <div className="fusion-news-accent" aria-hidden />
      <header className="fusion-news-premium-head">
        <div className="fusion-impact-meter" aria-label={`Impact ${score}`}>
          <svg viewBox="0 0 36 36" className="fusion-impact-ring">
            <path
              className="fusion-impact-ring-bg"
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
            />
            <path
              className={`fusion-impact-ring-fill ${impact}`}
              strokeDasharray={`${score}, 100`}
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
            />
          </svg>
          <span className="fusion-impact-score-num">{score}</span>
        </div>
        <div className="fusion-news-head-meta">
          {item.isNew && <span className="fusion-news-pill new">{tr('badgeNew')}</span>}
          <span className={`fusion-news-pill impact ${impact}`}>
            {impactLabel} · {item.impactScore}/100
          </span>
          {item.minutesAgo != null && <time className="fusion-news-time">{item.minutesAgo}m ago</time>}
          {item.alertSentAt && <span className="fusion-news-pill telegram">Telegram ✓</span>}
        </div>
      </header>
      <h3 className="fusion-news-premium-title">
        {item.url ? (
          <a href={item.url} target="_blank" rel="noreferrer">
            {item.title}
          </a>
        ) : (
          item.title
        )}
      </h3>
      {item.source && <p className="fusion-news-source">{item.source}</p>}
      {(item.impactNoteEn || item.impactNoteMr) && (
        <p className="fusion-news-note">
          {fusionPreferLocal(locale, item.impactNoteMr, item.impactNoteEn)}
        </p>
      )}
      <footer className="fusion-news-foot">
        <div className="fusion-symbol-chips">
          {item.symbols?.map((sym) => (
            <span key={sym} className="fusion-symbol-chip">
              {fusionSymbolEmoji(sym)} {sym}
            </span>
          ))}
        </div>
        <span className={`fusion-sentiment-pill ${sentimentTone(item.sentiment)}`}>
          {tr('sentiment')}: {item.sentiment.toFixed(0)}
        </span>
      </footer>
    </article>
  );
}