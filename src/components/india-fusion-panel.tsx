'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import Link from 'next/link';
import {
  BellRing, Brain, BrainCircuit, ChevronDown, Clock, Database, LoaderCircle, Newspaper, Radio, RefreshCw, Send, Target,
  TriangleAlert, Wallet,
} from 'lucide-react';
import {
  ALERT_UNTIL_CHOICES, alertUntilLabel, decisionLabel, EXIT_LABEL, FUSION_INDICES, fusionApi, fusionDayTime, fusionTime,
  type FusionDecision, type FusionOverview, type FusionSetting, type FusionSnapshot, type FusionTrade, type FusionTradeStats,
} from '@/lib/india-fusion';
import { parseGroupList, tgFetchJson } from '@/lib/telegram-group-signals-fetch';
import { IndiaFusionAutoTrade } from './india-fusion-auto-trade';
import { IndiaFusionBacktest } from './india-fusion-backtest';
import { TelegramOnly } from './telegram-only';
import { TelegramChatSelect, type TelegramChat } from './telegram-chat-select';

const REFRESH_MS = 30_000;
const num = (value?: number) => (value === undefined ? '—' : value.toLocaleString('en-IN', { maximumFractionDigits: 2 }));
const rs = (value?: number) => (value === undefined ? '—' : `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 1 })}`);
const signed = (value?: number) => (value === undefined ? '—' : `${value > 0 ? '+' : ''}${value}`);
const money = (value?: number) => (value === undefined ? '—' : `${value < 0 ? '−' : value > 0 ? '+' : ''}₹${Math.abs(Math.round(value)).toLocaleString('en-IN')}`);
const pts = (value?: number) => (value === undefined ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(Math.round(value * 10) / 10)}`);
const tone = (value?: number) => ((value ?? 0) > 0 ? 'ifz-up' : (value ?? 0) < 0 ? 'ifz-down' : '');
const callClass = (decision: FusionDecision) => (decision === 'BUY_CE' ? 'ifz-ce' : decision === 'BUY_PE' ? 'ifz-pe' : 'ifz-wait');
const highOf = (trade: FusionTrade) => Math.max(trade.premiumHigh ?? 0, trade.premiumExit ?? 0, trade.lastPrice ?? 0);

/** India Fusion AI: NIFTY, BANKNIFTY and SENSEX scored from candles, the option chain and news; alerts and paper trades. */
export function IndiaFusionPanel() {
  const [data, setData] = useState<FusionOverview | null>(null);
  const [draft, setDraft] = useState<FusionSetting | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<'' | 'save' | 'refresh'>('');
  const [groups, setGroups] = useState<TelegramChat[] | null>(null);

  // The user's Telegram groups, synced under Telegram auto trade. Without a connected Telegram the list is empty.
  useEffect(() => {
    void tgFetchJson('groups')
      .then(({ ok, payload }) => setGroups(ok ? parseGroupList(payload).map(({ chatId, title }) => ({ chatId, title })) : []))
      .catch(() => setGroups([]));
  }, []);

  const load = useCallback(async () => {
    try {
      const next = await fusionApi<FusionOverview>('');
      setData(next);
      setDraft((old) => old ?? next.setting);
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load India Fusion AI.');
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  async function save(change: Partial<FusionSetting>) {
    if (!draft) return;
    const next = { ...draft, ...change };
    setDraft(next);
    setBusy('save');
    setActionError('');
    setNotice('');
    try {
      const saved = await fusionApi<FusionSetting>('settings', 'PUT', {
        enabled: next.enabled, underlyings: next.underlyings, telegramChatId: next.telegramChatId, aiExplain: next.aiExplain,
        alertUntil: next.alertUntil, slTrail: Boolean(next.slTrail),
      });
      setDraft(saved);
      setNotice('Saved.');
      await load();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not save.');
    } finally {
      setBusy('');
    }
  }

  async function refresh() {
    setBusy('refresh');
    setActionError('');
    setNotice('');
    try {
      setData(await fusionApi<FusionOverview>('refresh', 'POST'));
      setNotice('Scored all indices now. A refresh is never sent to Telegram.');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not score the indices.');
    } finally {
      setBusy('');
    }
  }

  if (!data || !draft) {
    return (
      <div className="ia-page">
        {loadError ? <p className="ia-error">{loadError}</p> : (
          <div className="ifz-loading"><BrainCircuit size={28} /><span><LoaderCircle className="spin" size={14} /> Loading India Fusion AI…</span></div>
        )}
      </div>
    );
  }

  const today = new Date(Date.now() + 19_800_000).toISOString().slice(0, 10);
  const alertsToday = data.alerts.filter((row) => row.tradingDay === today).length;
  const byIndex = new Map(data.latest.map((row) => [row.underlying, row]));
  const all = data.paper.stats.all;

  return (
    <div className="ia-page ifz-page">
      <section className={`ifz-hero ${all.netPnl < 0 ? 'ifz-hero-down' : ''}`}>
        <div className="ifz-hero-glow" aria-hidden />
        <div className="ifz-hero-main">
          <span className={`ifz-kicker ${data.marketOpen ? 'ifz-kicker-live' : ''}`}>
            <i /> {data.marketOpen ? 'LIVE · SCANS EVERY 5 MIN' : 'MARKET CLOSED'}
          </span>
          <h1><BrainCircuit size={26} /> India Fusion AI</h1>
          <p>Index candles, the option chain and market news fused into one <b>BUY CE</b> / <b>BUY PE</b> / <b>WAIT</b> call — every alert paper-traded on its ATM option.</p>
          <div className="ifz-chips">
            <span className={`ifz-chip ${draft.enabled ? 'ifz-chip-on' : ''}`}><BellRing size={12} /> Alerts {draft.enabled ? 'on' : 'off'}</span>
            <span className="ifz-chip"><Clock size={12} /> Until {alertUntilLabel(draft.alertUntil)}</span>
            <span className="ifz-chip"><Send size={12} /> {alertsToday} sent today</span>
            <span className={`ifz-chip ${data.dataAvailable ? 'ifz-chip-on' : 'ifz-chip-bad'}`}><Database size={12} /> Market data {data.dataAvailable ? 'on' : 'off'}</span>
            <span className={`ifz-chip ${data.aiAvailable ? 'ifz-chip-on' : ''}`}><Brain size={12} /> AI {data.aiAvailable ? 'on' : 'off'}</span>
            <span className="ifz-chip ifz-chip-warn">Staff · paper test</span>
          </div>
        </div>
        <div className="ifz-hero-side">
          <WinRing rate={all.winRate} trades={all.trades} />
          <div className="ifz-hero-pnl">
            <span>Paper P&amp;L · all time</span>
            <strong className={tone(all.netPnl)}>{money(all.netPnl)}</strong>
            <small>30 days <b className={tone(data.paper.stats.month.netPnl)}>{money(data.paper.stats.month.netPnl)}</b> · today <b className={tone(data.paper.stats.today.netPnl)}>{money(data.paper.stats.today.netPnl)}</b></small>
            <button type="button" className="ifz-btn-primary" disabled={busy !== ''} onClick={() => void refresh()}>
              {busy === 'refresh' ? <LoaderCircle className="spin" size={15} /> : <RefreshCw size={15} />} Score now
            </button>
          </div>
        </div>
      </section>

      {actionError ? <p className="ia-error">{actionError}</p> : null}
      {notice ? <p className="ifz-notice">{notice}</p> : null}

      <div className="ifz-index-grid">
        {FUSION_INDICES.map((index) => (
          <IndexCard key={index} index={index} row={byIndex.get(index)} timeline={data.timeline[index] ?? []}
            alerted={draft.underlyings.includes(index)} />
        ))}
      </div>

      <PaperTrades paper={data.paper} />

      <IndiaFusionBacktest alertUntil={draft.alertUntil} />

      <div className="ifz-split">
        <div className="ifz-stack">
        <section className="ifz-panel">
          <header className="ifz-panel-head"><h2><BellRing size={16} /> Alert settings</h2></header>
          <div className="ifz-settings">
            <div className="ifz-setting">
              <div><b>Send alerts</b><small><TelegramOnly otherwise="New BUY CE / BUY PE only">Telegram, new BUY CE / BUY PE only</TelegramOnly></small></div>
              <button type="button" role="switch" aria-checked={draft.enabled} className="ia-switch" disabled={busy !== ''}
                onClick={() => void save({ enabled: !draft.enabled })}><span /></button>
            </div>
            <div className="ifz-setting ifz-setting-col">
              <div><b>Indices</b><small>BANKNIFTY lost in the backtest, so it is off by default</small></div>
              <div className="ifz-seg">
                {FUSION_INDICES.map((index) => {
                  const on = draft.underlyings.includes(index);
                  return (
                    <button key={index} type="button" aria-pressed={on} className={on ? 'on' : ''} disabled={busy !== ''}
                      onClick={() => void save({ underlyings: on ? draft.underlyings.filter((row) => row !== index) : [...draft.underlyings, index] })}>
                      {index}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="ifz-setting ifz-setting-col">
              <div><b>Alerts until</b><small>Open paper trades still run to 3:15 PM</small></div>
              <div className="ifz-seg" role="radiogroup" aria-label="Send alerts until">
                {ALERT_UNTIL_CHOICES.map((choice) => (
                  <button key={choice.value} type="button" role="radio" aria-checked={draft.alertUntil === choice.value}
                    className={draft.alertUntil === choice.value ? 'on' : ''} disabled={busy !== ''} onClick={() => void save({ alertUntil: choice.value })}>
                    {choice.label}<small>{choice.hint}</small>
                  </button>
                ))}
              </div>
            </div>
            <div className="ifz-setting">
              <div><b>SL trail at TP1</b><small>At TP1 the SL moves to the entry. New alerts and paper trades only</small></div>
              <button type="button" role="switch" aria-label="SL trail at TP1" aria-checked={Boolean(draft.slTrail)} className="ia-switch" disabled={busy !== ''}
                onClick={() => void save({ slTrail: !draft.slTrail })}><span /></button>
            </div>
            <div className="ifz-setting">
              <div><b>AI explanation</b><small>{data.aiAvailable ? 'Two lines from the LLM on each alert' : 'Needs an LLM key on the server'}</small></div>
              <button type="button" role="switch" aria-checked={draft.aiExplain} className="ia-switch" disabled={busy !== '' || !data.aiAvailable}
                onClick={() => void save({ aiExplain: !draft.aiExplain })}><span /></button>
            </div>
            <TelegramOnly>
              <form className="ifz-setting ifz-setting-col" onSubmit={(event) => { event.preventDefault(); void save({}); }}>
                <div><b>Telegram group</b><small>Where alerts, TP/SL replies and the daily report go</small></div>
                <div className="ifx-chat">
                  <TelegramChatSelect
                    value={draft.telegramChatId} onChange={(chat) => setDraft({ ...draft, telegramChatId: chat })} groups={groups ?? []}
                    emptyLabel="India alerts group (default)" label="Telegram group for India Fusion alerts"
                  />
                  <button type="submit" className="ia-btn ia-btn-primary" disabled={busy !== ''}>Save group</button>
                </div>
                {groups && groups.length === 0 ? (
                  <small className="ifz-hint">
                    No groups found. Connect Telegram and tap Sync groups under <Link href="/forex/telegram-auto-trade">Telegram auto trade</Link>, or pick “Enter a chat ID…”.
                  </small>
                ) : null}
              </form>
            </TelegramOnly>
            {draft.lastError ? <p className="ia-error"><TriangleAlert size={13} /> {draft.lastError}</p> : null}
          </div>
        </section>

        <section className="ifz-panel">
          <header className="ifz-panel-head"><h2><Radio size={16} /> Alerts sent</h2><span className="ia-count">{data.alerts.length}</span></header>
          {data.alerts.length === 0 ? (
            <p className="ia-empty">No alert yet. Switch alerts on; the next new BUY CE / BUY PE in alert hours is sent.</p>
          ) : (
            <ol className="ifz-timeline">
              {data.alerts.map((row) => (
                <li key={row.id} className={callClass(row.decision)}>
                  <i />
                  <div className="ifz-timeline-top">
                    <b>{row.underlying}</b>
                    <span className={`ifz-badge ${callClass(row.decision)}`}>{decisionLabel(row.decision)}</span>
                    <span className="ifz-timeline-score">{signed(row.score)}</span>
                    <time>{fusionDayTime(row.at)}</time>
                  </div>
                  <div className="ifz-timeline-sub">
                    Spot {num(row.spot)}
                    {row.plan?.strike ? <> · {row.plan.strike} {row.plan.optionType} <b className="ifz-gold">{rs(row.plan.premiumEntry)}</b></> : null}
                    {row.plan ? <> · SL {num(row.plan.stop)} · TP2 {num(row.plan.target2)}</> : null}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
        </div>

        <section className="ifz-panel">
          <header className="ifz-panel-head"><h2><Wallet size={16} /> Auto trade settings</h2></header>
          <IndiaFusionAutoTrade />
        </section>
      </div>

      <p className="ia-disclaimer">
        Scores: technical 60% (5m, 15m, 1h candles), option chain 25% (PCR, open interest), news 15% (Indian market headlines).
        A part that is not available is left out. Premiums are estimates from the option price now. Alerts and paper trades only — not investment advice.
      </p>
    </div>
  );
}

function IndexCard({ index, row, timeline, alerted }: {
  index: string; row?: FusionSnapshot; timeline: Array<{ at: number; score: number; decision: FusionDecision }>; alerted: boolean;
}) {
  if (!row) {
    return (
      <section className="ifz-index ifz-wait">
        <header className="ifz-index-head"><div><h2>{index}</h2><span>No scan yet</span></div></header>
        <p className="ia-empty">Press Score now.</p>
      </section>
    );
  }
  const plan = row.plan;
  const reasons = [...(row.reasons?.technical ?? []), ...(row.reasons?.options ?? []), ...(row.reasons?.news ?? [])];
  return (
    <section className={`ifz-index ${callClass(row.decision)}`}>
      <div className="ifz-index-glow" aria-hidden />
      <header className="ifz-index-head">
        <div>
          <h2>{index}{alerted ? null : <em title="Not alerted (switched off in settings)">muted</em>}</h2>
          <span>Spot <b>{num(row.spot)}</b> · {fusionTime(row.at)}{row.source === 'MANUAL' ? ' · manual' : ''}</span>
        </div>
        {row.expiryDay ? <span className="ifz-expiry">EXPIRY TODAY</span> : null}
      </header>

      <ArcGauge score={row.score} decision={row.decision} confidence={row.confidence} />

      <div className="ifz-parts">
        <PartBar label="Technical" weight="60%" value={row.technical} />
        <PartBar label="Options" weight="25%" value={row.options} />
        <PartBar label="News" weight="15%" value={row.news} />
      </div>

      <AreaLine points={timeline} />

      <dl className="ifz-facts">
        <div><dt>PCR</dt><dd>{row.pcr ?? '—'}</dd></div>
        <div><dt>Support</dt><dd className="ifz-up">{num(row.support)}</dd></div>
        <div><dt>Resistance</dt><dd className="ifz-down">{num(row.resistance)}</dd></div>
        <div><dt>Expiry</dt><dd>{row.expiry?.slice(5) ?? '—'}</dd></div>
      </dl>

      {plan ? (
        <div className="ifz-ticket">
          <div className="ifz-ticket-head">
            <span><Target size={13} /> {plan.strike ? `${index} ${plan.strike} ${plan.optionType}` : 'Index levels'}</span>
            {plan.premiumEntry ? <b className="ifz-gold">@ {rs(plan.premiumEntry)}</b> : null}
          </div>
          <div className="ifz-ticket-levels">
            <Level label="SL" index={plan.stop} premium={plan.premiumEntry ? plan.premiumStop : undefined} kind="sl" />
            <Level label="TP1" index={plan.target1} premium={plan.premiumEntry ? plan.premiumTarget1 : undefined} kind="tp1" />
            <Level label="TP2" index={plan.target2} premium={plan.premiumEntry ? plan.premiumTarget2 : undefined} kind="tp2" />
          </div>
        </div>
      ) : null}

      {row.explanation ? <p className="ifz-ai"><Brain size={14} /> {row.explanation}</p> : null}
      {(row.reasons?.notes ?? []).map((note) => <p key={note} className="ifz-note"><TriangleAlert size={12} /> {note}</p>)}

      <details className="ifz-more">
        <summary><ChevronDown size={14} /> Why this call · {reasons.length} signals</summary>
        <ul className="ifz-reasons">{reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
      </details>
      {row.headlines?.length ? (
        <details className="ifz-more">
          <summary><Newspaper size={14} /> {row.headlines.length} market headlines</summary>
          <ul className="ifz-news">
            {row.headlines.map((item) => (
              <li key={item.title} className={item.tone > 0 ? 'ifz-up' : item.tone < 0 ? 'ifz-down' : ''}>
                {item.url ? <a href={item.url} target="_blank" rel="noreferrer">{item.title}</a> : item.title}
                <span> · {item.source}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

function Level({ label, index, premium, kind }: { label: string; index: number; premium?: number; kind: 'sl' | 'tp1' | 'tp2' }) {
  return (
    <div className={`ifz-level ifz-level-${kind}`}>
      <span>{label}</span>
      <b>{num(index)}</b>
      {premium === undefined ? null : <small>{rs(premium)}</small>}
    </div>
  );
}

/** Score on a half circle from −100 (PE, left) to +100 (CE, right), with the call under it. */
function ArcGauge({ score, decision, confidence }: { score: number; decision: FusionDecision; confidence: number }) {
  const id = useId().replace(/:/g, '');
  const angle = Math.PI * (1 - (score + 100) / 200);
  const r = 80;
  const cx = 100;
  const cy = 96;
  const nx = cx + Math.cos(angle) * (r - 14);
  const ny = cy - Math.sin(angle) * (r - 14);
  return (
    <div className="ifz-arc">
      <svg viewBox="0 0 200 112" role="img" aria-label={`Score ${score}, ${decisionLabel(decision)}`}>
        <defs>
          <linearGradient id={`g${id}`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="var(--red)" />
            <stop offset="32%" stopColor="color-mix(in srgb, var(--red) 40%, var(--line))" />
            <stop offset="50%" stopColor="var(--line)" />
            <stop offset="68%" stopColor="color-mix(in srgb, var(--mint) 40%, var(--line))" />
            <stop offset="100%" stopColor="var(--mint)" />
          </linearGradient>
        </defs>
        <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`} className="ifz-arc-track" stroke={`url(#g${id})`} />
        <line x1={cx} y1={cy} x2={nx} y2={ny} className="ifz-arc-needle" />
        <circle cx={cx} cy={cy} r="6" className="ifz-arc-hub" />
        <text x={cx - r} y={cy + 14} className="ifz-arc-end">PE</text>
        <text x={cx + r} y={cy + 14} className="ifz-arc-end">CE</text>
      </svg>
      <div className="ifz-call">
        <strong className={`ifz-call-score ${tone(score)}`}>{signed(score)}<small>/100</small></strong>
        <span className={`ifz-badge ifz-badge-lg ${callClass(decision)}`}>{decisionLabel(decision)}</span>
        <div className="ifz-conf"><i style={{ width: `${confidence}%` }} /></div>
        <small>confidence {confidence}%</small>
      </div>
    </div>
  );
}

