'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowLeft, BarChart3, BellRing, ChevronRight, Download, FileImage, FlaskConical, LoaderCircle, Lock, Plus, Search, Send, Trash2,
} from 'lucide-react';
import { istTime } from '@/lib/india-auto-trade';
import { istToday } from '@/lib/india-strategies';
import {
  forexAlertsApi as api, forexSignalStatus, freeStepText, pipsText, timeframeLabel, type ForexAlertSetting, type ForexAlertSignal,
  type ForexAlertsOverview, type ForexCombo, type ForexDailyReport, type ForexStrategy,
} from '@/lib/forex-alerts';
import { PLAN_FEATURE_LABELS, usePlanAccess, type PlanFeature } from '@/lib/plan-access';
import { useOwnerAccess } from '@/lib/owner-access';
import { parseGroupList, tgFetchJson } from '@/lib/telegram-group-signals-fetch';
import { SlTrailSelect } from '@/components/sl-trail-select';
import { CandlestickReportsView } from './candlestick-strategies-panel';
import { Card } from './india-auto-trade-panel';
import { StrategyLab } from './strategy-lab';
import { YearResultBox, YearSortSelect } from './year-result';
import { sortByYear, useYearResults, YEAR_NOTES, type YearResult, type YearSort } from '@/lib/year-results';
import { TelegramOnly } from './telegram-only';
import { TelegramChatSelect, type TelegramChat } from './telegram-chat-select';

export const FOREX_STRATEGIES_PATH = '/forex/strategies';

const REFRESH_MS = 10_000;
const SAMPLE_DONE = 'Sample messages sent. Check Telegram (they arrive about one a second).';
type Tab = 'alerts' | 'strategies' | 'recent';
type Filter = 'all' | 'engine' | 'candlestick';
type Act = (path: string, method: string, body?: unknown, done?: string) => Promise<boolean>;

const price = (value?: number) => (value === undefined ? '—' : value.toLocaleString('en-US', { maximumFractionDigits: 5 }));
const pipsTone = (value: number) => ({ color: value > 0 ? 'var(--mint)' : value < 0 ? 'var(--red)' : undefined });
const sideText = (side: string) => (side === 'BOTH' ? 'Buy / Sell' : side === 'BUY' ? 'Buy' : 'Sell');
const sideClass = (side: string) => (side === 'BUY' ? 'ia-side-ce' : side === 'SELL' ? 'ia-side-pe' : 'ia-side-both');
const kindText = (kind: ForexStrategy['kind']) => (kind === 'candlestick' ? 'Candlestick' : 'Engine');

/**
 * Forex Strategies: every forex and gold strategy of the backtest list on one page (it replaced /strategies and
 * /candlestick-strategies), with Telegram alerts for each: the paid group gets the signal card and its replies, the
 * free group only the entry and the moves after it. A strategy's own page adds its backtest and parameters.
 */
export function ForexStrategiesPanel() {
  const pathname = usePathname() ?? '';
  const tail = pathname.startsWith(`${FOREX_STRATEGIES_PATH}/`) ? decodeURIComponent(pathname.slice(FOREX_STRATEGIES_PATH.length + 1).split('/')[0]) : '';
  if (tail === 'reports') {
    return (
      <div className="ia-page">
        <BackLink />
        <Gate feature="candlestick"><CandlestickReportsView /></Gate>
      </div>
    );
  }
  return <ForexAlertsPage focus={tail} />;
}

/** Each part needs its own plan feature. */
function Gate({ feature, children }: { feature: PlanFeature; children: ReactNode }) {
  const access = usePlanAccess();
  if (access.allows(feature)) return <>{children}</>;
  return (
    <p className="form-error">
      <Lock size={14} /> <b>{PLAN_FEATURE_LABELS[feature]}</b> is not included in your plan. <Link href={`/billing?feature=${feature}`}>Open Billing</Link>
    </p>
  );
}

function BackLink() {
  return (
    <Link className="secure-note strategy-chart-link" href={FOREX_STRATEGIES_PATH}>
      <ArrowLeft size={14} /> All forex strategies
    </Link>
  );
}

