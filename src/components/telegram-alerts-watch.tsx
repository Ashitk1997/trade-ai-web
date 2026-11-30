'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CircleAlert, LoaderCircle, Radio, RefreshCw } from 'lucide-react';

type StrategyId = string;

type StrategyDefinition = { id: StrategyId; name: string };

type TelegramAlertFeedItem = {
  strategyId: StrategyId;
  symbol: string;
  side: 'BUY' | 'SELL';
  entry: number;
  stopLoss: number;
  tp1: number;
  timeIst: string;
  key: string;
  exit: 'OPEN' | 'TP1' | 'TP2' | 'TP3' | 'SL';
  messageId?: number;
  accountId: string;
  accountLabel: string;
  sessionId: string;
};

type TelegramAlertWatchLane = {
  strategyId: StrategyId;
  role: 'primary' | 'addon';
  accountId: string;
  accountLabel: string;
  symbol: string;
  alertsEnabled: boolean;
  lastSignal?: 'BUY' | 'SELL' | 'HOLD';
  alertsToday: number;
};

type TelegramAlertsFeed = {
  dayKey: string;
  telegramConfigured: boolean;
  deliveryChatId?: string;
  availableDays: string[];
  lanes: TelegramAlertWatchLane[];
  byStrategy: Array<{ strategyId: StrategyId; count: number; alerts: TelegramAlertFeedItem[] }>;
  alerts: TelegramAlertFeedItem[];
};

function strategyDisplayName(catalog: StrategyDefinition[], id: StrategyId): string {
  return catalog.find((item) => item.id === id)?.name ?? id.replaceAll('_', ' ');
}