function PartBar({ label, weight, value }: { label: string; weight: string; value?: number }) {
  const width = value === undefined ? 0 : Math.abs(value) / 2;
  const negative = value !== undefined && value < 0;
  return (
    <div className="ifz-part">
      <span>{label} <small>{weight}</small></span>
      <div className="ifz-part-track">
        <i className={negative ? 'neg' : 'pos'} style={{ width: `${width}%`, [negative ? 'right' : 'left']: '50%' }} />
      </div>
      <b className={value === undefined ? 'ifz-muted' : tone(value)}>{value === undefined ? 'n/a' : signed(value)}</b>
    </div>
  );
}

/** Today's scores as a filled line; above the middle is CE, below is PE. */
function AreaLine({ points }: { points: Array<{ at: number; score: number }> }) {
  const id = useId().replace(/:/g, '');
  if (points.length < 2) return <div className="ifz-area ifz-area-empty">Today&apos;s score line appears after two scans.</div>;
  const w = 300;
  const h = 64;
  const x = (i: number) => (i / (points.length - 1)) * w;
  const y = (score: number) => h / 2 - (score / 100) * (h / 2 - 4);
  const line = points.map((point, i) => `${x(i).toFixed(1)},${y(point.score).toFixed(1)}`).join(' ');
  const area = `0,${h / 2} ${line} ${w},${h / 2}`;
  const last = points[points.length - 1];
  return (
    <div className="ifz-area-wrap">
      <svg className="ifz-area" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label="Today's score line">
        <defs>
          <linearGradient id={`a${id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--mint)" stopOpacity=".35" />
            <stop offset="50%" stopColor="var(--mint)" stopOpacity="0" />
            <stop offset="50%" stopColor="var(--red)" stopOpacity="0" />
            <stop offset="100%" stopColor="var(--red)" stopOpacity=".35" />
          </linearGradient>
        </defs>
        <polygon points={area} fill={`url(#a${id})`} />
        <line x1="0" x2={w} y1={h / 2} y2={h / 2} className="ifz-area-zero" />
        <polyline points={line} className={last.score >= 0 ? 'ifz-area-pos' : 'ifz-area-neg'} />
      </svg>
      <div className="ifz-area-axis"><span>{fusionTime(points[0].at)}</span><span>today</span><span>{fusionTime(last.at)}</span></div>
    </div>
  );
}

function WinRing({ rate, trades }: { rate: number; trades: number }) {
  const r = 42;
  const length = 2 * Math.PI * r;
  return (
    <svg className="ifz-ring" viewBox="0 0 104 104" role="img" aria-label={`Win rate ${rate}%`}>
      <circle cx="52" cy="52" r={r} className="ifz-ring-track" />
      <circle cx="52" cy="52" r={r} className="ifz-ring-fill" strokeDasharray={`${(rate / 100) * length} ${length}`} transform="rotate(-90 52 52)" />
      <text x="52" y="52" className="ifz-ring-value">{trades ? `${rate}%` : '—'}</text>
      <text x="52" y="68" className="ifz-ring-label">WIN RATE</text>
    </svg>
  );
}

/** Phase 2: every alert paper-traded on its ATM option (1 lot), with totals. */
function PaperTrades({ paper }: { paper: FusionOverview['paper'] }) {
  return (
    <section className="ifz-panel">
      <header className="ifz-panel-head">
        <h2><Wallet size={16} /> Paper trades</h2>
        <span className="ifz-panel-note">ATM option at the real price · 1 lot · P&amp;L net of estimated charges · no orders</span>
      </header>
      <div className="ifz-stats">
        <StatsTile label="Today" stats={paper.stats.today} />
        <StatsTile label="Last 30 days" stats={paper.stats.month} />
        <StatsTile label="All time" stats={paper.stats.all} />
      </div>

      {paper.open.length ? (
        <>
          <h3 className="ifz-sub"><span className="ifz-live-dot" /> Open now · {paper.open.length}</h3>
          <div className="ifz-open-grid">{paper.open.map((trade) => <OpenTrade key={trade.id} trade={trade} />)}</div>
        </>
      ) : null}

      <h3 className="ifz-sub">Closed</h3>
      {paper.recent.length === 0 ? (
        <p className="ia-empty">No closed paper trade yet. Each new alert opens one.</p>
      ) : (
        <div className="ifx-table-wrap">
          <table className="ia-table ifz-table">
            <thead><tr><th>Entry</th><th>Option</th><th>Buy → Sell</th><th>High</th><th>Pts</th><th>Net P&amp;L</th><th>Exit</th></tr></thead>
            <tbody>
              {paper.recent.map((trade) => (
                <tr key={trade.id} className={(trade.netPnl ?? 0) > 0 ? 'ifz-row-win' : (trade.netPnl ?? 0) < 0 ? 'ifz-row-loss' : ''}>
                  <td>{fusionDayTime(trade.entryAt)}</td>
                  <td><span className={`ifz-badge ${trade.optionType === 'CE' ? 'ifz-ce' : 'ifz-pe'}`}>{trade.underlying} {trade.strike} {trade.optionType}</span></td>
                  <td>{rs(trade.premiumEntry)} → {rs(trade.premiumExit)}</td>
                  <td className="ifz-gold">{rs(highOf(trade))}</td>
                  <td className={tone(trade.points)}>{pts(trade.points)}</td>
                  <td className={tone(trade.netPnl)}><b>{money(trade.netPnl)}</b></td>
                  <td><span className={`ifz-exit ifz-exit-${(trade.exitReason ?? '').toLowerCase()}`}>{EXIT_LABEL[trade.exitReason ?? ''] ?? '—'}</span>{trade.target1Done && trade.exitReason !== 'TARGET' && trade.exitReason !== 'BREAKEVEN' ? <small className="ifz-muted"> after TP1</small> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** An open paper trade: the index between stop loss and TP2, with the entry, TP1 and where it is now. */
function OpenTrade({ trade }: { trade: FusionTrade }) {
  const place = (value: number) => Math.min(100, Math.max(0, ((value - trade.spotStop) / (trade.spotTarget2 - trade.spotStop || 1)) * 100));
  const now = trade.lastSpot ?? trade.spotEntry;
  const atEntry = Boolean(trade.slTrail && trade.target1Done);
  return (
    <div className={`ifz-open ${trade.optionType === 'CE' ? 'ifz-ce' : 'ifz-pe'}`}>
      <div className="ifz-open-top">
        <span className={`ifz-badge ${trade.optionType === 'CE' ? 'ifz-ce' : 'ifz-pe'}`}>{trade.underlying} {trade.strike} {trade.optionType}</span>
        <strong className={tone(trade.livePnl)}>{money(trade.livePnl)}</strong>
      </div>
      <div className="ifz-open-prices">
        <span>Buy <b>{rs(trade.premiumEntry)}</b></span>
        <span>Now <b>{rs(trade.lastPrice)}</b></span>
        <span>High <b className="ifz-gold">{rs(highOf(trade))}</b></span>
        <span className={tone(trade.livePoints)}>{pts(trade.livePoints)} pts</span>
      </div>
      <div className="ifz-track">
        <i className="ifz-track-fill" style={{ width: `${place(now)}%` }} />
        <span className="ifz-track-mark ifz-track-entry" style={{ left: `${place(trade.spotEntry)}%` }} />
        <span className={`ifz-track-mark ifz-track-tp1${trade.target1Done ? ' done' : ''}`} style={{ left: `${place(trade.spotTarget1)}%` }} />
        <span className="ifz-track-now" style={{ left: `${place(now)}%` }} />
      </div>
      <div className="ifz-track-labels">
        <span className="ifz-down">{atEntry ? `SL at entry ${num(trade.spotEntry)}` : `SL ${num(trade.spotStop)}`}</span>
        <span>TP1 {num(trade.spotTarget1)}{trade.target1Done ? ' ✓' : ''}</span>
        <span className="ifz-up">TP2 {num(trade.spotTarget2)}</span>
      </div>
      <small className="ifz-muted">Since {fusionTime(trade.entryAt)} · index {num(now)}</small>
    </div>
  );
}

function StatsTile({ label, stats }: { label: string; stats: FusionTradeStats }) {
  const lost = stats.trades - stats.wins;
  return (
    <div className={`ifz-stat ${stats.netPnl > 0 ? 'ifz-stat-up' : stats.netPnl < 0 ? 'ifz-stat-down' : ''}`}>
      <span>{label}</span>
      <strong className={tone(stats.netPnl)}>{money(stats.netPnl)}</strong>
      <div className="ifz-stat-bar" title={`${stats.wins} won · ${lost} lost`}>
        <i style={{ width: `${stats.trades ? stats.winRate : 0}%` }} />
      </div>
      <small>{stats.trades} trades · {stats.winRate}% won · {pts(stats.points)} pts</small>
      <small>{stats.targets} TP2 · {stats.stops} SL</small>
    </div>
  );
}