/** The overview, refreshed every 10 seconds, and the user's Telegram groups. */
function useForexAlerts() {
  const [data, setData] = useState<ForexAlertsOverview | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [groups, setGroups] = useState<TelegramChat[] | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<ForexAlertsOverview>(''));
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load Forex Strategies.');
    }
  }, []);

  useEffect(() => {
    void tgFetchJson('groups')
      .then(({ ok, payload }) => setGroups(ok ? parseGroupList(payload).map(({ chatId, title }) => ({ chatId, title })) : []))
      .catch(() => setGroups([]));
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => { if (!document.hidden) void load(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const act: Act = async (path, method, body, done) => {
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      await api(path, method, body);
      await load();
      if (done) setNotice(done);
      return true;
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Request failed.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  /** One alert per strategy and symbol; shows what was added and why anything was not. */
  async function addMany(rows: ForexCombo[], skipped: string[], extra: Record<string, unknown>, candleExtra?: Record<string, unknown>) {
    setActionError('');
    setNotice('');
    if (rows.length === 0) {
      setActionError(skipped.length ? `Nothing added: ${skipped.join("; ")}.` : 'Tick at least one strategy and one symbol.');
      return;
    }
    setBusy(true);
    const added: string[] = [];
    const failed: string[] = [];
    try {
      for (const row of rows) {
        try {
          await api('settings', 'POST', {
            strategyId: row.strategyId, symbol: row.symbol, timeframe: row.timeframe, ...extra, ...(row.candle ? candleExtra : {}),
          });
          added.push(`${row.name} ${row.symbol} ${timeframeLabel(row.timeframe)}`);
        } catch (error) {
          failed.push(`${row.name} ${row.symbol}: ${error instanceof Error ? error.message : 'failed'}`);
        }
      }
      await load();
      if (added.length) setNotice(`Added ${added.length} alert${added.length === 1 ? '' : 's'}: ${added.join(', ')}. Alerts start from the next candle.`);
      const problems = [...failed, ...skipped.map((one) => `Skipped ${one}`)];
      setActionError(problems.join(' · '));
    } finally {
      setBusy(false);
    }
  }

  return { data, loadError, actionError, notice, busy, groups, act, addMany };
}

function ForexAlertsPage({ focus }: { focus: string }) {
  const { telegram } = useOwnerAccess();
  const state = useForexAlerts();
  const { data, loadError, actionError, notice, busy, groups, act, addMany } = state;
  const [tab, setTab] = useState<Tab>('alerts');
  const [picked, setPicked] = useState('');

  if (!data) {
    return loadError
      ? <p className="form-error">{loadError}</p>
      : <p className="secure-note"><LoaderCircle size={14} className="spin" /> Loading forex strategies…</p>;
  }

  const strategy = focus ? data.options.strategies.find((s) => s.id === focus) : undefined;
  if (focus && !strategy) {
    return (
      <div className="ia-page">
        <BackLink />
        <p className="form-error">This strategy was not found.</p>
      </div>
    );
  }

  const messages = (
    <>
      {actionError ? <p className="form-error">{actionError}</p> : null}
      {notice ? <p className="secure-note">{notice}</p> : null}
      {loadError ? <p className="form-error">{loadError}</p> : null}
    </>
  );

  if (strategy) {
    const rows = data.settings.filter((row) => row.strategyId === strategy.id);
    return (
      <div className="ia-page">
        <BackLink />
        <Upsell data={data} />
        <StrategyHead strategy={strategy} data={data} busy={busy} act={act} />
        {messages}
        <div className="ia-grid">
          <Card title="Alerts of this strategy" count={rows.length} note={strategy.kind === 'candlestick' ? 'Card · active · TP1 · exit' : 'Active · TP1 · exit'}>
            {rows.length === 0 ? <p className="ia-empty">No alert yet. Pick the symbols in the form.</p> : (
              <div className="ia-rows">
                {rows.map((row) => <AlertRow key={row.id} row={row} data={data} busy={busy} act={act} groups={groups ?? []} />)}
              </div>
            )}
          </Card>
          <div className="ia-col">
            <Card title="Add an alert">
              <AddAlert data={data} busy={busy} addMany={addMany} groups={groups ?? []} only={strategy} />
            </Card>
          </div>
        </div>
        {strategy.kind === 'engine' ? (
          <Gate feature="auto_trade"><StrategyLab strategyId={strategy.id} /></Gate>
        ) : null}
      </div>
    );
  }

  const on = data.settings.filter((row) => row.enabled).length;
  const live = data.signals.filter((s) => s.status === 'WAITING' || s.status === 'OPEN').length;
  const chatSet = Boolean(data.channel.telegramChatId);
  const freePrices = data.feedSource === 'FREE';
  const pricesOn = data.feedConnected || freePrices;
  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'alerts', label: 'My alerts', count: data.settings.length },
    { id: 'strategies', label: 'All strategies', count: data.options.strategies.length },
    { id: 'recent', label: 'Recent alerts', count: data.signals.length },
  ];
  const addFor = (id: string) => {
    setPicked(id);
    setTab('alerts');
  };

  return (
    <div className="ia-page">
      <Upsell data={data} />
      <section className="ia-bar">
        <div className="ia-bar-title">
          <h1>Forex Strategies</h1>
          <div className="ia-bar-pills">
            <span className={`ia-pill ${pricesOn ? 'ia-pill-ok' : 'ia-pill-bad'}`}>
              <span className={`ia-dot ${pricesOn ? 'ia-dot-live' : 'ia-dot-off'}`} /> {freePrices ? 'Free prices on' : data.feedConnected ? 'MT5 prices on' : 'Prices off'}
            </span>
            <TelegramOnly>
              <span className={`ia-pill ${chatSet ? 'ia-pill-ok' : 'ia-pill-bad'}`}>
                <BellRing size={12} /> {chatSet ? 'Telegram set' : 'No Telegram chat'}
              </span>
            </TelegramOnly>
          </div>
        </div>
        <dl className="ia-bar-stats">
          <div><dt>Alerts on</dt><dd>{on}</dd></div>
          <div><dt>Waiting · open</dt><dd>{live}</dd></div>
          <div><dt>Strategies</dt><dd>{data.options.strategies.length}</dd></div>
        </dl>
      </section>

      {freePrices ? (
        <p className="ia-muted">
          MT5 prices are not available, so alerts use free prices. They can differ a little from your broker, and no MT5 order is
          placed from them. MT5 is used again as soon as it is back.
        </p>
      ) : null}

      {messages}

      <div className="fx-toolbar">
        <nav className="ia-tabs" role="tablist" aria-label="Forex Strategies">
          {tabs.map(({ id, label, count }) => (
            <button
              key={id} type="button" role="tab" aria-selected={tab === id}
              className={`ia-tab ${tab === id ? 'ia-tab-on' : ''}`} onClick={() => setTab(id)}
            >
              {label}{count ? <span className="ia-count">{count}</span> : null}
            </button>
          ))}
        </nav>
        <Link className="connect-button" href={`${FOREX_STRATEGIES_PATH}/reports`}>
          <BarChart3 size={14} /> Candlestick history
        </Link>
      </div>

      {tab === 'alerts' ? (
        <div className="ia-grid" role="tabpanel">
          <Card title="My alerts" count={data.settings.length} note={telegram ? 'Signal · active · TP1 · exit on Telegram' : 'Signal · active · TP1 · exit'}>
            {data.settings.length === 0 ? (
              <p className="ia-empty">No alert yet. Pick strategies and symbols in the form.</p>
            ) : (
              <div className="ia-rows">
                {data.settings.map((row) => <AlertRow key={row.id} row={row} data={data} busy={busy} act={act} groups={groups ?? []} />)}
              </div>
            )}
          </Card>
          <div className="ia-col">
            <TelegramOnly><TelegramCard data={data} busy={busy} act={act} groups={groups} /></TelegramOnly>
            <ReportCard data={data} />
            <Card title="Add an alert">
              <AddAlert key={picked} data={data} busy={busy} addMany={addMany} groups={groups ?? []} initial={picked} />
            </Card>
          </div>
        </div>
      ) : null}

      {tab === 'strategies' ? (
        <AllStrategies
          data={data} onAdd={addFor} sampleBlocked={busy || !chatSet || !data.telegramConfigured}
          onSample={(id) => void act('test', 'POST', { strategyId: id }, SAMPLE_DONE)}
        />
      ) : null}

      {tab === 'recent' ? <RecentAlerts signals={data.signals} /> : null}
    </div>
  );
}

function Upsell({ data }: { data: ForexAlertsOverview }) {
  if (data.planAllowed) return null;
  return (
    <div className="ia-upsell">
      <div>
        <strong>Forex strategy alerts are not in your plan.</strong>
        <span>You can look at the strategies. To receive alerts, upgrade under Billing.</span>
      </div>
      <Link className="ia-btn ia-btn-primary" href="/billing?feature=candlestick">See plans</Link>
    </div>
  );
}

function StrategyHead({ strategy, data, busy, act }: { strategy: ForexStrategy; data: ForexAlertsOverview; busy: boolean; act: Act }) {
  const chatSet = Boolean(data.channel.telegramChatId);
  return (
    <section className="ia-bar">
      <div className="ia-bar-title">
        <h1>{strategy.name} <span className="ia-code" title="Name in Telegram alerts">#{strategy.code}</span></h1>
        <div className="ia-bar-pills">
          <span className={`fx-kind ${strategy.kind === 'candlestick' ? 'fx-kind-candle' : ''}`}>{kindText(strategy.kind)}</span>
          <span className={`ia-side ${sideClass(strategy.side)}`}>{sideText(strategy.side)}</span>
          <span className="ia-muted">{strategy.timeframes.map(timeframeLabel).join(' · ')} · {strategy.symbols.join(', ')}</span>
        </div>
        {strategy.summary ? <p className="ia-muted fx-note">{strategy.summary}</p> : null}
      </div>
      <TelegramOnly>
        <button
          type="button" className="ia-btn ia-btn-sm" disabled={busy || !chatSet || !data.telegramConfigured}
          title={chatSet ? 'Every message of this strategy, with made-up levels' : 'Save a default Telegram group first'}
          onClick={() => void act('test', 'POST', { strategyId: strategy.id }, SAMPLE_DONE)}
        >
          <FlaskConical size={13} /> Send sample
        </button>
      </TelegramOnly>
    </section>
  );
}

function AlertRow({ row, data, busy, act, groups }: {
  row: ForexAlertSetting; data: ForexAlertsOverview; busy: boolean; act: Act; groups: TelegramChat[];
}) {
  const [editChat, setEditChat] = useState(false);
  const [chat, setChat] = useState(row.telegramChatId);
  const strategy = data.options.strategies.find((s) => s.id === row.strategyId);
  const chatName = (id: string) => groups.find((g) => g.chatId === id)?.title ?? id;
  const rate = row.stats.closed ? Math.round((100 * row.stats.wins) / row.stats.closed) : 0;
  const blocked = !row.enabled && !data.planAllowed;
  async function saveChat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await act(`settings/${row.id}`, 'PATCH', { telegramChatId: chat.trim() }, 'Chat saved.')) setEditChat(false);
  }
  return (
    <article className={`ia-srow ${row.enabled ? 'ia-srow-on' : ''}`}>
      <button
        type="button" role="switch" aria-checked={row.enabled} className="ia-switch"
        aria-label={`${row.enabled ? 'Switch off' : 'Switch on'} ${row.strategyName} ${row.symbol}`}
        disabled={busy || blocked} title={blocked ? 'Not in your plan' : undefined}
        onClick={() => void act(`settings/${row.id}`, 'PATCH', { enabled: !row.enabled })}
      >
        <span />
      </button>
      <div className="ia-srow-name">
        <Link href={`${FOREX_STRATEGIES_PATH}/${encodeURIComponent(row.strategyId)}`} className="fx-row-link">
          <strong>{row.strategyName}{strategy ? <span className="ia-code"> #{strategy.code}</span> : null}</strong>
        </Link>
        <span>
          <span className="ia-ix">{row.symbol}</span>
          {timeframeLabel(row.timeframe)}
          {row.mt5AutoTrade ? (
            <>
              <span className="fx-mt5" title="Places the order on your MT5 account">MT5 · {row.lots} lot</span>
              <button
                type="button" className={`ins-free-chip ${row.slTrail ? 'ins-free-on' : ''}`} disabled={busy} aria-pressed={Boolean(row.slTrail)}
                title="MT5 order: halfway to the target 50% closes and the SL moves to the entry; 0.01 lot is held and only its SL moves"
                onClick={() => void act(`settings/${row.id}`, 'PATCH', { slTrail: !row.slTrail })}
              >
                SL trail {row.slTrail ? 'on' : 'off'}
              </button>
            </>
          ) : null}
          <TelegramOnly>
            <button type="button" className="ins-chat-link" onClick={() => setEditChat((open) => !open)}>
              {row.telegramChatId ? chatName(row.telegramChatId) : 'Default group'}
            </button>
            {data.channel.freeChatId ? (
              <button
                type="button" className={`ins-free-chip ${row.sendFree ? 'ins-free-on' : ''}`} disabled={busy}
                aria-pressed={row.sendFree} title="Entries also go to the free group (no SL or targets)"
                onClick={() => void act(`settings/${row.id}`, 'PATCH', { sendFree: !row.sendFree })}
              >
                Free {row.sendFree ? 'on' : 'off'}
              </button>
            ) : null}
          </TelegramOnly>
        </span>
      </div>
      <div className="ia-srow-nums">
        <div className="ia-srow-num"><span>Pips</span><strong style={pipsTone(row.stats.pips)}>{pipsText(row.stats.pips)}</strong></div>
        <div className="ia-srow-num"><span>Closed · win</span><strong>{row.stats.closed}{row.stats.closed ? ` · ${rate}%` : ''}</strong></div>
      </div>
      <div className="ia-srow-actions">
        <TelegramOnly>
          <button
            type="button" className="ia-icon-btn" disabled={busy || !data.telegramConfigured || !(row.telegramChatId || data.channel.telegramChatId)}
            aria-label={`Send sample messages of ${row.strategyName}`} title="Send sample messages"
            onClick={() => void act('test', 'POST', {
              strategyId: row.strategyId, symbol: row.symbol, timeframe: row.timeframe,
              ...(row.telegramChatId ? { telegramChatId: row.telegramChatId } : {}),
            }, SAMPLE_DONE)}
          >
            <FlaskConical size={13} />
          </button>
        </TelegramOnly>
        <button
          type="button" className="ia-icon-btn" disabled={busy}
          aria-label={`Remove ${row.strategyName} ${row.symbol}`} title="Remove"
          onClick={() => void act(`settings/${row.id}`, 'DELETE')}
        >
          <Trash2 size={13} />
        </button>
      </div>
      {row.lastError ? <p className="ia-error ia-srow-error">{row.lastError}</p> : null}
      {editChat ? (
        <form className="ins-chat-form" onSubmit={(event) => void saveChat(event)}>
          <TelegramChatSelect value={chat} onChange={setChat} groups={groups} emptyLabel="Default group" label="Telegram group for this alert" />
          <button type="submit" className="ia-btn ia-btn-sm" disabled={busy}>Save</button>
        </form>
      ) : null}
    </article>
  );
}

function TelegramCard({ data, busy, act, groups }: { data: ForexAlertsOverview; busy: boolean; act: Act; groups: TelegramChat[] | null }) {
  const [chat, setChat] = useState(data.channel.telegramChatId);
  const [freeChat, setFreeChat] = useState(data.channel.freeChatId);
  const [link, setLink] = useState(data.channel.premiumLink);
  return (
    <Card title="Telegram">
      {!data.telegramConfigured ? <p className="ia-error">Telegram is not set up on the server yet. Alerts cannot be sent.</p> : null}
      <form
        className="ins-telegram"
        onSubmit={(event) => {
          event.preventDefault();
          void act('channel', 'PUT', { telegramChatId: chat, freeChatId: freeChat, premiumLink: link.trim() }, 'Telegram groups saved.');
        }}
      >
        <label>
          Default (paid) group
          <TelegramChatSelect value={chat} onChange={setChat} groups={groups ?? []} emptyLabel="Select a group…" label="Default Telegram group" />
          <small>
            {groups && groups.length === 0
              ? <>No groups found. Connect Telegram and tap Sync groups under <Link href="/forex/telegram-auto-trade">Telegram auto trade</Link>, or enter a chat ID.</>
              : 'Gets the full signal: entry, SL, TP1, TP2 and every update. The bot must be in the group.'}
          </small>
        </label>
        <label>
          Free group (entry only)
          <TelegramChatSelect value={freeChat} onChange={setFreeChat} groups={groups ?? []} emptyLabel="No free group" label="Free Telegram group" />
          <small>
            Gets only the entry, without SL or targets, once price is $2 (gold) or 10 pips (pairs) past it; then a &ldquo;++&rdquo; reply at every
            further step until TP2.
          </small>
        </label>
        <label>
          Premium group link
          <input
            type="url" value={link} onChange={(event) => setLink(event.target.value)} placeholder="https://t.me/+…" maxLength={200}
            pattern="https://.*" aria-label="Premium group join link"
          />
          <small>Shown in the free group as &ldquo;Join premium&rdquo;.</small>
        </label>
        <div className="ins-telegram-actions">
          <button type="submit" className="ia-btn ia-btn-primary ia-btn-sm" disabled={busy}>Save</button>
          <button
            type="button" className="ia-btn ia-btn-sm" disabled={busy || !chat.trim() || !data.telegramConfigured}
            onClick={() => void act('test', 'POST', { telegramChatId: chat.trim() }, 'Test message sent. Check Telegram.')}
          >
            <Send size={13} /> Send test
          </button>
        </div>
      </form>
    </Card>
  );
}

/** The daily pips picture: sent to the default group at 11:30 PM IST on weekdays, and here for any day. */
function ReportCard({ data }: { data: ForexAlertsOverview }) {
  const [day, setDay] = useState(istToday());
  const [report, setReport] = useState<ForexDailyReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function show(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      setReport(await api<ForexDailyReport>(`report/${day}`));
    } catch (err) {
      setReport(null);
      setError(err instanceof Error ? err.message : 'Could not make the report.');
    } finally {
      setLoading(false);
    }
  }
  const src = report ? `data:image/png;base64,${report.png}` : '';
  const sentToday = data.channel.reportDay === istToday();
  return (
    <Card title="Daily report" note="Pips picture of the alerts">
      <TelegramOnly>
        <p className="ia-muted ins-report-note">
          Sent to the default group at 11:30 PM IST, Monday to Friday.{sentToday ? ' Today’s report was sent.' : ''}
        </p>
      </TelegramOnly>
      <TelegramOnly>{data.channel.reportError ? <p className="ia-error">{data.channel.reportError}</p> : null}</TelegramOnly>
      <form className="ins-report-form" onSubmit={(event) => void show(event)}>
        <input type="date" value={day} max={istToday()} onChange={(event) => setDay(event.target.value)} aria-label="Report day" required />
        <button type="submit" className="ia-btn ia-btn-sm" disabled={loading || !day}>
          {loading ? <LoaderCircle size={13} className="spin" /> : <FileImage size={13} />} Show
        </button>
        {report ? (
          <a className="ia-btn ia-btn-primary ia-btn-sm" href={src} download={report.filename}>
            <Download size={13} /> Download PNG
          </a>
        ) : null}
      </form>
      {error ? <p className="ia-error">{error}</p> : null}
      {report ? (
        report.rows === 0 && report.cancelled === 0
          ? <p className="ia-empty">No alert on this day.</p>
          : <img className="ins-report-img" src={src} alt={`Daily report of ${report.day}`} />
      ) : null}
    </Card>
  );
}

