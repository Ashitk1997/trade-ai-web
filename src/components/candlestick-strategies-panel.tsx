'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  CandlestickChart,
  LoaderCircle,
  MessageSquare,
  Radio,
  Settings2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  apiErrorMessage,
  buildCandlestickConfigUpsertBody,
} from '@/lib/candlestick-strategies';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import { parseGroupList, tgFetchJson } from '@/lib/telegram-group-signals-fetch';
import { SymbolInput } from './symbol-input';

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
    symbol?: string;
    timeframe?: string;
    telegramChatId?: string;
    accountId?: string;
    entryMode?: string;
    mt5AutoTradeEnabled?: boolean;
    mt5Volume?: number;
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

export function CandlestickStrategiesPanel() {
  const pathname = usePathname() ?? '';
  const detailId = useMemo(() => {
    if (!pathname.includes('/candlestick-strategies/')) return null;
    if (pathname.endsWith('/reports')) return null;
    const tail = pathname.split('/candlestick-strategies/')[1]?.split('/')[0];
    return tail && STRATEGY_IDS.includes(tail as (typeof STRATEGY_IDS)[number]) ? tail : null;
  }, [pathname]);
  const isReports = pathname.endsWith('/candlestick-strategies/reports');

  if (isReports) return <CandlestickReportsView />;
  if (detailId) return <CandlestickDetailView strategyId={detailId} />;
  return <CandlestickListView />;
}

