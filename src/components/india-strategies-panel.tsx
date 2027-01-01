'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { BellRing, Download, FileImage, FlaskConical, LoaderCircle, Plus, Send, Trash2 } from 'lucide-react';
import { istTime } from '@/lib/india-auto-trade';
import {
  alertsApi as api, istToday, signalStatus, type AlertSetting, type AlertsOverview, type AlertSignal, type AlertStrategy,
  type DailyReport,
} from '@/lib/india-strategies';
import { indiaApi } from '@/lib/india-auto-trade';
import {
  addForEach, changeEach, combos, joinResults, picksProblem, raisedNote, readIndexPicks, readStrategyPicks, rowBody, type Combo,
} from '@/lib/india-index-picks';
import { useOwnerAccess } from '@/lib/owner-access';
import { parseGroupList, tgFetchJson } from '@/lib/telegram-group-signals-fetch';
import { IndexPicker, StrategyPicker } from './india-index-picker';
import { pickerNotes } from './india-strategy-fields';
import { Card } from './india-auto-trade-panel';
import { YearResultBox, YearSortSelect } from './year-result';
import { sortByYear, useYearResults, YEAR_NOTES, type YearResult, type YearSort } from '@/lib/year-results';
import { TelegramOnly } from './telegram-only';
import { BulkLine } from './india-bulk';
import { TelegramChatSelect, type TelegramChat } from './telegram-chat-select';

const REFRESH_MS = 10_000;
type Tab = 'alerts' | 'strategies' | 'recent';