/**
 * Strategies (each with its timeframe) × symbols in one go. A strategy that is not made for a symbol (gold-only
 * engines) is skipped for it. MT5 auto trade is offered for candlestick patterns; the engines trade from Auto trade.
 */
function AddAlert({ data, busy, addMany, groups, initial, only }: {
  data: ForexAlertsOverview; busy: boolean; groups: TelegramChat[]; initial?: string; only?: ForexStrategy;
  addMany: (rows: ForexCombo[], skipped: string[], extra: Record<string, unknown>, candleExtra?: Record<string, unknown>) => Promise<void>;
}) {
  const strategies = only ? [only] : data.options.strategies;
  const [chosen, setChosen] = useState<string[]>(() => [only?.id ?? (initial && strategies.some((s) => s.id === initial) ? initial : strategies[0]?.id ?? '')]);
  const [frames, setFrames] = useState<Record<string, number>>({});
  const [symbols, setSymbols] = useState<string[]>(() => [(only ?? strategies.find((s) => s.id === initial))?.symbols[0] ?? data.options.symbols[0]]);
  const [query, setQuery] = useState('');
  const [chat, setChat] = useState('');
  const [sendFree, setSendFree] = useState(true);
  const [trade, setTrade] = useState(false);
  const [accountId, setAccountId] = useState(data.accounts[0]?.id ?? '');
  const [lots, setLots] = useState('0.01');
  const [slTrail, setSlTrail] = useState(false);

  const picked = strategies.filter((s) => chosen.includes(s.id));
  const anyCandle = picked.some((s) => s.kind === 'candlestick');
  const frameOf = (s: ForexStrategy) => frames[s.id] ?? s.timeframes[0];
  const text = query.trim().toLowerCase();
  const listed = text ? strategies.filter((s) => chosen.includes(s.id) || s.name.toLowerCase().includes(text) || s.code.toLowerCase().includes(text)) : strategies;
  const toggle = (list: string[], id: string, on: boolean) => (on ? [...list, id] : list.filter((one) => one !== id));

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const rows: ForexCombo[] = [];
    const skipped: string[] = [];
    for (const s of picked) {
      for (const symbol of symbols) {
        if (s.symbols.includes(symbol)) rows.push({ strategyId: s.id, name: s.name, symbol, timeframe: frameOf(s), candle: s.kind === 'candlestick' });
        else skipped.push(`${s.name} on ${symbol} (${s.symbols.join(', ')} only)`);
      }
    }
    const withTrade = trade && anyCandle;
    if (withTrade && !accountId) return addMany([], ['MT5 auto trade needs an MT5 account'], {});
    // Auto trade is for candlestick rows only; engine rows in the same batch are added as alerts.
    await addMany(rows, skipped, { sendFree, ...(chat ? { telegramChatId: chat } : {}) },
      withTrade ? { mt5AutoTrade: true, accountId, lots: Number(lots) || 0.01, ...(slTrail ? { slTrail: true } : {}) } : undefined);
  }

  return (
    <form className="cs-config-grid ia-form" onSubmit={(event) => void add(event)}>
      {only ? null : (
        <label className="fx-search cs-config-field-wide">
          <Search size={14} aria-hidden />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a strategy" aria-label="Find a strategy" />
        </label>
      )}
      <fieldset className="cs-config-field-wide ia-picks fx-picks">
        <legend>Strategies{chosen.length ? ` · ${chosen.length} selected` : ''}</legend>
        {listed.map((s) => {
          const checked = chosen.includes(s.id);
          return (
            <div key={s.id} className={`ia-pick ia-pick-strat ${checked ? 'ia-pick-on' : ''}`}>
              <label className="ia-pick-name" title={s.summary}>
                <input
                  type="checkbox" checked={checked} disabled={Boolean(only)}
                  onChange={(event) => setChosen((list) => toggle(list, s.id, event.target.checked))}
                />
                <span>
                  {s.name} <em className="ia-code">#{s.code}</em>
                  <small>{kindText(s.kind)}{s.symbols.length === 1 ? ` · ${s.symbols[0]} only` : ''}</small>
                </span>
              </label>
              <select
                value={frameOf(s)} disabled={!checked || s.timeframes.length === 1} aria-label={`${s.name} timeframe`}
                onChange={(event) => setFrames((all) => ({ ...all, [s.id]: Number(event.target.value) }))}
              >
                {s.timeframes.map((t) => <option key={t} value={t}>{timeframeLabel(t)}</option>)}
              </select>
            </div>
          );
        })}
        {chosen.length === 0 ? <small className="ia-picks-hint">Tick at least one strategy.</small> : null}
      </fieldset>
      <fieldset className="cs-config-field-wide ia-picks">
        <legend>Symbols{symbols.length ? ` · ${symbols.length} selected` : ''}</legend>
        <div className="fx-symbols">
          {data.options.symbols.map((symbol) => {
            const usable = picked.some((s) => s.symbols.includes(symbol));
            return (
              <label key={symbol} className={`fx-symbol ${symbols.includes(symbol) ? 'ia-pick-on' : ''} ${usable ? '' : 'fx-symbol-off'}`}>
                <input
                  type="checkbox" checked={symbols.includes(symbol)}
                  onChange={(event) => setSymbols((list) => toggle(list, symbol, event.target.checked))}
                />
                {symbol}
              </label>
            );
          })}
        </div>
      </fieldset>
      <TelegramOnly>
        <label className="cs-config-field-wide">
          Telegram group
          <TelegramChatSelect value={chat} onChange={setChat} groups={groups} emptyLabel="Default group" label="Telegram group for these alerts" />
        </label>
        {data.channel.freeChatId ? (
          <label className="cs-config-check cs-config-field-wide">
            <span>
              <input type="checkbox" checked={sendFree} onChange={(event) => setSendFree(event.target.checked)} />{' '}
              Also send entries to the free group
            </span>
            <small>
              Entry only, without SL or targets, once price is {symbols.length === 1 ? freeStepText(symbols[0]) : '$2 (gold) or 10 pips'} past it; then
              &ldquo;++&rdquo; at every further step until TP2.
            </small>
          </label>
        ) : null}
      </TelegramOnly>
      {anyCandle ? (
        <>
          <label className="cs-config-check cs-config-field-wide">
            <span>
              <input type="checkbox" checked={trade} onChange={(event) => setTrade(event.target.checked)} />{' '}
              Also trade candlestick signals on MT5
            </span>
            <small>The order is placed on your account when the entry triggers. Engines trade from the Auto trade page.</small>
          </label>
          {trade ? (
            <>
              <label>
                MT5 account
                <select value={accountId} onChange={(event) => setAccountId(event.target.value)} aria-label="MT5 account">
                  {data.accounts.length === 0 ? <option value="">No MT5 account</option> : null}
                  {data.accounts.map((account) => <option key={account.id} value={account.id}>{account.label}</option>)}
                </select>
                {data.accounts.length === 0 ? <small>Connect one under <Link href="/brokers">Broker accounts</Link>.</small> : null}
              </label>
              <label>
                Lots
                <input type="number" min={0.01} max={100} step={0.01} value={lots} onChange={(event) => setLots(event.target.value)} aria-label="Lots" />
                <small>Only for the order; never shown in alerts.</small>
              </label>
              <SlTrailSelect value={slTrail} onChange={setSlTrail} minLot="0.01 lot" note="TP1 is halfway to the target. Only for the order, not the alerts." />
            </>
          ) : null}
        </>
      ) : null}
      <button type="submit" className="submit-button compact-submit ia-form-submit" disabled={busy || !data.planAllowed}>
        <Plus size={14} /> {trade && anyCandle ? 'Add alerts + MT5 trade' : 'Add alerts'}
      </button>
      {!data.planAllowed ? <small className="ia-muted ia-form-submit">Needs a plan with forex strategy alerts.</small> : null}
    </form>
  );
}

