'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, Bell, CalendarDays, CalendarRange, Clock, Download, FlaskConical, Gauge, RefreshCw, Send, ShieldAlert, ShieldCheck,
  SlidersHorizontal, Timer, X,
} from 'lucide-react';
import { TelegramOnly } from '@/components/telegram-only';
import { parseGroupList, tgFetchJson } from '@/lib/telegram-group-signals-fetch';

type CalendarItem = {
  eventId: string;
  event: string;
  currency: string;
  country?: string;
  dateUtc?: string;
  dateLocal: string;
  timeLocal: string;
  importance: 'HIGH' | 'MEDIUM' | 'LOW';
  forecast: string | null;
  previous: string | null;
  actual: string | null;
  status: string;
};

type RiskStatus = {
  status: 'TRADING_ALLOWED' | 'NEWS_WARNING' | 'TRADING_BLOCKED';
  reason: string;
  blockingEvent?: string;
  windowEndsAt?: string;
  nextHighImpactEvent?: { event: string; dateUtc: string; importance: string } | null;
  filterEnabled?: boolean;
  tradeFilterEnforced?: boolean;
  staleCalendar?: boolean;
};

type ProviderStatus = {
  configured: boolean;
  provider: string;
  lastSuccessAt: string | null;
  stale: boolean;
  staleByAge?: boolean;
  eventsInDb?: number;
  lastError: string | null;
};

type RiskWindow = { beforeMinutes: number; afterMinutes: number; enabled: boolean };

type RiskSettings = {
  filterEnabled: boolean;
  blockManualDuringNews: boolean;
  stalePolicy: 'block' | 'warn' | 'allow';
  manualOverrideActive: boolean;
  windows: Record<string, RiskWindow>;
  spreadCheckEnabled?: boolean;
  maxSpreadPrice?: number;
  newsTelegramAlerts?: boolean;
  telegramChatId?: string;
  volatilityCheckEnabled?: boolean;
  maxVolatilityRangeRatio?: number;
};

type PlatformNewsConfig = {
  defaultMaxSpreadPrice: number;
  defaultMaxVolatilityRangeRatio: number;
  defaultRiskWindows: Record<string, RiskWindow>;
  syncLookbackDays: number;
  syncLookaheadDays: number;
  backtestDefaultDays: number;
  filterCountries: string[];
  filterCurrencies: string[];
  blockLowImpactInDefaultWindow: boolean;
};

type BacktestSummary = {
  totalSnapshots: number;
  byEventType: Array<{
    eventTypeKey: string;
    samples: number;
    avgMaxFavorableMove: number;
    avgMaxAdverseMove: number;
    bullishRate: number;
    bearishRate: number;
  }>;
  snapshots: Array<Record<string, unknown>>;
};

type ImpactItem = {
  eventId: string;
  eventName?: string;
  goldDirection: string;
  impactStrength: string;
  impactScore: number;
  dataCompleteness: number;
  fundamentalAnalysis: string;
  marketConfirmation: string;
  technicalConfirmation: string;
  analyzedAt: string;
};

