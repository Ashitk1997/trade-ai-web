'use client';

import { useCallback, useEffect, useState } from 'react';
import { BellRing, Brain, LoaderCircle, Newspaper, RefreshCw, Sparkles, TriangleAlert } from 'lucide-react';
import {
  ALERT_UNTIL_CHOICES, alertUntilLabel, decisionLabel, EXIT_LABEL, FUSION_INDICES, fusionApi, fusionDayTime, fusionTime, type FusionDecision, type FusionOverview,
  type FusionSetting, type FusionSnapshot, type FusionTrade, type FusionTradeStats,
} from '@/lib/india-fusion';
import Link from 'next/link';
import { parseGroupList, tgFetchJson } from '@/lib/telegram-group-signals-fetch';
import { Card } from './india-auto-trade-panel';
import { TelegramChatSelect, type TelegramChat } from './telegram-chat-select';

const REFRESH_MS = 30_000;
const num = (value?: number) => (value === undefined ? '—' : value.toLocaleString('en-IN', { maximumFractionDigits: 2 }));
const rs = (value?: number) => (value === undefined ? '—' : `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 1 })}`);
const signed = (value?: number) => (value === undefined ? '—' : `${value > 0 ? '+' : ''}${value}`);
const decisionClass = (decision: FusionDecision) => (decision === 'BUY_CE' ? 'ifx-ce' : decision === 'BUY_PE' ? 'ifx-pe' : 'ifx-wait');

