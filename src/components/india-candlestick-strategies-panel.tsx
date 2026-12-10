'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  BarChart3,
  CandlestickChart,
  Clock,
  LoaderCircle,
  MessageSquare,
  Radio,
  Settings2,
  TrendingDown,
  TrendingUp,
  Wifi,
} from 'lucide-react';
import {
  apiErrorMessage,
  buildIndiaCandlestickConfigUpsertBody,
  INDIA_INSTRUMENT_PRESETS,
} from '@/lib/india-candlestick-strategies';
import { parseGroupList, tgFetchJson } from '@/lib/telegram-group-signals-fetch';

const STRATEGY_IDS = [
  'BULLISH_ENGULFING',
  'MORNING_STAR',
  'HAMMER',
  'BEARISH_ENGULFING',
  'EVENING_STAR',
  'SHOOTING_STAR',
] as const;

type StrategyCard = {
  id: string;
  name: string;
  direction: string;
  groupKey?: string;
  config?: {
    enabled?: boolean;
    instrumentKey?: string;
    symbol?: string;
    timeframe?: string;
    telegramChatId?: string;
    entryMode?: string;
    notificationsEnabled?: boolean;
    optionsItmAlerts?: boolean;
    optionStrikeStep?: number;
  };
  performance?: {
    totalSignals?: number;
    totalTrades?: number;
    wins?: number;
    losses?: number;
    netPnlPoints?: number;
  };
  activeSignal?: {
    status?: string;
    entryPrice?: number;
    stopLoss?: number;
    finalTakeProfit?: number;
    slBufferPips?: number;
    actualRiskReward?: number;
  };
};

type SignalRow = {
  signalId: string;
  signalType: string;
  status: string;
  entryPrice: number;
  stopLoss: number;
  finalTakeProfit: number;
  slBufferPips: number;
  signalTime: number;
};

type UpstoxStatus = {
  connected?: boolean;
  profileName?: string;
  lastError?: string;
};

export function IndiaCandlestickStrategiesPanel() {
  const pathname = usePathname() ?? '';
  const detailId = useMemo(() => {
    if (!pathname.includes('/india-candlestick-strategies/')) return null;
    const tail = pathname.split('/india-candlestick-strategies/')[1]?.split('/')[0];
    return tail && STRATEGY_IDS.includes(tail as (typeof STRATEGY_IDS)[number]) ? tail : null;
  }, [pathname]);

  if (detailId) return <IndiaDetailView strategyId={detailId} />;
  return <IndiaListView />;
}

