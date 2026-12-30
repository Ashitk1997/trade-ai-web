'use client';

import { useEffect, useRef, useState } from 'react';
import { TelegramOnly } from './telegram-only';
import { Award, FileSpreadsheet, Rocket, FileText, LoaderCircle, Send, ShieldAlert, Target, TrendingDown, TrendingUp, X } from 'lucide-react';
import {
  indiaApi as api, rupees, tone,
  type HistoryInsights, type IndiaPositionHistory, type ReportChats, type ReportFile,
} from '@/lib/india-auto-trade';

const shortDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', day: '2-digit', month: 'short' });
const whole = (value: number) => rupees(Math.round(value));
const compact = (value: number) => {
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (abs >= 100_000) return `${sign}₹${(abs / 100_000).toFixed(abs >= 1_000_000 ? 0 : 1)}L`;
  if (abs >= 1_000) return `${sign}₹${(abs / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return `${sign}₹${Math.round(abs)}`;
};

/** Win-rate ring. */
export function Ring({ rate }: { rate: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <svg className="ipx-ring" viewBox="0 0 88 88" role="img" aria-label={`Win rate ${rate}%`}>
      <circle cx="44" cy="44" r={r} className="ipx-ring-track" />
      <circle
        cx="44" cy="44" r={r} className={rate >= 50 ? 'ipx-ring-up' : 'ipx-ring-down'}
        strokeDasharray={`${(Math.min(100, Math.max(0, rate)) / 100) * c} ${c}`} transform="rotate(-90 44 44)"
      />
      <text x="44" y="47" textAnchor="middle" className="ipx-ring-value">{rate}%</text>
      <text x="44" y="61" textAnchor="middle" className="ipx-ring-label">WIN RATE</text>
    </svg>
  );
}

/** Day net as bars, the running total as a line. */
function DailyChart({ daily }: { daily: HistoryInsights['daily'] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 720;
  const H = 180;
  const left = 52;
  const right = W - 8;
  const top = 12;
  const bottom = H - 24;
  const values = [...daily.map((d) => d.netPnl), ...daily.map((d) => d.cumulative), 0];
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const y = (value: number) => bottom - ((value - min) / span) * (bottom - top);
  const step = (right - left) / daily.length;
  const barW = Math.max(2, Math.min(28, step * 0.6));
  const x = (i: number) => left + step * i + step / 2;
  const line = daily.map((d, i) => `${x(i)},${y(d.cumulative)}`).join(' ');
  const every = Math.max(1, Math.ceil(daily.length / 8));
  const shown = hover === null ? daily[daily.length - 1] : daily[hover];
  return (
    <div className="ipx-chart">
      <div className="ipx-chart-head">
        <span className="ipx-label">Daily net P&amp;L</span>
        <span className="ipx-chart-tip">
          {shortDay(shown.day)} · {shown.trades} {shown.trades === 1 ? 'trade' : 'trades'} · Day <b style={tone(shown.netPnl)}>{whole(shown.netPnl)}</b>
          {' '}· Total <b style={tone(shown.cumulative)}>{whole(shown.cumulative)}</b>
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="ipx-chart-svg" onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="ipx-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--amber)" stopOpacity=".32" />
            <stop offset="1" stopColor="var(--amber)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[max, (max + min) / 2, min].map((value) => (
          <g key={value}>
            <line x1={left} x2={right} y1={y(value)} y2={y(value)} className="ipx-grid" />
            <text x={left - 6} y={y(value) + 4} textAnchor="end" className="ipx-axis">{compact(value)}</text>
          </g>
        ))}
        <line x1={left} x2={right} y1={y(0)} y2={y(0)} className="ipx-zero" />
        {daily.length > 1 ? <polygon points={`${x(0)},${y(0)} ${line} ${x(daily.length - 1)},${y(0)}`} fill="url(#ipx-area)" /> : null}
        {daily.map((d, i) => (
          <g key={d.day} onMouseEnter={() => setHover(i)}>
            <rect x={left + step * i} y={top} width={step} height={bottom - top} fill="transparent" />
            <rect
              x={x(i) - barW / 2} y={Math.min(y(0), y(d.netPnl))} width={barW} height={Math.max(1.5, Math.abs(y(d.netPnl) - y(0)))}
              rx={Math.min(4, barW / 3)} className={d.netPnl >= 0 ? 'ipx-bar-up' : 'ipx-bar-down'} opacity={hover === null || hover === i ? 1 : 0.45}
            />
          </g>
        ))}
        {daily.length > 1 ? <polyline points={line} className="ipx-line" /> : null}
        {daily.map((d, i) => (i % every === 0 || i === daily.length - 1
          ? <text key={d.day} x={x(i)} y={H - 6} textAnchor="middle" className="ipx-axis">{shortDay(d.day)}</text>
          : null))}
      </svg>
    </div>
  );
}

/** The top of the Closed tab: net P&L, win rate, the key numbers, the days and the strategies. */
export function ClosedInsights({ history }: { history: IndiaPositionHistory }) {
  const s = history.summary;
  const k = history.insights;
  const up = s.netPnl >= 0;
  const losses = k?.losses ?? s.trades - s.wins;
  const tiles = k ? [
    { icon: <Target size={13} />, label: 'Profit factor', value: k.profitFactor === null ? (s.trades ? '∞' : '—') : k.profitFactor.toFixed(2), tone: k.profitFactor === null || k.profitFactor >= 1 ? 1 : -1 },
    { icon: <TrendingUp size={13} />, label: 'Avg win', value: k.avgWin ? whole(k.avgWin) : '—', tone: 1 },
    { icon: <TrendingDown size={13} />, label: 'Avg loss', value: k.avgLoss ? whole(k.avgLoss) : '—', tone: -1 },
    { icon: <ShieldAlert size={13} />, label: 'Max drawdown', value: k.maxDrawdown ? whole(-k.maxDrawdown) : '—', tone: k.maxDrawdown ? -1 : 0 },
    { icon: <Award size={13} />, label: 'Best trade', value: k.best ? whole(k.best.netPnl) : '—', sub: k.best ? `${k.best.contract} · ${shortDay(k.best.tradingDay)}` : '', tone: 1 },
    { icon: <X size={13} />, label: 'Worst trade', value: k.worst ? whole(k.worst.netPnl) : '—', sub: k.worst ? `${k.worst.contract} · ${shortDay(k.worst.tradingDay)}` : '', tone: -1 },
    ...(k.high?.trades ? [
      { icon: <Rocket size={13} />, label: 'High P&L', value: whole(k.high.pnl), sub: `${k.high.points > 0 ? '+' : ''}${Math.round(k.high.points * 100) / 100} pts · held to the best price`, tone: 2 },
      { icon: <Rocket size={13} />, label: 'Missed profit', value: rupees(Math.round(k.high.missed)).replace(/^[+]/, ''), sub: `High P&L − P&L · ${k.high.trades} ${k.high.trades === 1 ? 'trade' : 'trades'}`, tone: 2 },
    ] : []),
  ] : [];
  const bestGroup = Math.max(1, ...(k?.byStrategy ?? []).map((g) => Math.abs(g.netPnl)));

  return (
    <div className="ipx">
      <div className={`ipx-hero ${up ? 'ipx-hero-up' : 'ipx-hero-down'}`}>
        <div className="ipx-hero-main">
          <span className="ipx-label">Net P&amp;L · after charges</span>
          <strong className="ipx-net" style={tone(s.netPnl)}>{rupees(s.netPnl)}</strong>
          <div className="ipx-hero-row">
            <span>Gross <b style={tone(s.pnl)}>{rupees(s.pnl)}</b></span>
            <span>Brokerage <b className="ip-down">−{rupees(s.charges)}</b></span>
            <span><b>{s.trades}</b> {s.trades === 1 ? 'trade' : 'trades'}</span>
            <span><b className="ip-up">{s.wins}W</b> / <b className="ip-down">{losses}L</b></span>
          </div>
        </div>
        <Ring rate={s.winRate} />
      </div>

      {k && s.trades ? (
        <>
          <div className="ipx-tiles">
            {tiles.map((tile) => (
              <div key={tile.label} className={`ipx-tile ${tile.tone === 2 ? 'ipx-tile-high' : tile.tone > 0 ? 'ipx-tile-up' : tile.tone < 0 ? 'ipx-tile-down' : ''}`}>
                <span className="ipx-label">{tile.icon} {tile.label}</span>
                <b>{tile.value}</b>
                {tile.sub ? <small>{tile.sub}</small> : null}
              </div>
            ))}
          </div>
          <div className="ipx-split">
            {k.daily.length > 1 ? <DailyChart daily={k.daily} /> : null}
            <div className="ipx-groups">
              <span className="ipx-label">By strategy</span>
              {k.byStrategy.slice(0, 6).map((g) => (
                <div key={g.id} className="ipx-group">
                  <div className="ipx-group-top">
                    <span>{g.name}</span>
                    <b style={tone(g.netPnl)}>{whole(g.netPnl)}</b>
                  </div>
                  <div className="ipx-meter"><i className={g.netPnl >= 0 ? 'ipx-bar-up' : 'ipx-bar-down'} style={{ width: `${Math.max(3, (Math.abs(g.netPnl) / bestGroup) * 100)}%` }} /></div>
                  <small>{g.trades} {g.trades === 1 ? 'trade' : 'trades'} · {g.winRate}% win</small>
                </div>
              ))}
              {k.byIndex.length > 1 ? (
                <div className="ipx-chips">
                  {k.byIndex.map((g) => <span key={g.id} className="ipx-chip">{g.name} <b style={tone(g.netPnl)}>{compact(g.netPnl)}</b></span>)}
                </div>
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

function saveFile(file: ReportFile) {
  const bytes = Uint8Array.from(atob(file.data), (char) => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: file.mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = file.filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2_000);
}

/** Download the filtered history as a PDF or CSV, or send the summary picture and the PDF to one of the user's Telegram chats. */
export function ReportActions({ query, disabled }: { query: string; disabled: boolean }) {
  const [busy, setBusy] = useState<'pdf' | 'csv' | 'telegram' | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [chats, setChats] = useState<ReportChats | null>(null);
  const [chatId, setChatId] = useState('');
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => { if (box.current && !box.current.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  async function download(format: 'pdf' | 'csv') {
    setBusy(format);
    setMessage(null);
    try {
      const file = await api<ReportFile>(`positions/history/export?${query}&format=${format}`);
      saveFile(file);
      setMessage({ ok: true, text: `${format.toUpperCase()} downloaded · ${file.trades} ${file.trades === 1 ? 'trade' : 'trades'}.` });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Could not make the report.' });
    } finally {
      setBusy(null);
    }
  }

  async function openTelegram() {
    setOpen((value) => !value);
    setMessage(null);
    if (chats) return;
    try {
      const next = await api<ReportChats>('positions/report-chats');
      setChats(next);
      setChatId(next.chats[0]?.id ?? '');
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Could not load your Telegram chats.' });
    }
  }

  async function send() {
    if (!chatId) return;
    setBusy('telegram');
    setMessage(null);
    try {
      const body = { ...Object.fromEntries(new URLSearchParams(query)), chatId };
      delete (body as Record<string, string>).page;
      const result = await api<{ trades: number }>('positions/history/telegram', 'POST', body);
      setMessage({ ok: true, text: `Sent to Telegram · summary picture and PDF (${result.trades} ${result.trades === 1 ? 'trade' : 'trades'}).` });
      setOpen(false);
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Could not send to Telegram.' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="ipx-actions" ref={box}>
      <button type="button" className="ipx-action ipx-action-pdf" disabled={disabled || busy !== null} onClick={() => void download('pdf')}>
        {busy === 'pdf' ? <LoaderCircle size={14} className="spin" /> : <FileText size={14} />} PDF
      </button>
      <button type="button" className="ipx-action" disabled={disabled || busy !== null} onClick={() => void download('csv')}>
        {busy === 'csv' ? <LoaderCircle size={14} className="spin" /> : <FileSpreadsheet size={14} />} CSV
      </button>
      <TelegramOnly>
        <button type="button" className="ipx-action ipx-action-tg" disabled={disabled || busy !== null} onClick={() => void openTelegram()} aria-expanded={open}>
          {busy === 'telegram' ? <LoaderCircle size={14} className="spin" /> : <Send size={14} />} Telegram
        </button>
      </TelegramOnly>
      {open ? (
        <div className="ipx-pop" role="dialog" aria-label="Send to Telegram">
          <strong><Send size={13} /> Send report to Telegram</strong>
          {!chats ? (
            <p className="ia-muted"><LoaderCircle size={13} className="spin" /> Loading your chats…</p>
          ) : !chats.configured ? (
            <p className="ia-muted">Telegram is not set up on this server.</p>
          ) : chats.chats.length === 0 ? (
            <p className="ia-muted">No Telegram chat is linked to your account. Add your chat ID on India alerts or on Auto trade, then try again.</p>
          ) : (
            <>
              <select value={chatId} onChange={(event) => setChatId(event.target.value)} aria-label="Telegram chat">
                {chats.chats.map((chat) => <option key={chat.id} value={chat.id}>{chat.label}</option>)}
              </select>
              <p className="ia-muted">The summary picture and the PDF, for the filters you picked.</p>
              <button type="button" className="ia-btn ia-btn-primary ia-btn-sm" disabled={busy !== null || !chatId} onClick={() => void send()}>
                {busy === 'telegram' ? <LoaderCircle size={13} className="spin" /> : <Send size={13} />} Send now
              </button>
            </>
          )}
        </div>
      ) : null}
      {message ? <span className={message.ok ? 'ipx-msg ipx-msg-ok' : 'ipx-msg ipx-msg-err'} role="status">{message.text}</span> : null}
    </div>
  );
}