function istTodayHint(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function TelegramAlertsWatch() {
  const [catalog, setCatalog] = useState<StrategyDefinition[]>([]);
  const [feed, setFeed] = useState<TelegramAlertsFeed | null>(null);
  const [dayKey, setDayKey] = useState(() => istTodayHint());
  const [strategyFilter, setStrategyFilter] = useState<string>('ALL');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const qs = new URLSearchParams({ day: dayKey });
      const response = await fetch(`/api/auto-trade/telegram-alerts?${qs.toString()}`, { cache: 'no-store' });
      const payload = (await response.json()) as TelegramAlertsFeed & { message?: string };
      if (!response.ok) {
        setError(typeof payload.message === 'string' ? payload.message : 'Could not load Telegram alerts.');
        return;
      }
      setFeed(payload);
      setDayKey(payload.dayKey);
    } catch {
      setError('Could not reach the Telegram alerts API.');
    } finally {
      setBusy(false);
    }
  }, [dayKey]);

  useEffect(() => {
    void fetch('/api/strategies/catalog', { cache: 'no-store' })
      .then((r) => r.json())
      .then((rows: StrategyDefinition[]) => setCatalog(Array.isArray(rows) ? rows : []))
      .catch(() => setCatalog([]));
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 3_000);
    return () => clearInterval(timer);
  }, [load]);

  const strategyCards = useMemo(() => {
    if (!feed) return [];
    const map = new Map<
      string,
      { strategyId: StrategyId; watchCount: number; sentCount: number; lastSignal?: string; enabled: number }
    >();
    for (const lane of feed.lanes) {
      const row = map.get(lane.strategyId) ?? {
        strategyId: lane.strategyId,
        watchCount: 0,
        sentCount: 0,
        enabled: 0,
      };
      row.watchCount += 1;
      if (lane.alertsEnabled) row.enabled += 1;
      if (lane.lastSignal) row.lastSignal = lane.lastSignal;
      map.set(lane.strategyId, row);
    }
    for (const group of feed.byStrategy) {
      const row = map.get(group.strategyId) ?? {
        strategyId: group.strategyId,
        watchCount: 0,
        sentCount: 0,
        enabled: 0,
      };
      row.sentCount = group.count;
      map.set(group.strategyId, row);
    }
    return [...map.values()].sort((a, b) => {
      if (b.sentCount !== a.sentCount) return b.sentCount - a.sentCount;
      return a.strategyId.localeCompare(b.strategyId);
    });
  }, [feed]);

  const visibleAlerts = useMemo(() => {
    const rows = feed?.alerts ?? [];
    if (strategyFilter === 'ALL') return rows;
    return rows.filter((row) => row.strategyId === strategyFilter);
  }, [feed?.alerts, strategyFilter]);
  const visibleLanes =
    strategyFilter === 'ALL'
      ? feed?.lanes ?? []
      : (feed?.lanes ?? []).filter((row) => row.strategyId === strategyFilter);

  const dayOptions = useMemo(() => {
    const fromApi = feed?.availableDays ?? [];
    const set = new Set([dayKey, istTodayHint(), ...fromApi]);
    return [...set].sort((a, b) => b.localeCompare(a)).slice(0, 31);
  }, [feed?.availableDays, dayKey]);

  return (
    <div className="telegram-alerts-page">
      <div className="telegram-alerts-toolbar">
        <label className="telegram-alerts-day">
          <span>IST day</span>
          <select value={dayKey} onChange={(e) => setDayKey(e.target.value)}>
            {dayOptions.map((day) => (
              <option key={day} value={day}>
                {day === istTodayHint() ? `${day} (today)` : day}
              </option>
            ))}
          </select>
        </label>
        <div className="telegram-alerts-meta">
          {feed?.telegramConfigured ? (
            <span>
              Delivery group <strong>{feed.deliveryChatId ?? '—'}</strong>
            </span>
          ) : (
            <span className="telegram-alerts-warn">TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID missing in API .env</span>
          )}
        </div>
        <button type="button" className="lab-secondary-btn" disabled={busy} onClick={() => void load()}>
          {busy ? <LoaderCircle size={14} className="spin" /> : <RefreshCw size={14} />}
          Refresh
        </button>
        <Link className="lab-secondary-btn telegram-alerts-link" href="/auto-trade">
          Auto-trade setup
        </Link>
      </div>

      {error && (
        <p className="broker-alert" role="alert">
          <CircleAlert size={15} />
          {error}
        </p>
      )}

      <div className="telegram-alerts-layout">
        <aside className="telegram-alerts-strategies section-panel" aria-label="Strategies">
          <header className="telegram-alerts-side-head">
            <span className="eyebrow">WATCH</span>
            <h2>By strategy</h2>
          </header>
          <button
            type="button"
            className={`telegram-strategy-card${strategyFilter === 'ALL' ? ' active' : ''}`}
            onClick={() => setStrategyFilter('ALL')}
          >
            <strong>All strategies</strong>
            <span>{feed?.alerts.length ?? 0} sent · {feed?.lanes.length ?? 0} lanes</span>
          </button>
          {strategyCards.length === 0 ? (
            <p className="telegram-alerts-empty">No Telegram lanes — add strategies on AI auto trade (Telegram or add-on).</p>
          ) : (
            strategyCards.map((card) => (
              <button
                key={card.strategyId}
                type="button"
                className={`telegram-strategy-card${strategyFilter === card.strategyId ? ' active' : ''}`}
                onClick={() => setStrategyFilter(card.strategyId)}
              >
                <strong>{strategyDisplayName(catalog, card.strategyId)}</strong>
                <span>
                  {card.enabled > 0 ? `${card.enabled} active watch` : 'paused'}
                  {' · '}
                  <em className={card.sentCount > 0 ? 'has-alerts' : ''}>{card.sentCount} sent</em>
                  {card.lastSignal ? ` · scan ${card.lastSignal}` : ''}
                </span>
              </button>
            ))
          )}
        </aside>

        <div className="telegram-alerts-main">
          <section className="section-panel telegram-alerts-lanes-panel">
            <header className="telegram-alerts-side-head">
              <span className="eyebrow">LANES</span>
              <h2>
                {strategyFilter === 'ALL' ? 'All watches' : strategyDisplayName(catalog, strategyFilter)}
              </h2>
            </header>
            {visibleLanes.length === 0 ? (
              <p className="telegram-alerts-empty">No active Telegram lane for this filter.</p>
            ) : (
              <ul className="telegram-alerts-lanes">
                {visibleLanes.map((lane) => (
                  <li
                    key={`${lane.accountId}-${lane.strategyId}-${lane.role}`}
                    className={`telegram-alerts-lane${lane.alertsEnabled ? '' : ' muted'}`}
                  >
                    <div className="telegram-alerts-lane-top">
                      <span className="telegram-alerts-lane-role">{lane.role === 'addon' ? 'Add-on' : 'Primary'}</span>
                      <span className={lane.alertsEnabled ? 'auto-trade-badge auto-trade-badge-tg' : 'auto-trade-badge auto-trade-badge-muted'}>
                        {lane.alertsEnabled ? 'Alerts on' : 'Off'}
                      </span>
                    </div>
                    <strong>{strategyDisplayName(catalog, lane.strategyId)}</strong>
                    <span className="telegram-alerts-lane-meta">
                      {lane.accountLabel} · {lane.symbol}
                      {lane.lastSignal ? ` · Last scan: ${lane.lastSignal}` : ''}
                      {' · '}
                      <em>{lane.alertsToday} today</em>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="section-panel telegram-alerts-feed-panel">
            <header className="telegram-alerts-side-head">
              <span className="eyebrow">SENT · IST</span>
              <h2>Alert feed</h2>
              <p className="telegram-alerts-feed-hint">
                <Radio size={13} /> Persisted server-side — not limited to the 60-line engine log.
              </p>
            </header>
            {visibleAlerts.length === 0 ? (
              <p className="telegram-alerts-empty">No Telegram entry alerts on {dayKey} for this strategy.</p>
            ) : (
              <ul className="telegram-alerts-feed">
                {visibleAlerts.map((alert) => (
                  <li key={alert.key} className={`telegram-alerts-feed-row side-${alert.side.toLowerCase()}`}>
                    <div className="telegram-alerts-feed-top">
                      <span className="telegram-alerts-feed-time">{alert.timeIst} IST</span>
                      <span className={`telegram-alerts-feed-side side-${alert.side.toLowerCase()}`}>{alert.side}</span>
                      <span className="telegram-alerts-feed-strategy">{strategyDisplayName(catalog, alert.strategyId)}</span>
                    </div>
                    <p className="telegram-alerts-feed-levels">
                      {alert.symbol} entry <strong>{alert.entry.toFixed(2)}</strong> · SL {alert.stopLoss.toFixed(2)} · TP1{' '}
                      {alert.tp1.toFixed(2)} · {alert.exit}
                    </p>
                    <p className="telegram-alerts-feed-meta">
                      {alert.accountLabel}
                      {alert.messageId ? ` · Group msg #${alert.messageId}` : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}