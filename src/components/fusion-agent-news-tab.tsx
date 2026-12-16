'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { fusionAgentApi, type FusionCalendarEvent, type FusionNewsItem } from '@/lib/fusion-agent-fetch';
import { FusionAgentNewsCard } from './fusion-agent-news-card';
import { FusionAgentCalendarSection } from './fusion-agent-calendar-section';
import { FusionIntelCautionPanel } from './fusion-intel-caution-panel';
import { useFusionLocale } from './fusion-agent-locale';
import { filterEnabledSymbols, useSymbolAccess } from '@/lib/symbols';

export function FusionAgentNewsTab({ onMessage }: { onMessage: (m: string) => void }) {
  const { tr } = useFusionLocale();
  const [filter, setFilter] = useState<'ALL' | 'XAUUSD' | 'BTCUSD'>('ALL');
  const symbolAccess = useSymbolAccess();
  const shownSymbols = filterEnabledSymbols(['XAUUSD', 'BTCUSD'] as const, symbolAccess);
  const cautionSymbol = filter !== 'ALL' && shownSymbols.includes(filter) ? filter : shownSymbols[0];
  const [news, setNews] = useState<FusionNewsItem[]>([]);
  const [calendar, setCalendar] = useState<FusionCalendarEvent[]>([]);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    const [n, c] = await Promise.all([fusionAgentApi.news(filter), fusionAgentApi.calendar()]);
    setNews(n);
    setCalendar(c);
  }, [filter]);

  useEffect(() => {
    void load().catch((e) => onMessage(String(e)));
  }, [load, onMessage]);

  const syncCalendar = () => {
    setBusy('cal');
    void fusionAgentApi
      .syncCalendar()
      .then((r) => {
        onMessage(`sync ${r.synced}`);
        return load();
      })
      .catch((e) => onMessage(String(e)))
      .finally(() => setBusy(''));
  };

  return (
    <div className="fusion-news-suite">
      {cautionSymbol ? <FusionIntelCautionPanel symbol={cautionSymbol} onError={onMessage} /> : null}
      <p className="fusion-impact-legend-oneline section-panel">
        <span className="fusion-impact-legend-label">{tr('whatHereNews')}</span>
        <strong>{tr('impactHigh')}</strong>
        {tr('flowNewsLegendHighShort')}
        <span className="fusion-impact-sep">·</span>
        <strong>{tr('impactMed')}</strong>
        {tr('flowNewsLegendMedShort')}
        <span className="fusion-impact-sep">·</span>
        <strong>{tr('impactLow')}</strong>
        {tr('flowNewsLegendLowShort')}
      </p>

      <div className="fusion-news-two-col">
        <section className="fusion-news-col fusion-news-col-feed" aria-label={tr('newsHeadlines')}>
          <div className="fusion-news-feed-dock">
            <header className="fusion-news-feed-head">
              <h3 className="fusion-section-title">{tr('newsHeadlines')}</h3>
              <div className="fusion-news-toolbar fusion-news-toolbar-inline">
                <div className="fusion-segmented" role="tablist">
                  {(
                    [
                      ['ALL', tr('filterAll')],
                      ['XAUUSD', '🥇 XAU'],
                      ['BTCUSD', '₿ BTC'],
                    ] as const
                  ).filter(([key]) => key === 'ALL' || (shownSymbols as readonly string[]).includes(key)).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={filter === key}
                      className={filter === key ? 'fusion-segmented-btn active' : 'fusion-segmented-btn'}
                      onClick={() => setFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="submit-button compact-submit"
                  disabled={!!busy}
                  onClick={() => {
                    setBusy('poll');
                    void fusionAgentApi
                      .pollNews()
                      .then((r) => {
                        onMessage(`+${r.ingested} / alerts ${r.alerted}`);
                        return load();
                      })
                      .catch((e) => onMessage(String(e)))
                      .finally(() => setBusy(''));
                  }}
                >
                  {busy === 'poll' ? <Loader2 className="spin" size={16} /> : <RefreshCw size={16} />}
                  {tr('refreshNews')}
                </button>
              </div>
            </header>

            <div className="fusion-news-headlines-panel">
              {news.length === 0 ? (
                <p className="fusion-cal-empty">{tr('noNews')}</p>
              ) : (
                <ul className="fusion-news-list-premium fusion-news-list-dense">
                  {news.map((item, i) => (
                    <li key={item._id ?? `${item.title}-${i}`}>
                      <FusionAgentNewsCard item={item} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        <aside className="fusion-news-col fusion-news-col-cal" aria-label={tr('sectionCalendar')}>
          {calendar.length === 0 ? (
            <div className="fusion-cal-dock fusion-cal-dock-empty">
              <p className="fusion-muted">{tr('noCalendar')}</p>
              <button type="button" className="fusion-cal-chip sync" disabled={busy === 'cal'} onClick={syncCalendar}>
                {busy === 'cal' ? tr('syncing') : tr('syncCalendar')}
              </button>
            </div>
          ) : (
            <FusionAgentCalendarSection events={calendar} onSync={syncCalendar} syncing={busy === 'cal'} />
          )}
        </aside>
      </div>
    </div>
  );
}