function CandlestickListView() {
  const [cards, setCards] = useState<StrategyCard[]>([]);
  const [combined, setCombined] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const details = await Promise.all(
        STRATEGY_IDS.map(async (id) => {
          const res = await fetch(`/api/candlestick-strategies/${id}`, { cache: 'no-store' });
          if (!res.ok) throw new Error(`Failed ${id}`);
          return res.json() as Promise<StrategyCard>;
        }),
      );
      setCards(details);
      const combRes = await fetch('/api/candlestick-strategies/combined/performance', { cache: 'no-store' });
      if (combRes.ok) {
        const comb = (await combRes.json()) as { combined?: Record<string, number> };
        setCombined(comb.combined ?? null);
      }
    } catch {
      setError('Could not load candlestick strategies.');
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
      await fetch(`/api/candlestick-strategies/${id}/config`, {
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
        <p className="secure-note"><LoaderCircle size={14} className="spin" /> Loading candlestick strategies…</p>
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
            <span className="eyebrow">PATTERN ENGINES</span>
            <h2>Candlestick suite</h2>
          </div>
          <Link className="connect-button" href="/candlestick-strategies/reports">
            <BarChart3 size={15} /> Daily reports
          </Link>
        </div>
        <p className="lab-strategy-desc">
          Six independent scanners — own Telegram group, signals, SL buffer by timeframe, and dynamic TP (RR 1:2 or swing).
        </p>

        {combined && (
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
        )}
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
                {card.config?.symbol ?? 'XAUUSD'} · {card.config?.timeframe ?? '15M'}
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
              {card.activeSignal && (
                <p className="secure-note">
                  Active {card.activeSignal.status} · Entry {card.activeSignal.entryPrice} · SL{' '}
                  {card.activeSignal.stopLoss} · TP {card.activeSignal.finalTakeProfit} · Buffer{' '}
                  {card.activeSignal.slBufferPips} pips
                </p>
              )}
              <Link className="secure-note strategy-chart-link" href={`/candlestick-strategies/${card.id}`}>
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

type BrokerAccountOption = {
  id: string;
  platform?: string;
  connectionStatus?: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
};

function CandlestickDetailView({ strategyId }: { strategyId: string }) {
  const [detail, setDetail] = useState<StrategyCard | null>(null);
  const [config, setConfig] = useState<StrategyCard['config']>({});
  const [signals, setSignals] = useState<SignalRow[]>([]);
  const [telegramGroups, setTelegramGroups] = useState<TelegramAlertGroup[]>([]);
  const [brokerAccounts, setBrokerAccounts] = useState<BrokerAccountOption[]>([]);
  const [groupsHint, setGroupsHint] = useState('');
  const [accountsHint, setAccountsHint] = useState('');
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
    setGroupsHint(
      rows.length === 0
        ? 'No groups yet — open Telegram group signals and tap Sync groups.'
        : '',
    );
  }, []);

  const loadBrokerAccounts = useCallback(async () => {
    try {
      const res = await fetch('/api/brokers/accounts', { cache: 'no-store', credentials: 'same-origin' });
      if (!res.ok) {
        setAccountsHint('Open Broker accounts to connect MT5.');
        return;
      }
      const rows = (await res.json()) as BrokerAccountOption[];
      if (!Array.isArray(rows)) {
        setAccountsHint('Could not load broker accounts.');
        return;
      }
      setBrokerAccounts(rows);
      const connected = rows.filter((a) => a.platform === 'MT5' && a.connectionStatus === 'CONNECTED');
      setAccountsHint(
        connected.length === 0
          ? 'No CONNECTED MT5 accounts — connect one under Broker accounts.'
          : '',
      );
    } catch {
      setAccountsHint('Could not load broker accounts.');
    }
  }, []);

  const load = useCallback(async () => {
    setError('');
    const [one, sigRes] = await Promise.all([
      fetch(`/api/candlestick-strategies/${strategyId}`, { cache: 'no-store' }),
      fetch(`/api/candlestick-strategies/${strategyId}/signals?limit=30`, { cache: 'no-store' }),
      loadTelegramGroups(),
      loadBrokerAccounts(),
    ]);
    if (one.ok) {
      const row = (await one.json()) as StrategyCard;
      setDetail(row);
      setConfig(row.config ?? {});
    }
    if (sigRes.ok) setSignals((await sigRes.json()) as SignalRow[]);
  }, [strategyId, loadTelegramGroups, loadBrokerAccounts]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveConfig(patch: Record<string, unknown>) {
    setSaving(true);
    setError('');
    try {
      const body = buildCandlestickConfigUpsertBody(
        (config ?? {}) as Record<string, unknown>,
        patch,
      );
      const res = await fetch(`/api/candlestick-strategies/${strategyId}/config`, {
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

  const selectedTelegramChatId = config?.telegramChatId ?? '';

  const connectedBrokerAccounts = useMemo(
    () => brokerAccounts.filter((a) => a.platform === 'MT5' && a.connectionStatus === 'CONNECTED'),
    [brokerAccounts],
  );

  const brokerAccountOptions = useMemo(() => {
    const rows = [...connectedBrokerAccounts];
    const saved = config?.accountId?.trim();
    if (saved && !rows.some((row) => row.id === saved)) {
      const savedMeta = brokerAccounts.find((row) => row.id === saved);
      rows.unshift(
        savedMeta ?? {
          id: saved,
          brokerName: 'Saved account',
          accountLogin: saved.slice(-6),
          connectionStatus: 'DISCONNECTED',
        },
      );
    }
    return rows;
  }, [brokerAccounts, config?.accountId, connectedBrokerAccounts]);

  const selectedAccountId = config?.accountId ?? '';

  const title = detail?.name ?? strategyId.replaceAll('_', ' ');

  return (
    <div className="strategy-lab-layout">
      <Link className="secure-note strategy-chart-link" href="/candlestick-strategies">
        <ArrowLeft size={14} /> All candlestick strategies
      </Link>

      <div className="cs-detail-workspace">
      <section className="section-panel strategy-config-panel">
        <div className="panel-heading panel-heading-stacked">
          <div>
            <span className="eyebrow">STRATEGY CONFIG</span>
            <h2>{title}</h2>
          </div>
          {config?.enabled ? (
            <span className="connect-button muted-connect">Scanner enabled</span>
          ) : (
            <span className="connect-button">Scanner off</span>
          )}
        </div>

        <form
          className="strategy-form cs-config-form"
          onSubmit={(e) => {
            e.preventDefault();
          }}
        >
          <div className="cs-config-status-row" aria-label="Runtime status">
            <span className={`cs-config-status-chip ${config?.enabled ? 'on' : ''}`}>
              <Radio size={12} /> Scanner {config?.enabled ? 'on' : 'off'}
            </span>
            <span className={`cs-config-status-chip ${config?.mt5AutoTradeEnabled ? 'on' : ''}`}>
              <TrendingUp size={12} /> MT5 {config?.mt5AutoTradeEnabled ? 'on' : 'off'}
            </span>
          </div>

          <div className="cs-config-blocks">
            <div className="cs-config-block">
              <h3 className="cs-config-block-title"><Settings2 size={14} /> Market</h3>
              <div className="cs-config-grid cs-config-grid-3">
                <label>
                  Symbol
                  <SymbolInput
                    defaultValue={config?.symbol ?? 'XAUUSD'}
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
              <h3 className="cs-config-block-title"><MessageSquare size={14} /> Alerts &amp; data</h3>
              <div className="cs-config-grid">
                <label className="cs-config-field-wide">
                  Telegram group
                  <select
                    value={selectedTelegramChatId}
                    onChange={(e) => void saveConfig({ telegramChatId: e.target.value })}
                  >
                    <option value="">Select a group…</option>
                    {telegramGroupOptions.map((row) => (
                      <option key={row.chatId} value={row.chatId}>
                        {row.title}
                      </option>
                    ))}
                  </select>
                  {groupsHint ? (
                    <span className="cs-config-hint">
                      {groupsHint}{' '}
                      <Link href="/telegram-signals">Open Telegram group signals</Link>
                    </span>
                  ) : (
                    <span className="cs-config-hint">
                      Same list as Telegram group signals. Bot must be in the group.
                    </span>
                  )}
                </label>
                <label className="cs-config-field-wide">
                  Broker account (MT5 connected)
                  <select
                    value={selectedAccountId}
                    onChange={(e) => void saveConfig({ accountId: e.target.value })}
                    disabled={brokerAccountOptions.length === 0}
                  >
                    <option value="">Select account…</option>
                    {brokerAccountOptions.map((account) => (
                      <option key={account.id} value={account.id}>
                        {brokerAccountLabel(account)}
                        {account.connectionStatus !== 'CONNECTED' ? ' · not connected' : ''}
                      </option>
                    ))}
                  </select>
                  {accountsHint ? (
                    <span className="cs-config-hint">
                      {accountsHint}{' '}
                      <Link href="/brokers/accounts">Broker accounts</Link>
                    </span>
                  ) : (
                    <span className="cs-config-hint">
                      CONNECTED MT5 only. Used for live candles and optional auto-trade.
                    </span>
                  )}
                </label>
              </div>
            </div>

            <div className="cs-config-block">
              <h3 className="cs-config-block-title"><TrendingUp size={14} /> MT5 execution</h3>
              <div className="fusion-toggle-item cs-config-toggle-item">
                <div className="fusion-toggle-copy">
                  <span className="toggle-label">Auto-trade on entry</span>
                  <span className="toggle-hint">Market order with signal SL/TP when entry triggers.</span>
                </div>
                <label className="switch" aria-label="MT5 auto-trade">
                  <input
                    type="checkbox"
                    checked={Boolean(config?.mt5AutoTradeEnabled)}
                    onChange={(e) => void saveConfig({ mt5AutoTradeEnabled: e.target.checked })}
                  />
                  <span className="switch-slider" />
                </label>
              </div>
              <div className="cs-config-grid">
                <label>
                  Volume (lots)
                  <input
                    type="number"
                    step="0.01"
                    min={0.01}
                    max={100}
                    defaultValue={config?.mt5Volume ?? 0.01}
                    disabled={!config?.mt5AutoTradeEnabled}
                    onBlur={(e) => {
                      const n = Number.parseFloat(e.target.value);
                      if (Number.isFinite(n)) void saveConfig({ mt5Volume: n });
                    }}
                  />
                </label>
              </div>
              {config?.mt5AutoTradeEnabled ? (
                <p className="cs-config-hint">
                  Enable scanner, allow trading on the broker account, and keep MT5 connected.
                </p>
              ) : null}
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
            <Link className="connect-button" href="/backtest">Run backtest</Link>
          </div>
        </form>
      </section>

      <div className="cs-signals-column">
        <section className="section-panel cs-detail-metrics">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">LIVE SNAPSHOT</span>
              <h2>Performance</h2>
            </div>
          </div>
          <div className="fusion-stat-row">
            <div className="suite-stat-chip">
              <Radio size={18} />
              <div>
                <span>Signals</span>
                <strong>{detail?.performance?.totalSignals ?? 0}</strong>
              </div>
            </div>
            <div className="suite-stat-chip">
              <BarChart3 size={18} />
              <div>
                <span>Trades</span>
                <strong>{detail?.performance?.totalTrades ?? 0}</strong>
              </div>
            </div>
            <div className="suite-stat-chip tone-pos">
              <TrendingUp size={18} />
              <div>
                <span>Wins</span>
                <strong>{detail?.performance?.wins ?? 0}</strong>
              </div>
            </div>
            <div className="suite-stat-chip tone-neg">
              <TrendingDown size={18} />
              <div>
                <span>Losses</span>
                <strong>{detail?.performance?.losses ?? 0}</strong>
              </div>
            </div>
            <div className="suite-stat-chip">
              <CandlestickChart size={18} />
              <div>
                <span>Net P&amp;L (pts)</span>
                <strong>{Number(detail?.performance?.netPnlPoints ?? 0).toFixed(2)}</strong>
              </div>
            </div>
          </div>
          {detail?.activeSignal ? (
            <div className="cs-active-signal-card">
              <h4>Active setup</h4>
              <div className="cs-active-signal-grid">
                <span>
                  Status
                  <strong>{detail.activeSignal.status?.replaceAll('_', ' ')}</strong>
                </span>
                <span>
                  Entry
                  <strong>{detail.activeSignal.entryPrice}</strong>
                </span>
                <span>
                  Stop loss
                  <strong>{detail.activeSignal.stopLoss}</strong>
                </span>
                <span>
                  Take profit
                  <strong>{detail.activeSignal.finalTakeProfit}</strong>
                </span>
                {detail.activeSignal.actualRiskReward != null ? (
                  <span>
                    R:R
                    <strong>{detail.activeSignal.actualRiskReward.toFixed(2)}</strong>
                  </span>
                ) : null}
                <span>
                  SL buffer
                  <strong>{detail.activeSignal.slBufferPips} pips</strong>
                </span>
              </div>
            </div>
          ) : (
            <p className="secure-note" style={{ marginTop: 10 }}>No open setup — scanner will list new patterns here.</p>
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
                      <td>{row.slBufferPips} pips</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      </div>
    </div>
  );
}

function CandlestickReportsView() {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetch('/api/candlestick-strategies/combined/daily-report', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d: { table?: string }) => setText(d.table ?? ''))
      .catch(() => setText('Could not load combined daily report.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="strategy-lab-layout">
      <Link className="secure-note strategy-chart-link" href="/candlestick-strategies">
        <ArrowLeft size={14} /> Back to strategies
      </Link>
      <section className="section-panel strategy-results-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">REPORTING</span>
            <h2>Combined daily report</h2>
          </div>
        </div>
        {loading ? (
          <p className="secure-note"><LoaderCircle size={14} className="spin" /> Loading…</p>
        ) : (
          <pre className="cs-report-pre">{text}</pre>
        )}
      </section>
    </div>
  );
}

function formatIst(unixSec: number): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(unixSec * 1000));
}