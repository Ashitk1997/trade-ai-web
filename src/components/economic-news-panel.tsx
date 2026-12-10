'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { parseGroupList, tgFetchJson } from '@/lib/telegram-group-signals-fetch';

type CalendarItem = {
  eventId: string;
  event: string;
  currency: string;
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
      rows.length === 0 ? 'No groups yet — open Telegram group signals and tap Sync groups.' : '',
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

  return (
    <div className="news-suite-layout">
      <section className="section-panel news-risk-banner" data-status={riskClass}>
        <div className="news-risk-head">
          {risk?.status === 'TRADING_BLOCKED' ? <ShieldAlert size={20} /> : <ShieldCheck size={20} />}
          <div>
            <strong>
              {risk?.status === 'TRADING_BLOCKED'
                ? 'Auto trading blocked'
                : risk?.status === 'NEWS_WARNING'
                  ? 'News warning'
                  : 'Trading allowed'}
            </strong>
            <p>{risk?.reason ?? 'Loading news risk status…'}</p>
            {risk?.tradeFilterEnforced === false ? (
              <small>News does not affect orders right now (NEWS_TRADE_FILTER_ENABLED=false on API).</small>
            ) : null}
            {risk?.blockingEvent && <small>Event: {risk.blockingEvent}</small>}
            {risk?.nextHighImpactEvent && (
              <small>
                Next: {risk.nextHighImpactEvent.event} · {new Date(risk.nextHighImpactEvent.dateUtc).toLocaleString()}
              </small>
            )}
          </div>
          <button type="button" className="text-action" onClick={() => void syncCalendarNow()} disabled={busy}>
            <RefreshCw size={14} /> Sync calendar
          </button>
          <button type="button" className="text-action" onClick={() => void load()} disabled={busy}>
            Refresh
          </button>
        </div>
        {provider && (
          <p className="news-provider-line">
            Provider: {provider.provider} · {provider.configured ? (provider.stale ? 'stale' : provider.staleByAge ? 'cached' : 'synced') : 'not configured'}
            {typeof provider.eventsInDb === 'number' ? ` · ${provider.eventsInDb} events in DB` : ''}
            {provider.lastError ? ` · ${provider.lastError}` : ''}
          </p>
        )}
      </section>

      <section className="section-panel news-settings-strip">
        <label className="news-toggle">
          <input
            type="checkbox"
            checked={Boolean(settings?.filterEnabled)}
            onChange={(e) => void saveSettings({ filterEnabled: e.target.checked })}
            disabled={busy || !settings}
          />
          Enable news risk filter (auto XAUUSD orders)
        </label>
        <label className="news-field-inline">
          Stale calendar policy
          <select
            value={settings?.stalePolicy ?? 'block'}
            onChange={(e) => void saveSettings({ stalePolicy: e.target.value as RiskSettings['stalePolicy'] })}
            disabled={busy || !settings}
          >
            <option value="block">Block auto-trade when sync fails</option>
            <option value="warn">Warn only</option>
            <option value="allow">Allow trading</option>
          </select>
        </label>
        <label className="news-toggle">
          <input
            type="checkbox"
            checked={Boolean(settings?.blockManualDuringNews)}
            onChange={(e) => void saveSettings({ blockManualDuringNews: e.target.checked })}
            disabled={busy || !settings}
          />
          Block manual gold orders during news
        </label>
        <button type="button" className="text-action" onClick={enableOverrideOneHour} disabled={busy}>
          1h manual override
        </button>
        <label className="news-toggle">
          <input
            type="checkbox"
            checked={settings?.spreadCheckEnabled !== false}
            onChange={(e) => void saveSettings({ spreadCheckEnabled: e.target.checked })}
            disabled={busy || !settings}
          />
          Spread check (auto XAU)
        </label>
        <label className="news-toggle">
          Max spread
          <input
            type="number"
            step="0.05"
            min="0.1"
            max="5"
            value={settings?.maxSpreadPrice ?? spreadDefault}
            onChange={(e) => void saveSettings({ maxSpreadPrice: Number(e.target.value) })}
            disabled={busy || !settings}
            style={{ width: 72, marginLeft: 8 }}
          />
        </label>
        <label className="news-toggle">
          <input
            type="checkbox"
            checked={settings?.newsTelegramAlerts !== false}
            onChange={(e) => void saveSettings({ newsTelegramAlerts: e.target.checked })}
            disabled={busy || !settings}
          />
          Telegram news alerts
        </label>
        <label className="news-toggle" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
          Telegram group
          <select
            value={settings?.telegramChatId ?? ''}
            onChange={(e) => void saveSettings({ telegramChatId: e.target.value })}
            disabled={busy || !settings || settings.newsTelegramAlerts === false}
            style={{ minWidth: 240, maxWidth: '100%' }}
          >
            <option value="">Default (TELEGRAM_CHAT_ID)</option>
            {telegramGroupOptions.map((row) => (
              <option key={row.chatId} value={row.chatId}>
                {row.title}
              </option>
            ))}
          </select>
          <span style={{ fontSize: 12, color: 'var(--quiet)' }}>
            {groupsHint ? (
              <>
                {groupsHint}{' '}
                <Link href="/telegram-signals">Open Telegram group signals</Link>
              </>
            ) : (
              'Calendar approach, release read, and gold outlook alerts post to this group. Bot must be a member.'
            )}
          </span>
        </label>
        <button
          type="button"
          className="lab-secondary-btn"
          disabled={busy || settings?.newsTelegramAlerts === false}
          onClick={() => void testNewsTelegram()}
        >
          Send test to Telegram group
        </button>
        <label className="news-toggle">
          <input
            type="checkbox"
            checked={settings?.volatilityCheckEnabled !== false}
            onChange={(e) => void saveSettings({ volatilityCheckEnabled: e.target.checked })}
            disabled={busy || !settings}
          />
          Volatility expansion check
        </label>
        <label className="news-toggle">
          Max vol ratio
          <input
            type="number"
            step="0.1"
            min="1"
            max="8"
            value={settings?.maxVolatilityRangeRatio ?? volDefault}
            onChange={(e) => void saveSettings({ maxVolatilityRangeRatio: Number(e.target.value) })}
            disabled={busy || !settings}
            style={{ width: 56, marginLeft: 8 }}
          />
        </label>
        <button type="button" className="text-action" onClick={() => void resetRiskToPlatform()} disabled={busy}>
          Reset windows to platform defaults
        </button>
      </section>

      {windowRows.length > 0 && (
        <section className="section-panel watch-table-wrap">
          <header className="watch-toolbar">
            <strong>Your news windows (minutes before / after release)</strong>
            <button type="button" className="text-action" onClick={() => void saveWindows()} disabled={busy}>
              Save windows
            </button>
          </header>
          <table className="watch-table">
            <thead>
              <tr>
                <th>Key</th>
                <th>Before</th>
                <th>After</th>
                <th>Enabled</th>
              </tr>
            </thead>
            <tbody>
              {windowRows.map(([key, w]) => (
                <tr key={key}>
                  <td>{key}</td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      max={180}
                      value={w.beforeMinutes}
                      onChange={(e) => patchWindow(key, { beforeMinutes: Number(e.target.value) })}
                      disabled={busy}
                      style={{ width: 64 }}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      max={180}
                      value={w.afterMinutes}
                      onChange={(e) => patchWindow(key, { afterMinutes: Number(e.target.value) })}
                      disabled={busy}
                      style={{ width: 64 }}
                    />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={w.enabled}
                      onChange={(e) => patchWindow(key, { enabled: e.target.checked })}
                      disabled={busy}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {isAdmin && platform && (
        <section className="section-panel">
          <header className="watch-toolbar">
            <strong>Platform news config (admin)</strong>
            <button type="button" className="text-action" onClick={() => setShowAdmin((v) => !v)}>
              {showAdmin ? 'Hide' : 'Show'}
            </button>
          </header>
          {showAdmin && (
            <div className="news-settings-strip" style={{ flexWrap: 'wrap', gap: 12 }}>
              <label className="news-toggle">
                Sync lookback (d)
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={platform.syncLookbackDays}
                  onChange={(e) => setPlatform({ ...platform, syncLookbackDays: Number(e.target.value) })}
                  style={{ width: 48, marginLeft: 8 }}
                />
              </label>
              <label className="news-toggle">
                Sync ahead (d)
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={platform.syncLookaheadDays}
                  onChange={(e) => setPlatform({ ...platform, syncLookaheadDays: Number(e.target.value) })}
                  style={{ width: 48, marginLeft: 8 }}
                />
              </label>
              <label className="news-toggle">
                Default max spread
                <input
                  type="number"
                  step={0.05}
                  value={platform.defaultMaxSpreadPrice}
                  onChange={(e) => setPlatform({ ...platform, defaultMaxSpreadPrice: Number(e.target.value) })}
                  style={{ width: 56, marginLeft: 8 }}
                />
              </label>
              <label className="news-toggle">
                Default vol ratio
                <input
                  type="number"
                  step={0.1}
                  value={platform.defaultMaxVolatilityRangeRatio}
                  onChange={(e) => setPlatform({ ...platform, defaultMaxVolatilityRangeRatio: Number(e.target.value) })}
                  style={{ width: 56, marginLeft: 8 }}
                />
              </label>
              <label className="news-toggle">
                Backtest default days
                <input
                  type="number"
                  min={7}
                  value={platform.backtestDefaultDays}
                  onChange={(e) => setPlatform({ ...platform, backtestDefaultDays: Number(e.target.value) })}
                  style={{ width: 56, marginLeft: 8 }}
                />
              </label>
              <label className="news-toggle">
                <input
                  type="checkbox"
                  checked={platform.blockLowImpactInDefaultWindow}
                  onChange={(e) => setPlatform({ ...platform, blockLowImpactInDefaultWindow: e.target.checked })}
                />
                Block LOW in DEFAULT_HIGH window
              </label>
              <label className="news-toggle" style={{ flex: '1 1 200px' }}>
                Countries (comma)
                <input
                  type="text"
                  value={platform.filterCountries.join(', ')}
                  onChange={(e) =>
                    setPlatform({
                      ...platform,
                      filterCountries: e.target.value
                        .split(',')
                        .map((s) => s.trim().toUpperCase())
                        .filter(Boolean),
                    })
                  }
                  style={{ marginLeft: 8, flex: 1 }}
                />
              </label>
              <label className="news-toggle" style={{ flex: '1 1 200px' }}>
                Currencies (comma)
                <input
                  type="text"
                  value={platform.filterCurrencies.join(', ')}
                  onChange={(e) =>
                    setPlatform({
                      ...platform,
                      filterCurrencies: e.target.value
                        .split(',')
                        .map((s) => s.trim().toUpperCase())
                        .filter(Boolean),
                    })
                  }
                  style={{ marginLeft: 8, flex: 1 }}
                />
              </label>
              <button
                type="button"
                className="text-action"
                disabled={busy}
                onClick={() =>
                  void savePlatformConfig({
                    syncLookbackDays: platform.syncLookbackDays,
                    syncLookaheadDays: platform.syncLookaheadDays,
                    defaultMaxSpreadPrice: platform.defaultMaxSpreadPrice,
                    defaultMaxVolatilityRangeRatio: platform.defaultMaxVolatilityRangeRatio,
                    backtestDefaultDays: platform.backtestDefaultDays,
                    blockLowImpactInDefaultWindow: platform.blockLowImpactInDefaultWindow,
                    filterCountries: platform.filterCountries,
                    filterCurrencies: platform.filterCurrencies,
                    defaultRiskWindows: platform.defaultRiskWindows,
                  })
                }
              >
                Save platform config
              </button>
            </div>
          )}
        </section>
      )}

      <header className="watch-toolbar">
        <div className="news-tab-row">
          <button type="button" className={tab === 'today' ? 'text-action active' : 'text-action'} onClick={() => setTab('today')}>
            Today (IST)
          </button>
          <button
            type="button"
            className={tab === 'upcoming' ? 'text-action active' : 'text-action'}
            onClick={() => setTab('upcoming')}
          >
            Upcoming 7d
          </button>
          <button
            type="button"
            className={tab === 'impact' ? 'text-action active' : 'text-action'}
            onClick={() => setTab('impact')}
          >
            Impact analysis
          </button>
          <button
            type="button"
            className={tab === 'backtest' ? 'text-action active' : 'text-action'}
            onClick={() => setTab('backtest')}
          >
            Reaction backtest
          </button>
        </div>
        <span>
          {tab === 'impact'
            ? `${impacts.length} analyses`
            : tab === 'backtest'
              ? `${backtest?.totalSnapshots ?? 0} snapshots`
              : `${items.length} events`}
        </span>
        {tab === 'backtest' && backtest?.snapshots?.length ? (
          <button type="button" className="text-action" onClick={exportBacktestCsv}>
            Export CSV
          </button>
        ) : null}
      </header>

      {message && <p className="form-error">{message}</p>}

      {impactDetail && (
        <section className="section-panel news-impact-detail">
          <header className="watch-toolbar">
            <strong>{impactDetail.eventName ?? impactDetail.eventId}</strong>
            <button type="button" className="text-action" onClick={() => setImpactDetail(null)}>
              Close
            </button>
          </header>
          <p>
            <b>{impactDetail.goldDirection}</b> · {impactDetail.impactStrength} ({impactDetail.impactScore}/100) ·{' '}
            {impactDetail.dataCompleteness}% data
          </p>
          <p>{impactDetail.fundamentalAnalysis}</p>
          <p>{impactDetail.marketConfirmation}</p>
          <p>{impactDetail.technicalConfirmation}</p>
        </section>
      )}

      {tab === 'backtest' && backtest && (
        <section className="section-panel watch-table-wrap">
          <table className="watch-table">
            <thead>
              <tr>
                <th>Event type</th>
                <th>Samples</th>
                <th>Avg MFE</th>
                <th>Avg MAE</th>
                <th>Bull %</th>
                <th>Bear %</th>
              </tr>
            </thead>
            <tbody>
              {backtest.byEventType.length === 0 ? (
                <tr>
                  <td colSpan={6}>No snapshots yet — needs released events + XAU price data.</td>
                </tr>
              ) : (
                backtest.byEventType.map((row) => (
                  <tr key={row.eventTypeKey}>
                    <td>{row.eventTypeKey}</td>
                    <td>{row.samples}</td>
                    <td>{row.avgMaxFavorableMove}</td>
                    <td>{row.avgMaxAdverseMove}</td>
                    <td>{row.bullishRate}%</td>
                    <td>{row.bearishRate}%</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      )}

      <section className="section-panel watch-table-wrap">
        {tab === 'impact' ? (
          <table className="watch-table">
            <thead>
              <tr>
                <th>Event</th>
                <th>Gold bias</th>
                <th>Score</th>
                <th>Strength</th>
                <th>Data</th>
                <th>Analyzed</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {impacts.length === 0 ? (
                <tr>
                  <td colSpan={7}>No impact analyses yet — wait for sync and releases.</td>
                </tr>
              ) : (
                impacts.map((row) => (
                  <tr key={row.eventId}>
                    <td>{row.eventName ?? row.eventId}</td>
                    <td>{row.goldDirection}</td>
                    <td>{row.impactScore}</td>
                    <td>{row.impactStrength}</td>
                    <td>{row.dataCompleteness}%</td>
                    <td>{new Date(row.analyzedAt).toLocaleString()}</td>
                    <td>
                      <button type="button" className="text-action" onClick={() => void openImpact(row.eventId)}>
                        Detail
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : tab === 'backtest' && backtest ? (
          <table className="watch-table">
            <thead>
              <tr>
                <th>Event</th>
                <th>Time</th>
                <th>Direction</th>
                <th>MFE</th>
                <th>MAE</th>
                <th>5m</th>
                <th>15m</th>
              </tr>
            </thead>
            <tbody>
              {backtest.snapshots.map((row) => (
                <tr key={String(row.eventId)}>
                  <td>{String(row.eventName ?? row.eventId)}</td>
                  <td>{row.eventTimestampUtc ? new Date(String(row.eventTimestampUtc)).toLocaleString() : '—'}</td>
                  <td>{String(row.goldDirection ?? '—')}</td>
                  <td>{String(row.maxFavorableMove ?? '—')}</td>
                  <td>{String(row.maxAdverseMove ?? '—')}</td>
                  <td>{String(row.xauPriceAfter5m ?? '—')}</td>
                  <td>{String(row.xauPriceAfter15m ?? '—')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="watch-table">
            <thead>
              <tr>
                <th>Time (IST)</th>
                <th>Event</th>
                <th>CCY</th>
                <th>Impact</th>
                <th>Forecast</th>
                <th>Previous</th>
                <th>Actual</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={9}>No events. Set NEWS_API_KEY and wait for sync, or change tab.</td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr key={row.eventId}>
                    <td>
                      {row.dateLocal} {row.timeLocal}
                    </td>
                    <td>{row.event}</td>
                    <td>{row.currency}</td>
                    <td data-impact={row.importance.toLowerCase()}>{row.importance}</td>
                    <td>{row.forecast ?? '—'}</td>
                    <td>{row.previous ?? '—'}</td>
                    <td>{row.actual ?? '—'}</td>
                    <td>{row.status}</td>
                    <td>
                      <button type="button" className="text-action" onClick={() => void openImpact(row.eventId)}>
                        Impact
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}