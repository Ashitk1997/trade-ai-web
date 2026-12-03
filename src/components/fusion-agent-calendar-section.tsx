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

  const nextMin = sorted[0] ? minutesUntil(sorted[0].eventAt) : null;

  if (!events.length) return null;

  return (
    <section className="fusion-cal-dock" aria-label={tr('sectionCalendar')}>
      <header className="fusion-cal-dock-head">
        <div className="fusion-cal-dock-title">
          <span className="fusion-cal-dock-icon" aria-hidden>
            📅
          </span>
          <div>
            <strong>{tr('sectionCalendar')}</strong>
            {nextMin != null && (
              <span className="fusion-cal-next">
                {tr('calNextIn')} {nextMin < 60 ? `${nextMin}m` : `${Math.round(nextMin / 60)}h`}
              </span>
            )}
          </div>
        </div>
        <div className="fusion-cal-dock-actions">
          <button
            type="button"
            className={highMediumOnly ? 'fusion-cal-chip active' : 'fusion-cal-chip'}
            onClick={() => setHighMediumOnly((v) => !v)}
          >
            {tr('calHighMedOnly')}
          </button>
          <button type="button" className="fusion-cal-chip sync" disabled={syncing} onClick={onSync}>
            {syncing ? tr('syncing') : tr('syncCalendar')}
          </button>
        </div>
      </header>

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
                  return (
                    <li key={`${ev.eventAt}-${ev.title}-${i}`} className={`fusion-cal-row impact-${impact}`}>
                      <time className="fusion-cal-row-time" dateTime={ev.eventAt}>
                        {istTimeShort(ev.eventAt)}
                      </time>
                      <span className={`fusion-cal-impact-dot impact-${impact}`} title={ev.impact} aria-hidden />
                      <span className="fusion-cal-row-ccy">{ev.country}</span>
                      <span className="fusion-cal-row-title" title={ev.title}>
                        {ev.title}
                      </span>
                      {(ev.forecast || ev.previous) && (
                        <span className="fusion-cal-row-data">
                          {ev.forecast ? `F ${ev.forecast}` : null}
                          {ev.forecast && ev.previous ? ' · ' : null}
                          {ev.previous ? `P ${ev.previous}` : null}
                        </span>
                      )}
                      {mins != null && mins < 180 ? (
                        <span className="fusion-cal-row-soon">{mins}m</span>
                      ) : null}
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