function IndiaListView() {
  const [cards, setCards] = useState<StrategyCard[]>([]);
  const [combined, setCombined] = useState<Record<string, number> | null>(null);
  const [upstox, setUpstox] = useState<UpstoxStatus | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/india-candlestick-strategies/overview', {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const payload = (await res.json().catch(() => ({}))) as {
        message?: string | string[];
        upstox?: UpstoxStatus;
        strategies?: StrategyCard[];
        combined?: Record<string, number>;
      };
      if (!res.ok) {
        setError(apiErrorMessage(payload, `Could not load India candlestick strategies (${res.status}).`));
        return;
      }
      setUpstox(payload.upstox ?? null);
      setCards(Array.isArray(payload.strategies) ? payload.strategies : []);
      setCombined(payload.combined ?? null);
    } catch {
      setError('Could not load India candlestick strategies. Check API is running and restart the web app.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleEnabled(id: string, enabled: boolean) {
    setBusyId(id);
    try {
      await fetch(`/api/india-candlestick-strategies/${id}/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
      await load();
    } finally {
      setBusyId('');
    }
  }

  if (loading) {
    return (
      <section className="section-panel strategy-config-panel">
        <p className="secure-note"><LoaderCircle size={14} className="spin" /> Loading India strategies…</p>
      </section>
    );
  }

  if (error) {
    return <p className="form-error">{error}</p>;
  }

  const enabledCount = cards.filter((c) => c.config?.enabled).length;

  return (
    <div className="strategy-lab-layout">
      <section className="section-panel strategy-config-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">NSE · INDIA PATTERNS</span>
            <h2>India candlestick suite</h2>
          </div>
          <Link className="connect-button" href="/candlestick-strategies">
            <CandlestickChart size={15} /> Forex candlestick
          </Link>
        </div>
        <p className="lab-strategy-desc">
          Nifty &amp; Sensex index scans — Telegram alerts include <strong>ITM options</strong> (CE on BUY, PE on
          SELL) with suggested strike. Configure half the strategies on Nifty, half on Sensex if you want both.
        </p>

        <div className="cs-config-block cs-india-upstox-block">
          <h3 className="cs-config-block-title">
            <Wifi size={14} /> Upstox data feed
          </h3>
          <div className="cs-config-status-row" aria-label="Upstox status">
            <span className={`cs-config-status-chip cs-india-flag-chip ${upstox?.connected ? 'on' : ''}`}>
              <Radio size={12} /> Upstox {upstox?.connected ? 'live' : 'offline'}
            </span>
            <span className="cs-config-status-chip on">
              <Clock size={12} /> NSE cash 9:15–15:30 IST
            </span>
            <span className="cs-config-status-chip on">
              <MessageSquare size={12} /> Alerts only
            </span>
          </div>
          {upstox?.connected ? (
            <p className="cs-config-hint" style={{ maxWidth: 'none' }}>
              Profile: <strong style={{ color: 'var(--text)' }}>{upstox.profileName ?? 'Connected'}</strong>
              {' · '}
              Token from <code>UPSTOX_ANALYTICS_TOKEN</code> in <code>trade-ai-api/.env</code>
            </p>
          ) : (
            <p className="form-error" style={{ margin: '8px 0 0', fontSize: 11 }}>
              {upstox?.lastError ?? 'Upstox not configured on the API server.'}
            </p>
          )}
        </div>

        {combined ? (
          <div className="fusion-stat-row">
            <div className="suite-stat-chip tone-shield">
              <CandlestickChart size={18} />
              <div>
                <span>Enabled</span>
                <strong>{enabledCount} / 6</strong>
              </div>
            </div>
            <div className="suite-stat-chip">
              <Radio size={18} />
              <div>
                <span>Signals</span>
                <strong>{combined.totalSignals ?? 0}</strong>
              </div>
            </div>
            <div className="suite-stat-chip tone-pos">
              <TrendingUp size={18} />
              <div>
                <span>Wins</span>
                <strong>{combined.wins ?? 0}</strong>
              </div>
            </div>
            <div className="suite-stat-chip tone-neg">
              <TrendingDown size={18} />
              <div>
                <span>Losses</span>
                <strong>{combined.losses ?? 0}</strong>
              </div>
            </div>
            <div className="suite-stat-chip">
              <BarChart3 size={18} />
              <div>
                <span>Net P&amp;L (pts)</span>
                <strong>{Number(combined.netPnlPoints ?? 0).toFixed(2)}</strong>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      <div className="payment-review-grid">
        {cards.map((card) => {
          const enabled = card.config?.enabled ?? false;
          const trades = card.performance?.totalTrades ?? 0;
          const winRate = trades > 0 ? ((card.performance?.wins ?? 0) / trades) * 100 : 0;
          const isBuy = card.direction === 'BUY';
          return (
            <article key={card.id} className="section-panel strategy-config-panel cs-strategy-card">
              <div className="panel-heading panel-heading-stacked">
                <div>
                  <span className="eyebrow">{card.groupKey ?? card.id}</span>
                  <h2>{card.name}</h2>
                </div>
                <button
                  type="button"
                  className="submit-button compact-submit"
                  disabled={busyId === card.id}
                  onClick={() => void toggleEnabled(card.id, !enabled)}
                >
                  {busyId === card.id ? <LoaderCircle size={14} className="spin" /> : null}
                  {enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
              <p className="lab-strategy-desc">
                <span className={isBuy ? 'pos' : 'neg'}>{card.direction}</span>
                {' · '}
                {card.config?.symbol ?? 'NIFTY'} · {card.config?.timeframe ?? '15M'}
              </p>
              <div className="auto-trade-metrics-grid">
                <div className="auto-trade-metric-box">
                  <span>Signals</span>
                  <strong>{card.performance?.totalSignals ?? 0}</strong>
                </div>
                <div className="auto-trade-metric-box">
                  <span>Trades</span>
                  <strong>{trades}</strong>
                </div>
                <div className="auto-trade-metric-box highlight">
                  <span>Win rate</span>
                  <strong className={winRate >= 50 ? 'pos' : ''}>{winRate.toFixed(1)}%</strong>
                </div>
              </div>
              {card.activeSignal ? (
                <p className="secure-note">
                  Active {card.activeSignal.status} · Entry {card.activeSignal.entryPrice} · SL{' '}
                  {card.activeSignal.stopLoss} · TP {card.activeSignal.finalTakeProfit} · Buffer{' '}
                  {card.activeSignal.slBufferPips} pts
                </p>
              ) : null}
              <Link className="secure-note strategy-chart-link" href={`/india-candlestick-strategies/${card.id}`}>
                <Settings2 size={14} /> Configure &amp; signal history
              </Link>
            </article>
          );
        })}
      </div>
    </div>
  );
}

type TelegramAlertGroup = { chatId: string; title: string };

function IndiaDetailView({ strategyId }: { strategyId: string }) {
  const [detail, setDetail] = useState<StrategyCard | null>(null);
  const [config, setConfig] = useState<StrategyCard['config']>({});
  const [signals, setSignals] = useState<SignalRow[]>([]);
  const [telegramGroups, setTelegramGroups] = useState<TelegramAlertGroup[]>([]);
  const [groupsHint, setGroupsHint] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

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
    setGroupsHint(rows.length === 0 ? 'No groups yet — open Telegram group signals and tap Sync groups.' : '');
  }, []);

  const load = useCallback(async () => {
    setError('');
    const [one, sigRes] = await Promise.all([
      fetch(`/api/india-candlestick-strategies/${strategyId}`, { cache: 'no-store' }),
      fetch(`/api/india-candlestick-strategies/${strategyId}/signals?limit=30`, { cache: 'no-store' }),
      loadTelegramGroups(),
    ]);
    if (one.ok) {
      const row = (await one.json()) as StrategyCard;
      setDetail(row);
      setConfig(row.config ?? {});
    }
    if (sigRes.ok) setSignals((await sigRes.json()) as SignalRow[]);
  }, [strategyId, loadTelegramGroups]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveConfig(patch: Record<string, unknown>) {
    setSaving(true);
    setError('');
    try {
      const body = buildIndiaCandlestickConfigUpsertBody(
        (config ?? {}) as Record<string, unknown>,
        patch,
      );
      const res = await fetch(`/api/india-candlestick-strategies/${strategyId}/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        setError(apiErrorMessage(payload, 'Save failed.'));
        return;
      }
      setConfig((await res.json()) as StrategyCard['config']);
      await load();
    } finally {
      setSaving(false);
    }
  }

  const telegramGroupOptions = useMemo(() => {
    const rows = [...telegramGroups];
    const saved = config?.telegramChatId?.trim();
    if (saved && !rows.some((row) => row.chatId === saved)) {
      rows.unshift({ chatId: saved, title: `Saved chat (${saved})` });
    }
    return rows;
  }, [config?.telegramChatId, telegramGroups]);

  const instrumentSelectValue = useMemo(() => {
    const key = config?.instrumentKey ?? '';
    const preset = INDIA_INSTRUMENT_PRESETS.find((p) => p.instrumentKey === key);
    return preset ? preset.instrumentKey : key ? 'custom' : INDIA_INSTRUMENT_PRESETS[0].instrumentKey;
  }, [config?.instrumentKey]);

  const title = detail?.name ?? strategyId.replaceAll('_', ' ');

  return (
    <div className="strategy-lab-layout">
      <Link className="secure-note strategy-chart-link" href="/india-candlestick-strategies">
        <ArrowLeft size={14} /> All India candlestick strategies
      </Link>

      <div className="cs-detail-workspace">
        <section className="section-panel strategy-config-panel">
          <div className="panel-heading panel-heading-stacked">
            <div>
              <span className="eyebrow">INDIA · NSE</span>
              <h2>{title}</h2>
            </div>
            {config?.enabled ? (
              <span className="connect-button muted-connect">Scanner enabled</span>
            ) : (
              <span className="connect-button">Scanner off</span>
            )}
          </div>

          <p className="lab-strategy-desc">
            <span className={detail?.direction === 'BUY' ? 'pos' : 'neg'}>{detail?.direction ?? '—'}</span>
            {' · '}ITM options alerts · pick Nifty or Sensex instrument below.
          </p>

          <form className="strategy-form cs-config-form" onSubmit={(e) => e.preventDefault()}>
            <div className="cs-config-status-row" aria-label="Runtime status">
              <span className={`cs-config-status-chip cs-india-flag-chip ${config?.enabled ? 'on' : ''}`}>
                <Radio size={12} /> Scanner {config?.enabled ? 'on' : 'off'}
              </span>
              <span className={`cs-config-status-chip ${config?.notificationsEnabled !== false ? 'on' : ''}`}>
                <MessageSquare size={12} /> Alerts {config?.notificationsEnabled !== false ? 'on' : 'off'}
              </span>
              <span className="cs-config-status-chip on">
                <Clock size={12} /> NSE session
              </span>
            </div>

            <div className="cs-config-blocks">
              <div className="cs-config-block cs-india-upstox-block">
                <h3 className="cs-config-block-title"><Wifi size={14} /> Upstox · server token</h3>
                <span className="cs-config-hint" style={{ maxWidth: 'none' }}>
                  Candles/LTP use <code>UPSTOX_ANALYTICS_TOKEN</code> on the API host — not configured on this form.
                </span>
              </div>
              <div className="cs-config-block">
                <h3 className="cs-config-block-title"><Settings2 size={14} /> Market</h3>
                <div className="cs-config-grid cs-config-grid-3">
                  <label className="cs-config-field-wide">
                    Instrument
                    <select
                      value={instrumentSelectValue}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === 'custom') return;
                        const preset = INDIA_INSTRUMENT_PRESETS.find((p) => p.instrumentKey === v);
                        if (preset) {
                          void saveConfig({
                            instrumentKey: preset.instrumentKey,
                            symbol: preset.symbol,
                          });
                        }
                      }}
                    >
                      {INDIA_INSTRUMENT_PRESETS.map((p) => (
                        <option key={p.instrumentKey} value={p.instrumentKey}>{p.label}</option>
                      ))}
                      <option value="custom">Custom instrument key…</option>
                    </select>
                  </label>
                  {instrumentSelectValue === 'custom' ? (
                    <label className="cs-config-field-wide">
                      Upstox instrument key
                      <input
                        defaultValue={config?.instrumentKey ?? ''}
                        placeholder="NSE_INDEX|Nifty 50"
                        onBlur={(e) => void saveConfig({ instrumentKey: e.target.value.trim() })}
                      />
                    </label>
                  ) : null}
                  <label>
                    Display symbol
                    <input
                      defaultValue={config?.symbol ?? 'NIFTY'}
                      onBlur={(e) => void saveConfig({ symbol: e.target.value.trim().toUpperCase() })}
                    />
                  </label>
                  <label>
                    Timeframe
                    <select
                      defaultValue={config?.timeframe ?? '15M'}
                      onChange={(e) => void saveConfig({ timeframe: e.target.value })}
                    >
                      {['1M', '5M', '15M', '30M', '1H', '4H', '1D'].map((tf) => (
                        <option key={tf} value={tf}>{tf}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Entry mode
                    <select
                      defaultValue={config?.entryMode ?? 'BREAKOUT'}
                      onChange={(e) => void saveConfig({ entryMode: e.target.value })}
                    >
                      <option value="BREAKOUT">Breakout</option>
                      <option value="RETEST">Retest</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="cs-config-block">
                <h3 className="cs-config-block-title"><MessageSquare size={14} /> Telegram alerts</h3>
                <div className="cs-config-grid">
                  <label className="cs-config-field-wide">
                    Telegram group
                    <select
                      value={config?.telegramChatId ?? ''}
                      onChange={(e) => void saveConfig({ telegramChatId: e.target.value })}
                    >
                      <option value="">Select a group…</option>
                      {telegramGroupOptions.map((row) => (
                        <option key={row.chatId} value={row.chatId}>{row.title}</option>
                      ))}
                    </select>
                    {groupsHint ? (
                      <span className="cs-config-hint">
                        {groupsHint}{' '}
                        <Link href="/telegram-signals">Open Telegram group signals</Link>
                      </span>
                    ) : (
                      <span className="cs-config-hint">Separate from Forex candlestick — pick any group for NSE alerts.</span>
                    )}
                  </label>
                  <IndiaConfigToggle
                    label="Telegram notifications"
                    hint="Master switch for this India strategy."
                    checked={config?.notificationsEnabled !== false}
                    onChange={(v: boolean) => void saveConfig({ notificationsEnabled: v })}
                  />
                  <IndiaConfigToggle
                    label="ITM options in Telegram"
                    hint="BUY → ITM CE strike · SELL → ITM PE strike (manual options only)."
                    checked={config?.optionsItmAlerts !== false}
                    onChange={(v: boolean) => void saveConfig({ optionsItmAlerts: v })}
                  />
                  <label>
                    Option strike step (optional)
                    <input
                      type="number"
                      min={1}
                      step={1}
                      placeholder="Nifty 50 · Sensex 100"
                      defaultValue={config?.optionStrikeStep ?? ''}
                      onBlur={(e) => {
                        const raw = e.target.value.trim();
                        if (raw === '') {
                          void saveConfig({ optionStrikeStep: undefined });
                          return;
                        }
                        const n = Number.parseInt(raw, 10);
                        if (Number.isFinite(n) && n > 0) void saveConfig({ optionStrikeStep: n });
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            {saving ? <p className="secure-note"><LoaderCircle size={14} className="spin" /> Saving…</p> : null}
            {error ? <p className="form-error">{error}</p> : null}
            <div className="cs-config-actions">
              <button
                type="button"
                className="submit-button"
                onClick={() => void saveConfig({ enabled: !config?.enabled })}
              >
                {config?.enabled ? 'Disable scanner' : 'Enable scanner'}
              </button>
            </div>
          </form>
        </section>

        <IndiaSignalsColumn detail={detail} signals={signals} />
      </div>
    </div>
  );
}

function IndiaConfigToggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="fusion-toggle-item cs-config-toggle-item">
      <div className="fusion-toggle-copy">
        <span className="toggle-label">{label}</span>
        <span className="toggle-hint">{hint}</span>
      </div>
      <label className="switch" aria-label={label}>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="switch-slider" />
      </label>
    </div>
  );
}

function IndiaSignalsColumn({
  detail,
  signals,
}: {
  detail: StrategyCard | null;
  signals: SignalRow[];
}) {
  return (
    <div className="cs-signals-column">
      <section className="section-panel cs-detail-metrics">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">LIVE SNAPSHOT</span>
            <h2>Performance</h2>
          </div>
        </div>
        <div className="fusion-stat-row">
          <IndiaStatChip icon={<Radio size={18} />} label="Signals" value={detail?.performance?.totalSignals ?? 0} />
          <IndiaStatChip icon={<BarChart3 size={18} />} label="Trades" value={detail?.performance?.totalTrades ?? 0} />
          <IndiaStatChip icon={<TrendingUp size={18} />} label="Wins" value={detail?.performance?.wins ?? 0} tonePos />
          <IndiaStatChip icon={<TrendingDown size={18} />} label="Losses" value={detail?.performance?.losses ?? 0} toneNeg />
          <IndiaStatChip
            icon={<CandlestickChart size={18} />}
            label="Net P&L (pts)"
            value={Number(detail?.performance?.netPnlPoints ?? 0).toFixed(2)}
          />
        </div>
        {detail?.activeSignal ? (
          <IndiaActiveSignalCard sig={detail.activeSignal} />
        ) : (
          <p className="secure-note" style={{ marginTop: 10 }}>No open setup — scanner runs during NSE cash hours.</p>
        )}
      </section>

      <section className="section-panel strategy-results-panel cs-signals-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">SIGNAL HISTORY</span>
            <h2>Recent signals</h2>
          </div>
        </div>
        {signals.length === 0 ? (
          <p className="secure-note">No signals yet for this strategy.</p>
        ) : (
          <IndiaSignalTable signals={signals} />
        )}
      </section>
    </div>
  );
}

function IndiaStatChip({
  icon,
  label,
  value,
  tonePos,
  toneNeg,
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
  tonePos?: boolean;
  toneNeg?: boolean;
}) {
  const cls = ['suite-stat-chip', tonePos ? 'tone-pos' : '', toneNeg ? 'tone-neg' : ''].filter(Boolean).join(' ');
  return (
    <div className={cls}>
      {icon}
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

function IndiaActiveSignalCard({
  sig,
}: {
  sig: NonNullable<StrategyCard['activeSignal']>;
}) {
  return (
    <div className="cs-active-signal-card">
      <h4>Active setup</h4>
      <div className="cs-active-signal-grid">
        <span>Status<strong>{sig.status?.replaceAll('_', ' ')}</strong></span>
        <span>Entry<strong>{sig.entryPrice}</strong></span>
        <span>Stop loss<strong>{sig.stopLoss}</strong></span>
        <span>Take profit<strong>{sig.finalTakeProfit}</strong></span>
        <span>SL buffer<strong>{sig.slBufferPips} pts</strong></span>
      </div>
    </div>
  );
}

function IndiaSignalTable({ signals }: { signals: SignalRow[] }) {
  return (
    <div className="bt-table-wrap">
      <table className="bt-table">
        <thead>
          <tr>
            <th>Time</th>
            <th>Side</th>
            <th>Status</th>
            <th>Entry</th>
            <th>SL</th>
            <th>TP</th>
            <th>Buffer</th>
          </tr>
        </thead>
        <tbody>
          {signals.map((row) => (
            <tr key={row.signalId}>
              <td>{formatIst(row.signalTime)}</td>
              <td className={row.signalType === 'BUY' ? 'pos' : 'neg'}>{row.signalType}</td>
              <td>{row.status.replaceAll('_', ' ')}</td>
              <td>{row.entryPrice}</td>
              <td>{row.stopLoss}</td>
              <td>{row.finalTakeProfit}</td>
              <td>{row.slBufferPips}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function formatIst(unixSec: number): string {
  if (!unixSec) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(unixSec * 1000));
}