export function EconomicNewsPanel({ isAdmin = false }: { isAdmin?: boolean }) {
  const [tab, setTab] = useState<'today' | 'upcoming' | 'impact' | 'backtest'>('today');
  const [backtest, setBacktest] = useState<BacktestSummary | null>(null);
  const [items, setItems] = useState<CalendarItem[]>([]);
  const [impacts, setImpacts] = useState<ImpactItem[]>([]);
  const [impactDetail, setImpactDetail] = useState<ImpactItem | null>(null);
  const [risk, setRisk] = useState<RiskStatus | null>(null);
  const [provider, setProvider] = useState<ProviderStatus | null>(null);
  const [settings, setSettings] = useState<RiskSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [platform, setPlatform] = useState<PlatformNewsConfig | null>(null);
  const [showAdmin, setShowAdmin] = useState(false);
  const [telegramGroups, setTelegramGroups] = useState<{ chatId: string; title: string }[]>([]);
  const [groupsHint, setGroupsHint] = useState('');

  const loadTelegramGroups = useCallback(async () => {
    const { ok, payload } = await tgFetchJson('groups');
    if (!ok) {
      setGroupsHint('Connect Telegram under Group signals to load your groups.');
      return;
    }
    const rows = parseGroupList(payload).map((row) => ({
      chatId: row.chatId,
      title: row.title,
    }));
    setTelegramGroups(rows);
    setGroupsHint(
      rows.length === 0 ? 'No groups yet — open Telegram auto trade and tap Sync groups.' : '',
    );
  }, []);

  const telegramGroupOptions = useMemo(() => {
    const rows = [...telegramGroups];
    const saved = settings?.telegramChatId?.trim();
    if (saved && !rows.some((row) => row.chatId === saved)) {
      rows.unshift({ chatId: saved, title: `Saved (${saved})` });
    }
    return rows;
  }, [settings?.telegramChatId, telegramGroups]);

  const load = useCallback(async () => {
    setBusy(true);
    setMessage('');
    try {
      const primaryPath =
        tab === 'today'
          ? '/api/news/calendar/today'
          : tab === 'upcoming'
            ? '/api/news/calendar/upcoming?days=7'
            : tab === 'impact'
              ? '/api/news/impact/latest?limit=25'
              : `/api/news/backtest/summary?days=${platform?.backtestDefaultDays ?? 90}`;

      const [primaryRes, riskRes, provRes, settingsRes, platformRes] = await Promise.all([
        fetch(primaryPath, { cache: 'no-store' }),
        fetch('/api/news/risk/status', { cache: 'no-store' }),
        fetch('/api/news/provider/status', { cache: 'no-store' }),
        fetch('/api/news/risk/settings', { cache: 'no-store' }),
        fetch('/api/news/config', { cache: 'no-store' }),
      ]);
      const first = await primaryRes.json().catch(() => ({}));
      if (tab === 'impact') {
        setImpacts(Array.isArray(first.items) ? first.items : []);
        setItems([]);
        setBacktest(null);
      } else if (tab === 'backtest') {
        setBacktest(first as BacktestSummary);
        setItems([]);
        setImpacts([]);
      } else {
        setItems(Array.isArray(first.items) ? first.items : []);
        setImpacts([]);
        setBacktest(null);
      }
      setRisk(riskRes.ok ? await riskRes.json() : null);
      setProvider(provRes.ok ? await provRes.json() : null);
      setSettings(settingsRes.ok ? await settingsRes.json() : null);
      if (platformRes.ok) setPlatform((await platformRes.json()) as PlatformNewsConfig);
    } catch {
      setMessage('Could not load economic news.');
    } finally {
      setBusy(false);
    }
  }, [tab, platform?.backtestDefaultDays]);

  useEffect(() => {
    void load();
    void loadTelegramGroups();
    const t = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(t);
  }, [load, loadTelegramGroups]);

  const riskClass = useMemo(() => {
    if (!risk) return 'allowed';
    if (risk.status === 'TRADING_BLOCKED') return 'blocked';
    if (risk.status === 'NEWS_WARNING') return 'warn';
    return 'allowed';
  }, [risk]);

  async function saveSettings(patch: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch('/api/news/risk/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        setMessage('Could not save news settings.');
        return;
      }
      setSettings(await res.json());
      await load();
    } finally {
      setBusy(false);
    }
  }

  function enableOverrideOneHour() {
    const until = new Date(Date.now() + 60 * 60_000).toISOString();
    void saveSettings({ manualOverrideActive: true, manualOverrideUntil: until });
  }

  async function testNewsTelegram() {
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch('/api/news/telegram/test', { method: 'POST' });
      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
        deliveryChatId?: string;
      } | null;
      if (!res.ok) {
        setMessage(body?.message ?? 'Telegram test failed.');
        return;
      }
      if (body?.ok) {
        setMessage(
          `Test news alert sent to Telegram group${body.deliveryChatId ? ` (${body.deliveryChatId})` : ''}.`,
        );
      } else {
        setMessage(body?.message ?? 'Telegram test did not send.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function syncCalendarNow() {
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch('/api/news/provider/sync', { method: 'POST' });
      const body = (await res.json().catch(() => null)) as { upserted?: number; error?: string; message?: string } | null;
      if (!res.ok) {
        setMessage(body?.message ?? body?.error ?? 'Calendar sync failed.');
        return;
      }
      if (body?.error) {
        setMessage(body.error);
      } else {
        setMessage(`Calendar sync finished — ${body?.upserted ?? 0} events updated.`);
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function resetRiskToPlatform() {
    setBusy(true);
    try {
      const res = await fetch('/api/news/risk/settings/reset-defaults', { method: 'POST' });
      if (!res.ok) {
        setMessage('Could not reset risk windows.');
        return;
      }
      setSettings(await res.json());
      await load();
    } finally {
      setBusy(false);
    }
  }

  function patchWindow(key: string, patch: Partial<RiskWindow>) {
    if (!settings?.windows) return;
    const next = {
      ...settings.windows,
      [key]: { ...settings.windows[key], ...patch },
    };
    setSettings({ ...settings, windows: next });
  }

  async function saveWindows() {
    if (!settings?.windows) return;
    await saveSettings({ windows: settings.windows });
  }

  async function savePlatformConfig(patch: Record<string, unknown>) {
    if (!isAdmin) return;
    setBusy(true);
    try {
      const res = await fetch('/api/news/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        setMessage(res.status === 403 ? 'Admin access required for platform news config.' : 'Could not save platform config.');
        return;
      }
      setPlatform((await res.json()) as PlatformNewsConfig);
      setMessage('Platform news settings saved.');
    } finally {
      setBusy(false);
    }
  }

  const spreadDefault = platform?.defaultMaxSpreadPrice ?? 0.85;
  const volDefault = platform?.defaultMaxVolatilityRangeRatio ?? 2.5;
  const windowRows = settings?.windows ? Object.entries(settings.windows) : [];

  function exportBacktestCsv() {
    if (!backtest?.snapshots?.length) return;
    const headers = [
      'eventId',
      'eventName',
      'eventTimestampUtc',
      'actual',
      'forecast',
      'goldDirection',
      'impactScore',
      'mfe',
      'mae',
      'xauBefore',
      'xau5m',
      'xau15m',
      'xau30m',
    ];
    const lines = backtest.snapshots.map((row) =>
      [
        row.eventId,
        row.eventName,
        row.eventTimestampUtc,
        row.actualAtRelease,
        row.forecastAtRelease,
        row.goldDirection,
        row.impactScore,
        row.maxFavorableMove,
        row.maxAdverseMove,
        row.xauPriceBeforeRelease,
        row.xauPriceAfter5m,
        row.xauPriceAfter15m,
        row.xauPriceAfter30m,
      ]
        .map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = [headers.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'news-reaction-backtest.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function openImpact(eventId: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/news/impact/${encodeURIComponent(eventId)}`, { cache: 'no-store' });
      if (res.ok) setImpactDetail(await res.json());
    } finally {
      setBusy(false);
    }
  }

  const riskTitle = risk?.status === 'TRADING_BLOCKED'
    ? 'Auto trading paused for news'
    : risk?.status === 'NEWS_WARNING'
      ? 'High-impact news is close'
      : 'Clear to trade';
  const providerState = provider
    ? provider.configured ? (provider.stale ? 'Stale' : provider.staleByAge ? 'Cached' : 'Synced') : 'Not configured'
    : '—';
  const calendarTab = tab === 'today' || tab === 'upcoming';
  const counts = {
    high: items.filter((row) => row.importance === 'HIGH').length,
    medium: items.filter((row) => row.importance === 'MEDIUM').length,
    released: items.filter((row) => row.actual !== null && row.actual !== '').length,
  };
  // The next event that has not been released yet gets a highlight and a countdown.
  const nextEventId = items.find((row) => !row.actual && eventTime(row) > Date.now())?.eventId;
  const days = groupByDay(items);
  const tabs = [
    { id: 'today' as const, label: 'Today', icon: CalendarDays },
    { id: 'upcoming' as const, label: 'Next 7 days', icon: CalendarRange },
    { id: 'impact' as const, label: 'Impact analysis', icon: Activity },
    { id: 'backtest' as const, label: 'Reaction backtest', icon: FlaskConical },
  ];
  const tabCount = tab === 'impact' ? impacts.length : tab === 'backtest' ? backtest?.totalSnapshots ?? 0 : items.length;

  return (
    <div className="nw-page">
      <section className={`nw-hero nw-hero-${riskClass}`}>
        <div className="nw-hero-main">
          <div className="nw-hero-icon">
            {risk?.status === 'TRADING_ALLOWED' || !risk ? <ShieldCheck size={26} /> : <ShieldAlert size={26} />}
          </div>
          <div className="nw-hero-text">
            <span className="nw-eyebrow">News risk · gold auto trade</span>
            <h2>{risk ? riskTitle : 'Checking news risk…'}</h2>
            <p>{risk?.reason ?? 'Loading the economic calendar.'}</p>
            <div className="nw-chips">
              <span className={`nw-chip ${settings?.filterEnabled ? 'nw-chip-on' : ''}`}>
                <Gauge size={12} /> Filter {settings?.filterEnabled ? 'on' : 'off'}
              </span>
              <span className={`nw-chip ${provider?.configured && !provider.stale ? 'nw-chip-on' : 'nw-chip-warn'}`}>
                <RefreshCw size={12} /> Calendar {providerState.toLowerCase()}
                {typeof provider?.eventsInDb === 'number' ? ` · ${provider.eventsInDb} events` : ''}
              </span>
              {risk?.blockingEvent ? <span className="nw-chip nw-chip-bad">Event: {risk.blockingEvent}</span> : null}
              {risk?.tradeFilterEnforced === false ? <span className="nw-chip nw-chip-warn">Orders not filtered (API setting)</span> : null}
            </div>
            {provider?.lastError ? <small className="nw-error-line">{provider.lastError}</small> : null}
          </div>
        </div>
        <div className="nw-hero-side">
          {risk?.nextHighImpactEvent ? (
            <div className="nw-next">
              <span className="nw-eyebrow"><Timer size={12} /> Next high impact</span>
              <strong>{risk.nextHighImpactEvent.event}</strong>
              <span className="nw-next-time">{istDateTime(risk.nextHighImpactEvent.dateUtc)}</span>
              <Countdown to={risk.nextHighImpactEvent.dateUtc} />
            </div>
          ) : (
            <div className="nw-next nw-next-empty">
              <span className="nw-eyebrow"><Timer size={12} /> Next high impact</span>
              <strong>Nothing scheduled</strong>
            </div>
          )}
          <div className="nw-hero-actions">
            <button type="button" className="nw-btn nw-btn-primary" onClick={() => void syncCalendarNow()} disabled={busy}>
              <RefreshCw size={14} className={busy ? 'spin' : undefined} /> Sync calendar
            </button>
            <button type="button" className="nw-btn" onClick={() => void load()} disabled={busy}>Refresh</button>
          </div>
        </div>
      </section>

      {calendarTab ? (
        <div className="nw-stats">
          <Stat label={tab === 'today' ? 'Events today' : 'Events · 7 days'} value={items.length} />
          <Stat label="High impact" value={counts.high} tone="high" />
          <Stat label="Medium impact" value={counts.medium} tone="medium" />
          <Stat label="Released" value={counts.released} />
        </div>
      ) : null}

      <div className="nw-layout">
        <div className="nw-main">
          <div className="nw-tabbar">
            <nav className="nw-tabs" role="tablist" aria-label="Economic news">
              {tabs.map(({ id, label, icon: Icon }) => (
                <button
                  key={id} type="button" role="tab" aria-selected={tab === id}
                  className={`nw-tab ${tab === id ? 'nw-tab-on' : ''}`} onClick={() => setTab(id)}
                >
                  <Icon size={14} /> {label}
                  {tab === id ? <span className="nw-tab-count">{tabCount}</span> : null}
                </button>
              ))}
            </nav>
            {tab === 'backtest' && backtest?.snapshots?.length ? (
              <button type="button" className="nw-btn" onClick={exportBacktestCsv}><Download size={14} /> Export CSV</button>
            ) : null}
          </div>

          {message && <p className="form-error">{message}</p>}

          {calendarTab ? (
            items.length === 0 ? (
              <div className="nw-empty">
                <CalendarDays size={28} />
                <strong>No events {tab === 'today' ? 'today' : 'in the next 7 days'}</strong>
                <span>The calendar syncs on its own. Press Sync calendar to fetch it now.</span>
              </div>
            ) : (
              <div className="nw-days">
                {days.map(([day, rows]) => (
                  <section key={day} className="nw-day">
                    <header className="nw-day-head">
                      <strong>{dayTitle(day)}</strong>
                      <span>{rows.length} event{rows.length === 1 ? '' : 's'}</span>
                    </header>
                    <ul className="nw-events">
                      {rows.map((row) => {
                        const released = Boolean(row.actual);
                        const next = row.eventId === nextEventId;
                        return (
                          <li
                            key={row.eventId}
                            className={`nw-event nw-impact-${row.importance.toLowerCase()} ${released ? 'nw-event-done' : ''} ${next ? 'nw-event-next' : ''}`}
                          >
                            <div className="nw-event-time">
                              <strong>{row.timeLocal}</strong>
                              <span>IST</span>
                            </div>
                            <div className="nw-event-body">
                              <div className="nw-event-title">
                                <span className="nw-ccy">{row.currency}</span>
                                <strong>{row.event}</strong>
                              </div>
                              <div className="nw-event-meta">
                                <span className={`nw-impact nw-impact-tag-${row.importance.toLowerCase()}`}>
                                  <i /><i /><i /> {row.importance}
                                </span>
                                {next && row.dateUtc ? <span className="nw-soon"><Clock size={11} /> <Countdown to={row.dateUtc} compact /></span> : null}
                                {released ? <span className="nw-status nw-status-done">Released</span> : <span className="nw-status">{row.status === 'UPCOMING' ? 'Upcoming' : row.status}</span>}
                              </div>
                            </div>
                            <dl className="nw-figures">
                              <div><dt>Forecast</dt><dd>{row.forecast ?? '—'}</dd></div>
                              <div><dt>Previous</dt><dd>{row.previous ?? '—'}</dd></div>
                              <div className={released ? 'nw-actual' : ''}><dt>Actual</dt><dd>{row.actual ?? '—'}</dd></div>
                            </dl>
                            <button type="button" className="nw-btn nw-btn-ghost" onClick={() => void openImpact(row.eventId)}>
                              Impact
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            )
          ) : null}

          {tab === 'impact' ? (
            impacts.length === 0 ? (
              <div className="nw-empty">
                <Activity size={28} />
                <strong>No impact analyses yet</strong>
                <span>Each release is read for gold once it is out.</span>
              </div>
            ) : (
              <div className="nw-impacts">
                {impacts.map((row) => (
                  <article key={row.eventId} className={`nw-impact-card nw-bias-${biasOf(row.goldDirection)}`}>
                    <header>
                      <strong>{row.eventName ?? row.eventId}</strong>
                      <span className="nw-bias">{row.goldDirection}</span>
                    </header>
                    <Meter label="Impact score" value={row.impactScore} suffix={`/100 · ${row.impactStrength}`} />
                    <Meter label="Data" value={row.dataCompleteness} suffix="%" />
                    <footer>
                      <span>{istDateTime(row.analyzedAt)}</span>
                      <button type="button" className="nw-btn nw-btn-ghost" onClick={() => void openImpact(row.eventId)}>Read analysis</button>
                    </footer>
                  </article>
                ))}
              </div>
            )
          ) : null}

          {tab === 'backtest' && backtest ? (
            <>
              {backtest.byEventType.length === 0 ? (
                <div className="nw-empty">
                  <FlaskConical size={28} />
                  <strong>No reaction data yet</strong>
                  <span>Needs released events and gold prices around them.</span>
                </div>
              ) : (
                <div className="nw-impacts">
                  {backtest.byEventType.map((row) => (
                    <article key={row.eventTypeKey} className="nw-impact-card">
                      <header>
                        <strong>{row.eventTypeKey}</strong>
                        <span className="nw-muted">{row.samples} sample{row.samples === 1 ? '' : 's'}</span>
                      </header>
                      <div className="nw-split" aria-label={`Bullish ${row.bullishRate}%, bearish ${row.bearishRate}%`}>
                        <span className="nw-split-bull" style={{ width: `${row.bullishRate}%` }} />
                        <span className="nw-split-bear" style={{ width: `${row.bearishRate}%` }} />
                      </div>
                      <div className="nw-split-legend">
                        <span className="nw-up">Bull {row.bullishRate}%</span>
                        <span className="nw-down">Bear {row.bearishRate}%</span>
                      </div>
                      <dl className="nw-figures nw-figures-2">
                        <div><dt>Avg best move</dt><dd>{row.avgMaxFavorableMove}</dd></div>
                        <div><dt>Avg worst move</dt><dd>{row.avgMaxAdverseMove}</dd></div>
                      </dl>
                    </article>
                  ))}
                </div>
              )}
              {backtest.snapshots.length ? (
                <section className="nw-table-card">
                  <table className="nw-table">
                    <thead>
                      <tr><th>Event</th><th>Time</th><th>Direction</th><th>Best</th><th>Worst</th><th>5m</th><th>15m</th></tr>
                    </thead>
                    <tbody>
                      {backtest.snapshots.map((row) => (
                        <tr key={String(row.eventId)}>
                          <td>{String(row.eventName ?? row.eventId)}</td>
                          <td>{row.eventTimestampUtc ? istDateTime(String(row.eventTimestampUtc)) : '—'}</td>
                          <td><span className={`nw-bias-text nw-bias-${biasOf(String(row.goldDirection ?? ''))}`}>{String(row.goldDirection ?? '—')}</span></td>
                          <td>{String(row.maxFavorableMove ?? '—')}</td>
                          <td>{String(row.maxAdverseMove ?? '—')}</td>
                          <td>{String(row.xauPriceAfter5m ?? '—')}</td>
                          <td>{String(row.xauPriceAfter15m ?? '—')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              ) : null}
            </>
          ) : null}
        </div>

        <aside className="nw-side">
          <section className="nw-card">
            <h3><ShieldCheck size={15} /> Risk filter</h3>
            <Toggle
              label="News risk filter" hint="Pauses new gold auto trades around high-impact news."
              checked={Boolean(settings?.filterEnabled)} disabled={busy || !settings}
              onChange={(on) => void saveSettings({ filterEnabled: on })}
            />
            <Toggle
              label="Block manual gold orders" hint="Also during the news window."
              checked={Boolean(settings?.blockManualDuringNews)} disabled={busy || !settings}
              onChange={(on) => void saveSettings({ blockManualDuringNews: on })}
            />
            <label className="nw-field">
              <span>When the calendar cannot sync</span>
              <select
                value={settings?.stalePolicy ?? 'block'}
                onChange={(e) => void saveSettings({ stalePolicy: e.target.value as RiskSettings['stalePolicy'] })}
                disabled={busy || !settings}
              >
                <option value="block">Pause auto trade</option>
                <option value="warn">Warn only</option>
                <option value="allow">Keep trading</option>
              </select>
            </label>
            <button type="button" className="nw-btn nw-btn-block" onClick={enableOverrideOneHour} disabled={busy}>
              <Timer size={14} /> Override for 1 hour
            </button>
          </section>

          <section className="nw-card">
            <h3><SlidersHorizontal size={15} /> Market checks</h3>
            <Toggle
              label="Spread check" hint="Skip a gold auto trade when the spread is too wide."
              checked={settings?.spreadCheckEnabled !== false} disabled={busy || !settings}
              onChange={(on) => void saveSettings({ spreadCheckEnabled: on })}
            />
            <label className="nw-field nw-field-row">
              <span>Max spread ($)</span>
              <input
                type="number" step="0.05" min="0.1" max="5"
                value={settings?.maxSpreadPrice ?? spreadDefault}
                onChange={(e) => void saveSettings({ maxSpreadPrice: Number(e.target.value) })}
                disabled={busy || !settings || settings.spreadCheckEnabled === false}
              />
            </label>
            <Toggle
              label="Volatility check" hint="Skip when candles are far bigger than usual."
              checked={settings?.volatilityCheckEnabled !== false} disabled={busy || !settings}
              onChange={(on) => void saveSettings({ volatilityCheckEnabled: on })}
            />
            <label className="nw-field nw-field-row">
              <span>Max range ratio</span>
              <input
                type="number" step="0.1" min="1" max="8"
                value={settings?.maxVolatilityRangeRatio ?? volDefault}
                onChange={(e) => void saveSettings({ maxVolatilityRangeRatio: Number(e.target.value) })}
                disabled={busy || !settings || settings.volatilityCheckEnabled === false}
              />
            </label>
          </section>

          <section className="nw-card">
            <h3><Bell size={15} /> <TelegramOnly otherwise="News alerts">Telegram news alerts</TelegramOnly></h3>
            <Toggle
              label="Send news alerts" hint="Before a release, the release itself and the gold outlook."
              checked={settings?.newsTelegramAlerts !== false} disabled={busy || !settings}
              onChange={(on) => void saveSettings({ newsTelegramAlerts: on })}
            />
            <TelegramOnly>
              <label className="nw-field">
                <span>Telegram group</span>
                <select
                  value={settings?.telegramChatId ?? ''}
                  onChange={(e) => void saveSettings({ telegramChatId: e.target.value })}
                  disabled={busy || !settings || settings.newsTelegramAlerts === false}
                >
                  <option value="">Server default group</option>
                  {telegramGroupOptions.map((row) => (
                    <option key={row.chatId} value={row.chatId}>{row.title}</option>
                  ))}
                </select>
                <small>
                  {groupsHint ? <>{groupsHint} <Link href="/forex/telegram-auto-trade">Open Telegram auto trade</Link></> : 'The bot must be a member of the group.'}
                </small>
              </label>
              <button
                type="button" className="nw-btn nw-btn-block" disabled={busy || settings?.newsTelegramAlerts === false}
                onClick={() => void testNewsTelegram()}
              >
                <Send size={14} /> Send test alert
              </button>
            </TelegramOnly>
          </section>

          {windowRows.length > 0 && (
            <section className="nw-card">
              <h3><Clock size={15} /> News windows</h3>
              <p className="nw-muted">Minutes before and after a release when trading pauses.</p>
              <div className="nw-windows">
                <div className="nw-window nw-window-head" aria-hidden="true">
                  <span>Type</span><span>Before</span><span>After</span><span>On</span>
                </div>
                {windowRows.map(([key, w]) => (
                  <div key={key} className={`nw-window ${w.enabled ? '' : 'nw-window-off'}`}>
                    <span className="nw-window-key" title={key}>{windowLabel(key)}</span>
                    <input
                      type="number" min={0} max={180} value={w.beforeMinutes} aria-label={`${key} minutes before`}
                      onChange={(e) => patchWindow(key, { beforeMinutes: Number(e.target.value) })} disabled={busy}
                    />
                    <input
                      type="number" min={0} max={180} value={w.afterMinutes} aria-label={`${key} minutes after`}
                      onChange={(e) => patchWindow(key, { afterMinutes: Number(e.target.value) })} disabled={busy}
                    />
                    <input
                      type="checkbox" checked={w.enabled} aria-label={`${key} on`}
                      onChange={(e) => patchWindow(key, { enabled: e.target.checked })} disabled={busy}
                    />
                  </div>
                ))}
              </div>
              <div className="nw-card-actions">
                <button type="button" className="nw-btn nw-btn-primary" onClick={() => void saveWindows()} disabled={busy}>Save windows</button>
                <button type="button" className="nw-btn" onClick={() => void resetRiskToPlatform()} disabled={busy}>Reset</button>
              </div>
            </section>
          )}

          {isAdmin && platform && (
            <section className="nw-card">
              <button type="button" className="nw-card-toggle" onClick={() => setShowAdmin((v) => !v)} aria-expanded={showAdmin}>
                <h3><SlidersHorizontal size={15} /> Platform news config</h3>
                <span>{showAdmin ? 'Hide' : 'Admin'}</span>
              </button>
              {showAdmin && (
                <div className="nw-admin">
                  <label className="nw-field nw-field-row">
                    <span>Sync lookback (days)</span>
                    <input type="number" min={1} max={30} value={platform.syncLookbackDays}
                      onChange={(e) => setPlatform({ ...platform, syncLookbackDays: Number(e.target.value) })} />
                  </label>
                  <label className="nw-field nw-field-row">
                    <span>Sync ahead (days)</span>
                    <input type="number" min={1} max={60} value={platform.syncLookaheadDays}
                      onChange={(e) => setPlatform({ ...platform, syncLookaheadDays: Number(e.target.value) })} />
                  </label>
                  <label className="nw-field nw-field-row">
                    <span>Default max spread</span>
                    <input type="number" step={0.05} value={platform.defaultMaxSpreadPrice}
                      onChange={(e) => setPlatform({ ...platform, defaultMaxSpreadPrice: Number(e.target.value) })} />
                  </label>
                  <label className="nw-field nw-field-row">
                    <span>Default range ratio</span>
                    <input type="number" step={0.1} value={platform.defaultMaxVolatilityRangeRatio}
                      onChange={(e) => setPlatform({ ...platform, defaultMaxVolatilityRangeRatio: Number(e.target.value) })} />
                  </label>
                  <label className="nw-field nw-field-row">
                    <span>Backtest days</span>
                    <input type="number" min={7} value={platform.backtestDefaultDays}
                      onChange={(e) => setPlatform({ ...platform, backtestDefaultDays: Number(e.target.value) })} />
                  </label>
                  <Toggle
                    label="Block LOW in the default high window" checked={platform.blockLowImpactInDefaultWindow}
                    onChange={(on) => setPlatform({ ...platform, blockLowImpactInDefaultWindow: on })}
                  />
                  <label className="nw-field">
                    <span>Countries (comma)</span>
                    <input type="text" value={platform.filterCountries.join(', ')}
                      onChange={(e) => setPlatform({ ...platform, filterCountries: splitList(e.target.value) })} />
                  </label>
                  <label className="nw-field">
                    <span>Currencies (comma)</span>
                    <input type="text" value={platform.filterCurrencies.join(', ')}
                      onChange={(e) => setPlatform({ ...platform, filterCurrencies: splitList(e.target.value) })} />
                  </label>
                  <button
                    type="button" className="nw-btn nw-btn-primary nw-btn-block" disabled={busy}
                    onClick={() => void savePlatformConfig({
                      syncLookbackDays: platform.syncLookbackDays,
                      syncLookaheadDays: platform.syncLookaheadDays,
                      defaultMaxSpreadPrice: platform.defaultMaxSpreadPrice,
                      defaultMaxVolatilityRangeRatio: platform.defaultMaxVolatilityRangeRatio,
                      backtestDefaultDays: platform.backtestDefaultDays,
                      blockLowImpactInDefaultWindow: platform.blockLowImpactInDefaultWindow,
                      filterCountries: platform.filterCountries,
                      filterCurrencies: platform.filterCurrencies,
                      defaultRiskWindows: platform.defaultRiskWindows,
                    })}
                  >
                    Save platform config
                  </button>
                </div>
              )}
            </section>
          )}
        </aside>
      </div>

      {impactDetail && (
        <div className="nw-modal" role="dialog" aria-modal="true" aria-label="Impact analysis" onClick={() => setImpactDetail(null)}>
          <article className={`nw-modal-card nw-bias-${biasOf(impactDetail.goldDirection)}`} onClick={(e) => e.stopPropagation()}>
            <header>
              <div>
                <span className="nw-eyebrow">Impact on gold</span>
                <h3>{impactDetail.eventName ?? impactDetail.eventId}</h3>
              </div>
              <button type="button" className="nw-icon-btn" onClick={() => setImpactDetail(null)} aria-label="Close"><X size={16} /></button>
            </header>
            <div className="nw-modal-top">
              <span className="nw-bias nw-bias-lg">{impactDetail.goldDirection}</span>
              <Meter label="Impact score" value={impactDetail.impactScore} suffix={`/100 · ${impactDetail.impactStrength}`} />
              <Meter label="Data" value={impactDetail.dataCompleteness} suffix="%" />
            </div>
            <section><h4>Fundamentals</h4><p>{impactDetail.fundamentalAnalysis}</p></section>
            <section><h4>Market confirmation</h4><p>{impactDetail.marketConfirmation}</p></section>
            <section><h4>Technical confirmation</h4><p>{impactDetail.technicalConfirmation}</p></section>
          </article>
        </div>
      )}
    </div>
  );
}

const IST_MS = 19_800_000;

/** Release time (epoch ms): dateUtc when sent, else the IST date and time. */
function eventTime(row: CalendarItem): number {
  if (row.dateUtc) return Date.parse(row.dateUtc);
  const parsed = Date.parse(`${row.dateLocal}T${row.timeLocal}:00+05:30`);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function groupByDay(items: CalendarItem[]): Array<[string, CalendarItem[]]> {
  const map = new Map<string, CalendarItem[]>();
  for (const row of items) map.set(row.dateLocal, [...(map.get(row.dateLocal) ?? []), row]);
  return [...map.entries()];
}

function dayTitle(day: string): string {
  const today = new Date(Date.now() + IST_MS).toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + IST_MS + 86_400_000).toISOString().slice(0, 10);
  const parsed = Date.parse(`${day}T00:00:00Z`);
  const label = Number.isNaN(parsed)
    ? day
    : new Date(parsed).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
  if (day === today) return `Today · ${label}`;
  if (day === tomorrow) return `Tomorrow · ${label}`;
  return label;
}

function istDateTime(iso: string): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return '—';
  return `${new Date(time).toLocaleString('en-IN', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata',
  })} IST`;
}

function biasOf(direction: string): 'up' | 'down' | 'flat' {
  const text = direction.toUpperCase();
  if (text.includes('BULL') || text.includes('UP')) return 'up';
  if (text.includes('BEAR') || text.includes('DOWN')) return 'down';
  return 'flat';
}

/** DEFAULT_HIGH → Default high. */
function windowLabel(key: string): string {
  const text = key.replaceAll('_', ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function splitList(value: string): string[] {
  return value.split(',').map((one) => one.trim().toUpperCase()).filter(Boolean);
}

/** Time left until `to`, every second: 2h 14m, or 04:12 in the last hour. */
function Countdown({ to, compact = false }: { to: string; compact?: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const left = Date.parse(to) - now;
  if (Number.isNaN(left)) return null;
  if (left <= 0) return <span className="nw-countdown nw-countdown-live">{compact ? 'now' : 'Releasing now'}</span>;
  const total = Math.floor(left / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const text = h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h > 0 ? `${h}h ${pad(m)}m` : `${pad(m)}:${pad(sec)}`;
  return <span className={`nw-countdown ${h === 0 ? 'nw-countdown-soon' : ''}`}>{compact ? `in ${text}` : text}</span>;
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'high' | 'medium' }) {
  return (
    <div className={`nw-stat ${tone ? `nw-stat-${tone}` : ''}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Meter({ label, value, suffix }: { label: string; value: number; suffix: string }) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <div className="nw-meter">
      <div className="nw-meter-head"><span>{label}</span><strong>{value}{suffix}</strong></div>
      <div className="nw-meter-track"><span style={{ width: `${width}%` }} /></div>
    </div>
  );
}

function Toggle({ label, hint, checked, disabled, onChange }: {
  label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void;
}) {
  return (
    <label className={`nw-toggle ${disabled ? 'nw-toggle-off' : ''}`}>
      <span className="nw-toggle-text">
        <strong>{label}</strong>
        {hint ? <small>{hint}</small> : null}
      </span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="nw-switch" aria-hidden="true"><span /></span>
    </label>
  );
}