const sideLabel = (side: string) => (side === 'BUY' ? 'CE' : side === 'SELL' ? 'PE' : 'CE / PE');
const sideClass = (side: string) => (side === 'BUY' ? 'ia-side-ce' : side === 'SELL' ? 'ia-side-pe' : 'ia-side-both');
const num = (value?: number) => (value === undefined ? '—' : value.toLocaleString('en-IN', { maximumFractionDigits: 2 }));
const pointsText = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${num(Math.abs(value))} pts`;
const pointsTone = (value: number) => ({ color: value > 0 ? 'var(--mint)' : value < 0 ? 'var(--red)' : undefined });
const SAMPLE_DONE = 'Sample messages sent. Check Telegram (they arrive about one a second).';

/** India Index Strategies: every India index strategy, with Telegram alerts for setup, entry, TP1 and exit. */
export function IndiaStrategiesPanel() {
  const { telegram } = useOwnerAccess();
  const [data, setData] = useState<AlertsOverview | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>('alerts');
  const [picked, setPicked] = useState('');
  const [groups, setGroups] = useState<TelegramChat[] | null>(null);
  const yearResults = useYearResults();
  const [sort, setSort] = useState<YearSort>('default');

  const load = useCallback(async () => {
    try {
      setData(await api<AlertsOverview>(''));
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load India Index Strategies.');
    }
  }, []);

  // The user's Telegram groups, synced under Telegram auto trade. Without a connected Telegram the list is empty.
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

  async function act(path: string, method: string, body?: unknown, done?: string): Promise<boolean> {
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
  }

  /**
   * One alert per strategy and index, and with `trade` the same rows in India auto trade (paper, switched off until
   * the user starts them). Shows what was added and why anything was not.
   */
  async function addMany(rows: Combo[], problem: string, chat: string, trade: boolean, sendFree = true) {
    setActionError('');
    setNotice('');
    if (problem) {
      setActionError(problem);
      return;
    }
    setBusy(true);
    try {
      const alerts = await addForEach(
        rows, (row) => api('settings', 'POST', { ...rowBody(row), sendFree, ...(chat ? { telegramChatId: chat } : {}) }), 'Alerts',
      );
      const trades = trade
        ? await addForEach(rows, (row) => indiaApi('deployments', 'POST', rowBody(row)), 'Auto trade')
        : { notice: '', error: '' };
      await load();
      if (trades.notice) trades.notice += ' It is in paper mode and off until you press Start on India auto trade.';
      const result = joinResults(alerts, trades, { notice: raisedNote(rows), error: '' });
      setNotice(result.notice);
      setActionError(result.error);
    } finally {
      setBusy(false);
    }
  }

  /** One change on many strategies at once. */
  async function changeAll<T>(rows: T[], nameOf: (row: T) => string, send: (row: T) => Promise<unknown>, done: string) {
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      const result = await changeEach(rows, nameOf, send, done);
      await load();
      setNotice(result.notice);
      setActionError(result.error);
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return loadError
      ? <p className="form-error">{loadError}</p>
      : <p className="secure-note"><LoaderCircle size={14} className="spin" /> Loading India Index Strategies…</p>;
  }

  const on = data.settings.filter((row) => row.enabled).length;
  const alertName = (row: AlertSetting) => `${row.strategyName} ${row.underlying}`;
  const setAlerts = (enabled: boolean) => void changeAll(
    data.settings.filter((row) => row.enabled !== enabled), alertName, (row) => api(`settings/${row.id}`, 'PATCH', { enabled }), enabled ? 'Alerts on' : 'Alerts off',
  );
  const setFree = (sendFree: boolean) => void changeAll(
    data.settings.filter((row) => (row.sendFree !== false) !== sendFree), alertName, (row) => api(`settings/${row.id}`, 'PATCH', { sendFree }), sendFree ? 'Free group on' : 'Free group off',
  );
  const live = data.signals.filter((s) => s.status === 'WAITING' || s.status === 'OPEN').length;
  const chatSet = Boolean(data.channel.telegramChatId);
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
      {!data.planAllowed ? (
        <div className="ia-upsell">
          <div>
            <strong>India strategy alerts are not in your plan.</strong>
            <span>You can look at the strategies. To receive alerts, upgrade under Billing.</span>
          </div>
          <Link className="ia-btn ia-btn-primary" href="/billing?feature=india_candlestick">See plans</Link>
        </div>
      ) : null}

      <section className="ia-bar">
        <div className="ia-bar-title">
          <h1>India Index Strategies</h1>
          <div className="ia-bar-pills">
            <span className="ia-pill ia-pill-paper">Alerts only · no orders</span>
            <span className={`ia-pill ${data.upstoxConfigured ? 'ia-pill-ok' : 'ia-pill-bad'}`}>
              <span className={`ia-dot ${data.upstoxConfigured ? 'ia-dot-live' : 'ia-dot-off'}`} /> {data.upstoxConfigured ? 'Market data on' : 'Market data off'}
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

      {actionError ? <p className="form-error">{actionError}</p> : null}
      {notice ? <p className="secure-note">{notice}</p> : null}
      {loadError ? <p className="form-error">{loadError}</p> : null}

      <nav className="ia-tabs" role="tablist" aria-label="India Index Strategies">
        {tabs.map(({ id, label, count }) => (
          <button
            key={id} type="button" role="tab" aria-selected={tab === id}
            className={`ia-tab ${tab === id ? 'ia-tab-on' : ''}`} onClick={() => setTab(id)}
          >
            {label}{count ? <span className="ia-count">{count}</span> : null}
          </button>
        ))}
      </nav>

      {tab === 'alerts' ? (
        <div className="ia-grid" role="tabpanel">
          <Card title="My alerts" count={data.settings.length} note={telegram ? 'Setup · entry · TP1 · exit on Telegram' : 'Setup · entry · TP1 · exit'}>
            {data.settings.length === 0 ? (
              <p className="ia-empty">No alert yet. Pick a strategy, an index and a timeframe in the form.</p>
            ) : (
              <div className="ia-rows">
                {data.settings.length > 1 ? (
                  <div className="ia-bulk">
                    <BulkLine
                      label="Alerts" on={on} total={data.settings.length} startable={data.planAllowed ? undefined : 0} busy={busy} onSet={setAlerts}
                      confirmOff="No new alert is found until you switch them on again, and setups that still wait for their entry are cancelled. Open alerts are followed to their exit."
                    />
                    {data.channel.freeChatId ? (
                      <TelegramOnly>
                        <BulkLine
                          label="Free group" note="for trades entered from now on" on={data.settings.filter((row) => row.sendFree !== false).length}
                          total={data.settings.length} busy={busy} onSet={setFree}
                        />
                      </TelegramOnly>
                    ) : null}
                  </div>
                ) : null}
                {data.settings.map((row) => (
                  <AlertRow key={row.id} row={row} data={data} busy={busy} act={act} groups={groups ?? []} />
                ))}
              </div>
            )}
          </Card>
          <div className="ia-col">
            <TelegramOnly><TelegramCard data={data} busy={busy} act={act} groups={groups} /></TelegramOnly>
            <ReportCard data={data} />
            <Card title="Add an alert">
              <AddAlert key={picked} data={data} busy={busy} addMany={addMany} initial={picked} groups={groups ?? []} />
            </Card>
          </div>
        </div>
      ) : null}

      {tab === 'strategies' ? (
        <div className="ia-page" role="tabpanel">
          {yearResults ? <YearSortSelect value={sort} onChange={setSort} /> : null}
          {yearResults ? <p className="ia-muted">{YEAR_NOTES.INR}</p> : null}
          <div className="ia-strats">
          {sortByYear(data.options.strategies, yearResults, 'INR', sort).map((s) => (
            <StrategyCard
              key={s.id} strategy={s} count={data.settings.filter((row) => row.strategyId === s.id).length} onAdd={() => addFor(s.id)}
              sampleBlocked={busy || !chatSet || !data.telegramConfigured}
              onSample={() => void act('test', 'POST', { strategyId: s.id }, SAMPLE_DONE)} yearResults={yearResults}
            />
          ))}
          </div>
        </div>
      ) : null}

      {tab === 'recent' ? <RecentAlerts signals={data.signals} /> : null}
    </div>
  );
}

type Act = (path: string, method: string, body?: unknown, done?: string) => Promise<boolean>;

function AlertRow({ row, data, busy, act, groups }: {
  row: AlertSetting; data: AlertsOverview; busy: boolean; act: Act; groups: TelegramChat[];
}) {
  const [editChat, setEditChat] = useState(false);
  const [chat, setChat] = useState(row.telegramChatId);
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
        aria-label={`${row.enabled ? 'Switch off' : 'Switch on'} ${row.strategyName}`}
        disabled={busy || blocked} title={blocked ? 'Not in your plan' : undefined}
        onClick={() => void act(`settings/${row.id}`, 'PATCH', { enabled: !row.enabled })}
      >
        <span />
      </button>
      <div className="ia-srow-name">
        <strong>{row.strategyName}</strong>
        <span>
          <span className={`ia-ix ia-ix-${row.underlying}`}>{row.underlying}</span>
          {row.timeframe}m · {row.lots ?? 1} lot{(row.lots ?? 1) === 1 ? '' : 's'} · SL buffer {row.slBufferPoints}
          <TelegramOnly>
            <button type="button" className="ins-chat-link" onClick={() => setEditChat((open) => !open)}>
              {row.telegramChatId ? chatName(row.telegramChatId) : 'Default group'}
            </button>
            {data.channel.freeChatId ? (
              <button
                type="button" className={`ins-free-chip ${row.sendFree !== false ? 'ins-free-on' : ''}`} disabled={busy}
                aria-pressed={row.sendFree !== false} title={row.sendFree !== false ? 'On: entries also go to the free group. Click to switch it off.' : 'Off: nothing goes to the free group. Click to switch it on.'}
                onClick={() => void act(`settings/${row.id}`, 'PATCH', { sendFree: row.sendFree === false })}
              >
                Free {row.sendFree !== false ? 'on' : 'off'}
              </button>
            ) : null}
          </TelegramOnly>
        </span>
      </div>
      <div className="ia-srow-nums">
        <div className="ia-srow-num"><span>Points</span><strong style={pointsTone(row.stats.points)}>{pointsText(row.stats.points)}</strong></div>
        <div className="ia-srow-num"><span>Closed · win</span><strong>{row.stats.closed}{row.stats.closed ? ` · ${rate}%` : ''}</strong></div>
      </div>
      <div className="ia-srow-actions">
        <TelegramOnly>
          <button
            type="button" className="ia-icon-btn" disabled={busy || !data.telegramConfigured || !(row.telegramChatId || data.channel.telegramChatId)}
            aria-label={`Send sample messages of ${row.strategyName}`} title="Send sample messages"
            onClick={() => void act('test', 'POST', {
              strategyId: row.strategyId, underlying: row.underlying, timeframe: row.timeframe,
              ...(row.telegramChatId ? { telegramChatId: row.telegramChatId } : {}),
            }, SAMPLE_DONE)}
          >
            <FlaskConical size={13} />
          </button>
        </TelegramOnly>
        <button
          type="button" className="ia-icon-btn" disabled={busy}
          aria-label={`Remove ${row.strategyName}`} title="Remove"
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

function TelegramCard({ data, busy, act, groups }: { data: AlertsOverview; busy: boolean; act: Act; groups: TelegramChat[] | null }) {
  const [chat, setChat] = useState(data.channel.telegramChatId);
  const [freeChat, setFreeChat] = useState(data.channel.freeChatId ?? '');
  const [link, setLink] = useState(data.channel.premiumLink ?? '');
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
          Default group
          <TelegramChatSelect value={chat} onChange={setChat} groups={groups ?? []} emptyLabel="Select a group…" label="Default Telegram group" />
          <small>
            {groups && groups.length === 0
              ? <>No groups found. Connect Telegram and tap Sync groups under <Link href="/forex/telegram-auto-trade">Telegram auto trade</Link>, or enter a chat ID.</>
              : 'The bot must be a member of the group. Each alert can use another group.'}
          </small>
        </label>
        <label>
          Free group (entry only)
          <TelegramChatSelect value={freeChat} onChange={setFreeChat} groups={groups ?? []} emptyLabel="No free group" label="Free Telegram group" />
          <small>
            Gets only the entry, without SL or targets, once the premium is ₹5 above it. Then &ldquo;₹125 ++&rdquo; replies every ₹5 until the target.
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

/** The daily P&L picture: sent to the alert groups and the free group after 3:16 PM, and here for any day. */
function ReportCard({ data }: { data: AlertsOverview }) {
  const [day, setDay] = useState(istToday());
  const [report, setReport] = useState<DailyReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function show(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      setReport(await api<DailyReport>(`report/${day}`));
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
    <Card title="Daily report" note="P&L picture of the alerts">
      <TelegramOnly>
        <p className="ia-muted ins-report-note">
          Sent after 3:16 PM, once every trade of the day is closed: to the groups the alerts went to (else the default group) and to the free group. 1 lot each. Send /report in a group for it anytime.{sentToday ? ' Today’s report was sent.' : ''}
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

function AddAlert({ data, busy, addMany, initial, groups }: {
  data: AlertsOverview; busy: boolean; initial: string; groups: TelegramChat[];
  addMany: (rows: Combo[], problem: string, chat: string, trade: boolean, sendFree?: boolean) => Promise<void>;
}) {
  const [trade, setTrade] = useState(false);
  const [sendFree, setSendFree] = useState(true);
  const [chat, setChat] = useState('');
  const [chosen, setChosen] = useState<string[]>(() => [initial || data.options.strategies[0]?.id || '']);
  const allTimeframes = [...new Set(data.options.strategies.flatMap((s) => s.timeframes))].sort((a, b) => a - b);
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const strategies = readStrategyPicks(form, data.options.strategies);
    const indices = readIndexPicks(form, data.options.underlyings);
    await addMany(combos(strategies, indices), picksProblem(strategies, indices), String(form.get('telegramChatId') ?? '').trim(), trade, sendFree);
  }
  return (
    <form className="cs-config-grid ia-form" onSubmit={(event) => void add(event)}>
      <StrategyPicker strategies={data.options.strategies} timeframes={allTimeframes} initial={initial} onChange={setChosen} />
      <IndexPicker underlyings={data.options.underlyings} withLots {...pickerNotes(data.options.strategies, chosen)} />
      <TelegramOnly>
        <label className="cs-config-field-wide">
          Telegram group
          <TelegramChatSelect value={chat} onChange={setChat} groups={groups} emptyLabel="Default group" name="telegramChatId" label="Telegram group for these alerts" />
        </label>
        {data.channel.freeChatId ? (
          <label className="cs-config-check cs-config-field-wide">
            <span>
              <input type="checkbox" checked={sendFree} onChange={(event) => setSendFree(event.target.checked)} />{' '}
              Also send entries to the free group
            </span>
            <small>Entry only, without SL or targets, once the premium is ₹5 above it; then &ldquo;₹125 ++&rdquo; every ₹5 until the target.</small>
          </label>
        ) : null}
      </TelegramOnly>
      <label className="cs-config-check cs-config-field-wide">
        <span>
          <input type="checkbox" checked={trade} onChange={(event) => setTrade(event.target.checked)} />{' '}
          Also add to India auto trade
        </span>
        <small>Same strategies, indices, lots and SL buffer. They start in paper mode and off, until you press Start there.</small>
      </label>
      <button type="submit" className="submit-button compact-submit ia-form-submit" disabled={busy || !data.planAllowed}>
        <Plus size={14} /> {trade ? 'Add alerts + auto trade' : 'Add alerts'}
      </button>
      {!data.planAllowed ? <small className="ia-muted ia-form-submit">Needs a plan with India strategy alerts.</small> : null}
    </form>
  );
}

function StrategyCard({ strategy, count, onAdd, onSample, sampleBlocked, yearResults }: {
  strategy: AlertStrategy; count: number; onAdd: () => void; onSample: () => void; sampleBlocked: boolean; yearResults: YearResult[] | null;
}) {
  return (
    <article className={`ia-strat ${count ? 'ia-strat-on' : ''}`}>
      <div className="ins-strat-head">
        <strong>{strategy.name}{strategy.code ? <span className="ia-code" title="Name in Telegram alerts"> #{strategy.code}</span> : null}</strong>
        <span className={`ia-side ${sideClass(strategy.side)}`}>{sideLabel(strategy.side)}</span>
      </div>
      <p className="ia-strat-text">{strategy.summary || 'Index setup, traded with the ATM option.'}</p>
      <div className="ins-strat-meta">
        <span>{strategy.timeframes.map((t) => `${t}m`).join(' · ')}</span>
        <span>SL buffer {strategy.defaultSlBuffer}</span>
        {strategy.expiryDayOnly.length ? <span>{strategy.expiryDayOnly.join(', ')}: expiry day</span> : null}
      </div>
      <YearResultBox results={yearResults} strategyId={strategy.id} currency="INR" />
      <div className="ins-strat-foot">
        <span className="ia-muted">{count ? `${count} alert${count === 1 ? '' : 's'} set` : 'No alert yet'}</span>
        <span className="ins-strat-actions">
          <TelegramOnly>
            <button
              type="button" className="ia-btn ia-btn-sm" onClick={onSample} disabled={sampleBlocked}
              title={sampleBlocked ? 'Save a default Telegram group first' : 'Every message of this strategy, with made-up levels'}
            >
              <FlaskConical size={13} /> Send sample
            </button>
          </TelegramOnly>
          <button type="button" className="ia-btn ia-btn-sm" onClick={onAdd}><BellRing size={13} /> Add alert</button>
        </span>
      </div>
    </article>
  );
}

function RecentAlerts({ signals }: { signals: AlertSignal[] }) {
  return (
    <section className="section-panel ia-card" role="tabpanel">
      {signals.length === 0 ? <p className="ia-empty">No alert sent yet.</p> : (
        <div className="open-positions-table-wrap">
          <table className="open-positions-table ia-table">
            <thead><tr><th>Time</th><th>Strategy</th><th>Option</th><th>Entry · SL · Target</th><th>Status</th><th>Points</th><th>Premium</th><th>High · 1 lot</th></tr></thead>
            <tbody>
              {signals.map((s) => {
                const status = signalStatus(s);
                const type = s.optionType ?? (s.side === 'BUY' ? 'CE' : 'PE');
                return (
                  <tr key={s.id}>
                    <td>{istTime(s.createdAt)}</td>
                    <td>{s.strategyName} <span className="ia-muted">{s.timeframe}m</span></td>
                    <td>
                      <span className="ia-optname">
                        <span className={`ia-ix ia-ix-${s.underlying}`}>{s.underlying}</span>
                        <span className={`ia-opt ${type === 'CE' ? 'ia-opt-ce' : 'ia-opt-pe'}`}>{s.strike ? `${s.strike} ` : 'ATM '}{type}</span>
                      </span>
                    </td>
                    <td>{num(s.spotEntry)} · {num(s.spotStop)} · {s.spotTarget1 === undefined ? '' : `${num(s.spotTarget1)} / `}{s.spotTarget === undefined ? 'own exits' : num(s.spotTarget)}</td>
                    <td><span className={`ia-reason ia-reason-${status.tone === 'live' ? 'good' : status.tone}`}>{status.label}</span></td>
                    <td style={s.points === undefined ? undefined : pointsTone(s.points)}>{s.points === undefined ? '—' : pointsText(s.points)}</td>
                    <td>
                      {s.premiumEntry === undefined ? <span className="ia-muted">—</span> : (
                        <>
                          ₹{s.premiumEntry}{s.premiumExit === undefined ? '' : ` → ₹${s.premiumExit}`}
                          {s.optionPoints === undefined ? null : <small className="ip-sub" style={pointsTone(s.optionPoints)}>{pointsText(s.optionPoints)}</small>}
                        </>
                      )}
                    </td>
                    <td>
                      {s.premiumHigh === undefined ? <span className="ia-muted">—</span> : (
                        <>
                          <span className="ip-high">₹{s.premiumHigh} <b>{pointsText(s.highPoints ?? 0)}</b></span>
                          {s.highPnl === undefined ? null : <small className="ip-sub" style={pointsTone(s.highPnl)}>₹{s.highPnl.toLocaleString('en-IN')}{s.lotSize ? ` · ${s.lotSize} qty` : ''}</small>}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {signals.length ? <p className="ia-muted ia-rows-note">Last 50 alerts. Points are index points; with TP1, half counts at TP1. High = best option price after the entry, for 1 lot.</p> : null}
    </section>
  );
}