function AllStrategies({ data, onAdd, onSample, sampleBlocked }: {
  data: ForexAlertsOverview; onAdd: (id: string) => void; onSample: (id: string) => void; sampleBlocked: boolean;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const yearResults = useYearResults();
  const [sort, setSort] = useState<YearSort>('default');
  const all = data.options.strategies;
  const shown = useMemo(() => {
    const text = query.trim().toLowerCase();
    return all.filter((s) => (filter === 'all' || s.kind === filter)
      && (!text || s.name.toLowerCase().includes(text) || s.summary.toLowerCase().includes(text) || s.code.toLowerCase().includes(text)));
  }, [all, filter, query]);
  const candles = all.filter((s) => s.kind === 'candlestick').length;
  const filters: { id: Filter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: all.length },
    { id: 'engine', label: 'Gold & forex engines', count: all.length - candles },
    { id: 'candlestick', label: 'Candlestick', count: candles },
  ];
  return (
    <div className="ia-page" role="tabpanel">
      <div className="fx-toolbar">
        <nav className="ia-tabs" aria-label="Strategy groups">
          {filters.map(({ id, label, count }) => (
            <button key={id} type="button" aria-pressed={filter === id} className={`ia-tab ${filter === id ? 'ia-tab-on' : ''}`} onClick={() => setFilter(id)}>
              {label}<span className="ia-count">{count}</span>
            </button>
          ))}
        </nav>
        <label className="fx-search">
          <Search size={14} aria-hidden />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search strategies" aria-label="Search strategies" />
        </label>
        {yearResults ? <YearSortSelect value={sort} onChange={setSort} /> : null}
      </div>
      {yearResults ? <p className="ia-muted">{YEAR_NOTES.USD}</p> : null}
      {shown.length === 0 ? <p className="ia-empty">No strategy matches.</p> : (
        <div className="ia-strats">
          {sortByYear(shown, yearResults, 'USD', sort).map((s) => (
            <StrategyCard
              key={s.id} strategy={s} count={data.settings.filter((row) => row.strategyId === s.id).length}
              onAdd={() => onAdd(s.id)} onSample={() => onSample(s.id)} sampleBlocked={sampleBlocked} yearResults={yearResults}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function StrategyCard({ strategy, count, onAdd, onSample, sampleBlocked, yearResults }: {
  strategy: ForexStrategy; count: number; onAdd: () => void; onSample: () => void; sampleBlocked: boolean; yearResults: YearResult[] | null;
}) {
  return (
    <article className={`ia-strat fx-card ${count ? 'ia-strat-on' : ''}`}>
      <div className="ins-strat-head">
        <strong>{strategy.name}<span className="ia-code" title="Name in Telegram alerts"> #{strategy.code}</span></strong>
        <span className={`fx-kind ${strategy.kind === 'candlestick' ? 'fx-kind-candle' : ''}`}>{kindText(strategy.kind)}</span>
      </div>
      <p className="ia-strat-text fx-desc">{strategy.summary || 'Forex strategy.'}</p>
      <div className="ins-strat-meta">
        <span className={`ia-side ${sideClass(strategy.side)}`}>{sideText(strategy.side)}</span>
        <span>{strategy.timeframes.map(timeframeLabel).join(' · ')}</span>
        <span>{strategy.symbols.length === 1 ? `${strategy.symbols[0]} only` : `${strategy.symbols.length} symbols`}</span>
      </div>
      <YearResultBox results={yearResults} strategyId={strategy.id} currency="USD" />
      <div className="ins-strat-foot">
        <span className="ia-muted">{count ? `${count} alert${count === 1 ? '' : 's'} set` : 'No alert yet'}</span>
        <span className="ins-strat-actions">
          <TelegramOnly>
            <button
              type="button" className="ia-btn ia-btn-sm" onClick={onSample} disabled={sampleBlocked}
              title={sampleBlocked ? 'Save a default Telegram group first' : 'Every message of this strategy, with made-up levels'}
            >
              <FlaskConical size={13} /> Sample
            </button>
          </TelegramOnly>
          <button type="button" className="ia-btn ia-btn-sm" onClick={onAdd}><BellRing size={13} /> Add alert</button>
          <Link className="ia-btn ia-btn-sm" href={`${FOREX_STRATEGIES_PATH}/${encodeURIComponent(strategy.id)}`} aria-label={`Open ${strategy.name}`}>
            Open <ChevronRight size={13} />
          </Link>
        </span>
      </div>
    </article>
  );
}

function RecentAlerts({ signals }: { signals: ForexAlertSignal[] }) {
  return (
    <section className="section-panel ia-card" role="tabpanel">
      {signals.length === 0 ? <p className="ia-empty">No alert sent yet.</p> : (
        <div className="open-positions-table-wrap">
          <table className="open-positions-table ia-table">
            <thead><tr><th>Time</th><th>Strategy</th><th>Symbol</th><th>Entry · SL · TP1 / TP2</th><th>Status</th><th>Pips</th><th>High</th></tr></thead>
            <tbody>
              {signals.map((s) => {
                const status = forexSignalStatus(s);
                return (
                  <tr key={s.id}>
                    <td>{istTime(s.createdAt)}</td>
                    <td>{s.strategyName} <span className="ia-muted">{timeframeLabel(s.timeframe)}</span></td>
                    <td>
                      <span className="ia-optname">
                        <span className="ia-ix">{s.symbol}</span>
                        <span className={`ia-opt ${s.side === 'BUY' ? 'ia-opt-ce' : 'ia-opt-pe'}`}>{s.side}</span>
                      </span>
                    </td>
                    <td>{price(s.entry)} · {price(s.stop)} · {s.target1 === undefined ? '' : `${price(s.target1)} / `}{price(s.target)}</td>
                    <td>
                      <span className={`ia-reason ia-reason-${status.tone === 'live' ? 'good' : status.tone}`}>{status.label}</span>
                      {s.mt5Error ? <small className="ia-error" title={s.mt5Error}> MT5 failed</small> : null}
                    </td>
                    <td style={s.pips === undefined ? undefined : pipsTone(s.pips)}>{s.pips === undefined ? '—' : pipsText(s.pips)}</td>
                    <td>
                      {s.priceHigh === undefined ? <span className="ia-muted">—</span> : (
                        <span className="ip-high">{price(s.priceHigh)} <b>{pipsText(s.highPips ?? 0)}</b></span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {signals.length ? <p className="ia-muted ia-rows-note">Last 50 alerts. TP1 is a message only; trades close at TP2, SL or the Friday close.</p> : null}
    </section>
  );
}
