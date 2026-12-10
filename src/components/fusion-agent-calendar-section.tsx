'use client';

import { useMemo, useState } from 'react';
import type { FusionCalendarEvent } from '@/lib/fusion-agent-fetch';
import type { FusionI18nKey } from '@/lib/fusion-agent-i18n';
import { useFusionLocale } from './fusion-agent-locale';

function impactClass(impact: string): 'high' | 'medium' | 'low' {
  const i = impact.toLowerCase();
  if (i === 'high') return 'high';
  if (i === 'medium') return 'medium';
  return 'low';
}

function impactLabel(impact: string, tr: (key: FusionI18nKey) => string): string {
  const c = impactClass(impact);
  if (c === 'high') return tr('impactHigh');
  if (c === 'medium') return tr('impactMed');
  return tr('impactLow');
}

function istDateKey(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function istTimeShort(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function istDayHeading(iso: string, tr: (key: FusionI18nKey) => string): string {
  const key = istDateKey(iso);
  const today = istDateKey(new Date().toISOString());
  const tomorrow = istDateKey(new Date(Date.now() + 86400_000).toISOString());
  if (key === today) return tr('calToday');
  if (key === tomorrow) return tr('calTomorrow');
  return new Date(iso).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function minutesUntil(iso: string): number | null {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  const m = Math.round((t - Date.now()) / 60_000);
  return m >= 0 && m < 24 * 60 ? m : null;
}

function formatCountdown(mins: number, tr: (key: FusionI18nKey) => string): string {
  if (mins < 60) return `${tr('calStartsIn')} ${mins}m`;
  const h = Math.floor(mins / 60);
  const r = mins % 60;
  return r > 0 ? `${tr('calStartsIn')} ${h}h ${r}m` : `${tr('calStartsIn')} ${h}h`;
}

export function FusionAgentCalendarSection({
  events,
  onSync,
  syncing,
}: {
  events: FusionCalendarEvent[];
  onSync: () => void;
  syncing: boolean;
}) {
  const { tr } = useFusionLocale();
  const [highMediumOnly, setHighMediumOnly] = useState(false);

  const sorted = useMemo(() => {
    let list = [...events].sort((a, b) => new Date(a.eventAt).getTime() - new Date(b.eventAt).getTime());
    const now = Date.now() - 30 * 60_000;
    list = list.filter((ev) => new Date(ev.eventAt).getTime() >= now);
    if (highMediumOnly) {
      list = list.filter((ev) => {
        const c = ev.impact.toLowerCase();
        return c === 'high' || c === 'medium';
      });
    }
    return list.slice(0, 48);
  }, [events, highMediumOnly]);

  const groups = useMemo(() => {
    const map = new Map<string, FusionCalendarEvent[]>();
    for (const ev of sorted) {
      const key = istDateKey(ev.eventAt);
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, rows]) => ({
        key,
        label: istDayHeading(rows[0]!.eventAt, tr),
        rows,
      }));
  }, [sorted, tr]);

  const nextEvent = sorted[0];
  const nextMin = nextEvent ? minutesUntil(nextEvent.eventAt) : null;

  if (!events.length) return null;

  return (
    <section className="fusion-cal-dock" aria-label={tr('sectionCalendar')}>
      <header className="fusion-cal-dock-head">
        <div className="fusion-cal-dock-title">
          <span className="fusion-cal-dock-icon" aria-hidden>
            📅
          </span>
          <div className="fusion-cal-dock-title-copy">
            <strong>{tr('sectionCalendar')}</strong>
            <p className="fusion-cal-subtitle">{tr('calSubtitle')}</p>
            {nextMin != null && nextEvent && (
              <span className="fusion-cal-next">
                {tr('calNextIn')}{' '}
                <strong>
                  {nextMin < 60 ? `${nextMin}m` : `${Math.round(nextMin / 60)}h`}
                </strong>
                <span className="fusion-cal-next-sep"> · </span>
                <span className="fusion-cal-next-name">{nextEvent.title}</span>
              </span>
            )}
          </div>
        </div>
        <div className="fusion-cal-dock-actions">
          <button
            type="button"
            className={highMediumOnly ? 'fusion-cal-chip active' : 'fusion-cal-chip'}
            onClick={() => setHighMediumOnly((v) => !v)}
            title={tr('calHighMedOnly')}
          >
            {tr('calHighMedOnly')}
          </button>
          <button type="button" className="fusion-cal-chip sync" disabled={syncing} onClick={onSync}>
            {syncing ? tr('syncing') : tr('syncCalendar')}
          </button>
        </div>
      </header>

      <div className="fusion-cal-legend" role="note">
        <span className="fusion-cal-legend-item">
          <span className="fusion-cal-legend-dot impact-high" aria-hidden />
          {tr('impactHigh')}
        </span>
        <span className="fusion-cal-legend-item">
          <span className="fusion-cal-legend-dot impact-medium" aria-hidden />
          {tr('impactMed')}
        </span>
        <span className="fusion-cal-legend-item">
          <span className="fusion-cal-legend-dot impact-low" aria-hidden />
          {tr('impactLow')}
        </span>
        <span className="fusion-cal-legend-sep">·</span>
        <span className="fusion-cal-legend-meta">{tr('calForecast')}</span>
        <span className="fusion-cal-legend-meta">{tr('calPrevious')}</span>
      </div>

      {sorted.length === 0 ? (
        <p className="fusion-cal-empty">{tr('calNoUpcoming')}</p>
      ) : (
        <div className="fusion-cal-scroll-panel">
          {groups.map((day) => (
            <div key={day.key} className="fusion-cal-day-block">
              <h4 className="fusion-cal-day-label">{day.label}</h4>
              <ul className="fusion-cal-timeline">
                {day.rows.map((ev, i) => {
                  const impact = impactClass(ev.impact);
                  const mins = minutesUntil(ev.eventAt);
                  const showCountdown = mins != null && mins < 24 * 60;
                  return (
                    <li key={`${ev.eventAt}-${ev.title}-${i}`} className={`fusion-cal-card impact-${impact}`}>
                      <div className="fusion-cal-card-top">
                        <time className="fusion-cal-card-time" dateTime={ev.eventAt}>
                          {istTimeShort(ev.eventAt)}
                          <span className="fusion-cal-card-time-ist">IST</span>
                        </time>
                        <span className={`fusion-cal-impact-pill impact-${impact}`}>{impactLabel(ev.impact, tr)}</span>
                        {showCountdown ? (
                          <span className="fusion-cal-card-countdown">{formatCountdown(mins, tr)}</span>
                        ) : null}
                      </div>
                      <div className="fusion-cal-card-main">
                        <span className="fusion-cal-ccy-pill">{ev.country}</span>
                        <p className="fusion-cal-card-title">{ev.title}</p>
                      </div>
                      {(ev.forecast || ev.previous) && (
                        <dl className="fusion-cal-card-figures">
                          <div>
                            <dt>{tr('calForecast')}</dt>
                            <dd>{ev.forecast?.trim() || '—'}</dd>
                          </div>
                          <div>
                            <dt>{tr('calPrevious')}</dt>
                            <dd>{ev.previous?.trim() || '—'}</dd>
                          </div>
                        </dl>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}