/** India Fusion AI: NIFTY, BANKNIFTY and SENSEX scored from candles, the option chain and news, with Telegram alerts. */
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
        alertUntil: next.alertUntil,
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
        {loadError ? <p className="ia-error">{loadError}</p> : <p className="ia-muted"><LoaderCircle className="spin" size={14} /> Loading India Fusion AI…</p>}
      </div>
    );
  }

  const today = new Date(Date.now() + 19_800_000).toISOString().slice(0, 10);
  const alertsToday = data.alerts.filter((row) => row.tradingDay === today).length;
  const byIndex = new Map(data.latest.map((row) => [row.underlying, row]));

  return (
    <div className="ia-page">
      <section className="ia-bar">
        <div className="ia-bar-title">
          <h1><Sparkles size={18} /> India Fusion AI</h1>
          <div className="ia-bar-pills">
            <span className="ia-pill ia-pill-paper">Alerts only · no orders</span>
            <span className={`ia-pill ${data.marketOpen ? 'ia-pill-live' : ''}`}>
              <span className={`ia-dot ${data.marketOpen ? 'ia-dot-live' : 'ia-dot-off'}`} /> {data.marketOpen ? 'Market open · scans every 5 min' : 'Market closed'}
            </span>
            <span className={`ia-pill ${data.dataAvailable ? 'ia-pill-ok' : 'ia-pill-bad'}`}>{data.dataAvailable ? 'Market data on' : 'Market data off'}</span>
            <span className={`ia-pill ${data.aiAvailable ? 'ia-pill-ok' : ''}`}><Brain size={12} /> {data.aiAvailable ? 'AI explanation on' : 'AI explanation off (no LLM key)'}</span>
            <span className="ia-pill">Staff only · test phase</span>
          </div>
        </div>
        <dl className="ia-bar-stats">
          <div><dt>Alerts</dt><dd>{draft.enabled ? 'On' : 'Off'}</dd></div>
          <div><dt>Sent today</dt><dd>{alertsToday}</dd></div>
        </dl>
      </section>

      {actionError ? <p className="ia-error">{actionError}</p> : null}
      {notice ? <p className="ia-muted">{notice}</p> : null}

      <Card
        title="Telegram alerts"
        note={`A new BUY CE / BUY PE decision is sent from 9:30 AM to ${alertUntilLabel(draft.alertUntil)}, at most every 15 minutes per index.`}
        actions={
          <button type="button" className="ia-btn" disabled={busy !== ''} onClick={() => void refresh()}>
            {busy === 'refresh' ? <LoaderCircle className="spin" size={14} /> : <RefreshCw size={14} />} Score now
          </button>
        }
      >
        <div className="ifx-settings">
          <label className="ifx-toggle">
            <button
              type="button" role="switch" aria-checked={draft.enabled} className="ia-switch" disabled={busy !== ''}
              onClick={() => void save({ enabled: !draft.enabled })}
            ><span /></button>
            <span><BellRing size={13} /> Send alerts</span>
          </label>
          <div className="ifx-indices">
            {FUSION_INDICES.map((index) => {
              const on = draft.underlyings.includes(index);
              return (
                <button
                  key={index} type="button" className={`ia-chip ifx-chip${on ? ' ifx-chip-on' : ''}`} disabled={busy !== ''}
                  onClick={() => void save({ underlyings: on ? draft.underlyings.filter((row) => row !== index) : [...draft.underlyings, index] })}
                >{index}</button>
              );
            })}
          </div>
          <div className="ifx-until" role="radiogroup" aria-label="Send alerts until">
            <span>Alerts until</span>
            {ALERT_UNTIL_CHOICES.map((choice) => (
              <button
                key={choice.value} type="button" role="radio" aria-checked={draft.alertUntil === choice.value} title={choice.hint}
                className={`ia-chip ifx-chip${draft.alertUntil === choice.value ? ' ifx-chip-on' : ''}`} disabled={busy !== ''}
                onClick={() => void save({ alertUntil: choice.value })}
              >
                {choice.label}<small>{choice.hint}</small>
              </button>
            ))}
          </div>
          <label className="ifx-toggle">
            <button
              type="button" role="switch" aria-checked={draft.aiExplain} className="ia-switch" disabled={busy !== '' || !data.aiAvailable}
              onClick={() => void save({ aiExplain: !draft.aiExplain })}
            ><span /></button>
            <span><Brain size={13} /> AI explanation</span>
          </label>
          <form className="ifx-chat" onSubmit={(event) => { event.preventDefault(); void save({}); }}>
            <TelegramChatSelect
              value={draft.telegramChatId} onChange={(chat) => setDraft({ ...draft, telegramChatId: chat })} groups={groups ?? []}
              emptyLabel="India alerts group (default)" label="Telegram group for India Fusion alerts"
            />
            <button type="submit" className="ia-btn ia-btn-primary" disabled={busy !== ''}>Save group</button>
          </form>
        </div>
        {groups && groups.length === 0 ? (
          <p className="ia-muted">
            No groups found. Connect Telegram and tap Sync groups under <Link href="/forex/telegram-auto-trade">Telegram auto trade</Link>, or pick “Enter a chat ID…”.
          </p>
        ) : null}
        {draft.lastError ? <p className="ia-error"><TriangleAlert size={13} /> {draft.lastError}</p> : null}
      </Card>

      <div className="ifx-grid">
        {FUSION_INDICES.map((index) => (
          <IndexCard key={index} index={index} row={byIndex.get(index)} timeline={data.timeline[index] ?? []} />
        ))}
      </div>

      <PaperTrades paper={data.paper} />

      <Card title="Alerts sent" count={data.alerts.length} note="Newest first, last 30.">
        {data.alerts.length === 0 ? (
          <p className="ia-empty">No alert yet. Switch alerts on; the next new BUY CE / BUY PE in market hours is sent.</p>
        ) : (
          <div className="ifx-table-wrap">
            <table className="ia-table ifx-table">
              <thead>
                <tr><th>Time</th><th>Index</th><th>Call</th><th>Score</th><th>Spot</th><th>Option</th><th>SL · TP1 · TP2</th><th>Premium</th></tr>
              </thead>
              <tbody>
                {data.alerts.map((row) => (
                  <tr key={row.id}>
                    <td>{fusionDayTime(row.at)}</td>
                    <td>{row.underlying}</td>
                    <td><span className={`ifx-badge ${decisionClass(row.decision)}`}>{decisionLabel(row.decision)}</span></td>
                    <td>{signed(row.score)}</td>
                    <td>{num(row.spot)}</td>
                    <td>{row.plan?.strike ? `${row.plan.strike} ${row.plan.optionType}` : '—'}</td>
                    <td>{row.plan ? `${num(row.plan.stop)} · ${num(row.plan.target1)} · ${num(row.plan.target2)}` : '—'}</td>
                    <td>{rs(row.plan?.premiumEntry)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="ia-disclaimer">
        Scores: technical 60% (5m, 15m, 1h candles), option chain 25% (PCR, open interest), news 15% (Indian market headlines).
        A part that is not available is left out. Premiums are estimates from the option price now. Alerts only — not investment advice.
      </p>
    </div>
  );
}

function IndexCard({ index, row, timeline }: {
  index: string; row?: FusionSnapshot; timeline: Array<{ at: number; score: number; decision: FusionDecision }>;
}) {
  if (!row) {
    return (
      <section className="section-panel ifx-card">
        <header className="ifx-card-head"><h2>{index}</h2></header>
        <p className="ia-empty">No scan yet. Press Score now.</p>
      </section>
    );
  }
  const plan = row.plan;
  return (
    <section className={`section-panel ifx-card ${decisionClass(row.decision)}-card`}>
      <header className="ifx-card-head">
        <div>
          <h2>{index}</h2>
          <span className="ia-muted">Spot {num(row.spot)} · {fusionTime(row.at)}{row.source === 'MANUAL' ? ' · manual' : ''}</span>
        </div>
        <div className="ifx-call">
          <span className={`ifx-badge ifx-badge-lg ${decisionClass(row.decision)}`}>{decisionLabel(row.decision)}</span>
          <span className="ia-muted">confidence {row.confidence}%</span>
        </div>
      </header>

      <ScoreGauge score={row.score} />
      <div className="ifx-parts">
        <PartBar label="Technical" value={row.technical} />
        <PartBar label="Options" value={row.options} />
        <PartBar label="News" value={row.news} />
      </div>
      <Sparkline points={timeline} />

      <dl className="ifx-facts">
        <div><dt>PCR</dt><dd>{row.pcr ?? '—'}</dd></div>
        <div><dt>Support</dt><dd>{num(row.support)}</dd></div>
        <div><dt>Resistance</dt><dd>{num(row.resistance)}</dd></div>
        <div><dt>Expiry</dt><dd>{row.expiry ?? '—'}{row.expiryDay ? <em className="ifx-expiry">today</em> : null}</dd></div>
      </dl>

      {plan ? (
        <div className="ifx-plan">
          <div className="ifx-plan-title">
            {plan.strike ? <strong>{index} {plan.strike} {plan.optionType}</strong> : <strong>Index levels</strong>}
            {plan.premiumEntry ? <span>@ {rs(plan.premiumEntry)}</span> : null}
          </div>
          <div className="ifx-plan-grid">
            <span>SL</span><span>TP1</span><span>TP2</span>
            <b className="ifx-down">{num(plan.stop)}</b><b>{num(plan.target1)}</b><b className="ifx-up">{num(plan.target2)}</b>
            {plan.premiumEntry ? (
              <>
                <i className="ifx-down">{rs(plan.premiumStop)}</i><i>{rs(plan.premiumTarget1)}</i><i className="ifx-up">{rs(plan.premiumTarget2)}</i>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      <ul className="ifx-reasons">
        {[...(row.reasons?.technical ?? []), ...(row.reasons?.options ?? []), ...(row.reasons?.news ?? [])].map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
        {(row.reasons?.notes ?? []).map((note) => <li key={note} className="ifx-note"><TriangleAlert size={12} /> {note}</li>)}
      </ul>
      {row.explanation ? <p className="ifx-ai"><Brain size={13} /> {row.explanation}</p> : null}
      {row.headlines?.length ? (
        <details className="ifx-news">
          <summary><Newspaper size={13} /> {row.headlines.length} headlines</summary>
          <ul>
            {row.headlines.map((item) => (
              <li key={item.title} className={item.tone > 0 ? 'ifx-up' : item.tone < 0 ? 'ifx-down' : ''}>
                {item.url ? <a href={item.url} target="_blank" rel="noreferrer">{item.title}</a> : item.title}
                <span className="ia-muted"> · {item.source}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

const money = (value?: number) => (value === undefined ? '—' : `${value < 0 ? '−' : value > 0 ? '+' : ''}₹${Math.abs(Math.round(value)).toLocaleString('en-IN')}`);
const pts = (value?: number) => (value === undefined ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(Math.round(value * 10) / 10)}`);
const toneClass = (value?: number) => ((value ?? 0) > 0 ? 'ifx-up' : (value ?? 0) < 0 ? 'ifx-down' : '');
const highOf = (trade: FusionTrade) => Math.max(trade.premiumHigh ?? 0, trade.premiumExit ?? 0, trade.lastPrice ?? 0);

/** Phase 2: every alert paper-traded on its ATM option (1 lot), with totals. */
function PaperTrades({ paper }: { paper: FusionOverview['paper'] }) {
  return (
    <Card title="Paper trades" count={paper.open.length} note="Every alert on its ATM option at the real price · 1 lot · P&L net of estimated charges. No orders.">
      <div className="ifx-stats">
        <StatsTile label="Today" stats={paper.stats.today} />
        <StatsTile label="Last 30 days" stats={paper.stats.month} />
        <StatsTile label="All time" stats={paper.stats.all} />
      </div>
      {paper.open.length ? (
        <>
          <h3 className="ifx-subtitle">Open</h3>
          <div className="ifx-table-wrap">
            <table className="ia-table ifx-table">
              <thead><tr><th>Entry</th><th>Option</th><th>Buy</th><th>Now</th><th>High</th><th>Pts</th><th>P&amp;L</th><th>Index SL · TP1 · TP2</th></tr></thead>
              <tbody>
                {paper.open.map((trade) => (
                  <tr key={trade.id}>
                    <td>{fusionTime(trade.entryAt)}</td>
                    <td><span className={`ifx-badge ${trade.optionType === 'CE' ? 'ifx-ce' : 'ifx-pe'}`}>{trade.underlying} {trade.strike} {trade.optionType}</span></td>
                    <td>{rs(trade.premiumEntry)}</td>
                    <td>{rs(trade.lastPrice)}</td>
                    <td className="ifx-high">{rs(highOf(trade))}</td>
                    <td className={toneClass(trade.livePoints)}>{pts(trade.livePoints)}</td>
                    <td className={toneClass(trade.livePnl)}>{money(trade.livePnl)}</td>
                    <td>{num(trade.spotStop)} · {num(trade.spotTarget1)}{trade.target1Done ? ' ✓' : ''} · {num(trade.spotTarget2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
      <h3 className="ifx-subtitle">Closed</h3>
      {paper.recent.length === 0 ? (
        <p className="ia-empty">No closed paper trade yet. Each new alert opens one.</p>
      ) : (
        <div className="ifx-table-wrap">
          <table className="ia-table ifx-table">
            <thead><tr><th>Entry</th><th>Option</th><th>Buy → Sell</th><th>High</th><th>Pts</th><th>Net P&amp;L</th><th>Exit</th></tr></thead>
            <tbody>
              {paper.recent.map((trade) => (
                <tr key={trade.id}>
                  <td>{fusionDayTime(trade.entryAt)}</td>
                  <td><span className={`ifx-badge ${trade.optionType === 'CE' ? 'ifx-ce' : 'ifx-pe'}`}>{trade.underlying} {trade.strike} {trade.optionType}</span></td>
                  <td>{rs(trade.premiumEntry)} → {rs(trade.premiumExit)}</td>
                  <td className="ifx-high">{rs(highOf(trade))}</td>
                  <td className={toneClass(trade.points)}>{pts(trade.points)}</td>
                  <td className={toneClass(trade.netPnl)}>{money(trade.netPnl)}</td>
                  <td>{EXIT_LABEL[trade.exitReason ?? ''] ?? '—'}{trade.target1Done && trade.exitReason !== 'TARGET' ? ' (after TP1)' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function StatsTile({ label, stats }: { label: string; stats: FusionTradeStats }) {
  return (
    <div className="ifx-stat">
      <span>{label}</span>
      <strong className={toneClass(stats.netPnl)}>{money(stats.netPnl)}</strong>
      <small>{stats.trades} trades · {stats.winRate}% won · {pts(stats.points)} pts</small>
      <small>{stats.targets} TP2 · {stats.stops} SL</small>
    </div>
  );
}

/** Score from -100 to +100 on a red-to-green track. */
function ScoreGauge({ score }: { score: number }) {
  const left = `${(score + 100) / 2}%`;
  return (
    <div className="ifx-gauge" aria-label={`Score ${score}`}>
      <div className="ifx-gauge-track">
        <span className="ifx-gauge-band ifx-gauge-sell" />
        <span className="ifx-gauge-band ifx-gauge-buy" />
        <i style={{ left }} />
      </div>
      <div className="ifx-gauge-labels"><span>−100 PE</span><strong>{signed(score)}</strong><span>CE +100</span></div>
    </div>
  );
}

function PartBar({ label, value }: { label: string; value?: number }) {
  const width = value === undefined ? 0 : Math.abs(value) / 2;
  return (
    <div className="ifx-part">
      <span>{label}</span>
      <div className="ifx-part-track">
        <i className={value !== undefined && value < 0 ? 'ifx-part-neg' : 'ifx-part-pos'}
          style={{ width: `${width}%`, [value !== undefined && value < 0 ? 'right' : 'left']: '50%' }} />
      </div>
      <b>{signed(value)}</b>
    </div>
  );
}

/** Today's scores; the middle line is 0. */
function Sparkline({ points }: { points: Array<{ at: number; score: number }> }) {
  if (points.length < 2) return <div className="ifx-spark ifx-spark-empty">Today&apos;s score line appears after two scans.</div>;
  const w = 300;
  const h = 56;
  const x = (i: number) => (i / (points.length - 1)) * w;
  const y = (score: number) => h / 2 - (score / 100) * (h / 2 - 3);
  const line = points.map((point, i) => `${x(i).toFixed(1)},${y(point.score).toFixed(1)}`).join(' ');
  const lastPoint = points[points.length - 1];
  return (
    <svg className="ifx-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label="Today's score line">
      <line x1="0" x2={w} y1={h / 2} y2={h / 2} className="ifx-spark-zero" />
      <polyline points={line} className={lastPoint.score >= 0 ? 'ifx-spark-pos' : 'ifx-spark-neg'} />
    </svg>
  );
}
