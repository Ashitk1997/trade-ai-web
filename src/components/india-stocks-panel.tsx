'use client';

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { BellRing, LoaderCircle, Search, Star } from 'lucide-react';
import { indiaApi, type ReportFile } from '@/lib/india-auto-trade';
import {
  candleTime, countStocks, MONTH_TF, percentText, pickStocks, pickYears, rupees, signalResult, sinceEntry, STOCK_FILTERS, stockExportPath, stockStatus, timeframeName, YEAR_FILTERS, YEAR_SORTS, YEAR_TF,
  type StockAlert, type StockChart, type StockFilter, type StockRow, type StocksOverview, type YearSort,
} from '@/lib/india-stocks';
import { useOwnerAccess } from '@/lib/owner-access';
import { parseGroupList, tgFetchJson } from '@/lib/telegram-group-signals-fetch';
import { Card } from './india-auto-trade-panel';
import { IndiaStockChart } from './india-stock-chart';
import { ReportDownloads } from './report-downloads';
import { TelegramChatSelect, type TelegramChat } from './telegram-chat-select';

const REFRESH_MS = 30_000;
const PAGE = 100;
type Tab = 'watch' | 'signals' | 'alerts';

const tone = (value?: number) => ({ color: !value ? undefined : value > 0 ? 'var(--mint)' : 'var(--red)' });

/** Nifty 500 watch: where every stock is against its Ichimoku cloud, and Telegram alerts. No order is ever placed. */
export function IndiaStocksPanel() {
  const { telegram } = useOwnerAccess();
  const [timeframe, setTimeframe] = useState(1440);
  const [data, setData] = useState<StocksOverview | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>('watch');
  const [groups, setGroups] = useState<TelegramChat[]>([]);
  const wanted = useRef(timeframe);

  const load = useCallback(async (tf: number) => {
    try {
      const next = await indiaApi<StocksOverview>(`stocks?timeframe=${tf}`);
      if (wanted.current !== tf) return; // another timeframe was picked meanwhile
      setData(next);
      setLoadError('');
    } catch (error) {
      if (wanted.current === tf) setLoadError(error instanceof Error ? error.message : 'Could not load the Nifty 500.');
    }
  }, []);

  useEffect(() => {
    wanted.current = timeframe;
    void load(timeframe);
    const timer = setInterval(() => { if (!document.hidden) void load(timeframe); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load, timeframe]);

  useEffect(() => {
    void tgFetchJson('groups')
      .then(({ ok, payload }) => setGroups(ok ? parseGroupList(payload).map(({ chatId, title }) => ({ chatId, title })) : []))
      .catch(() => setGroups([]));
  }, []);

  async function act(path: string, body: unknown) {
    setBusy(true);
    setActionError('');
    try {
      await indiaApi(`stocks/${path}`, 'PUT', body);
      await load(timeframe);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Request failed.');
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return loadError
      ? <p className="form-error">{loadError}</p>
      : <p className="secure-note"><LoaderCircle size={14} className="spin" /> Loading the Nifty 500…</p>;
  }

  const { loading } = data;
  const stale = data.timeframe !== timeframe;
  const on = data.alerts.filter((row) => row.enabled).length;
  return (
    <div className="ia-page">
      {!data.planAllowed ? (
        <div className="ia-upsell">
          <BellRing size={18} />
          <div>
            <strong>The Nifty 500 watch is not in your plan</strong>
            <span>It shows all 500 stocks against their Ichimoku cloud from 15 minutes to one month, the results of the years, and sends Telegram alerts.</span>
          </div>
          <Link className="ia-btn ia-btn-primary" href="/billing?feature=india_candlestick">See plans</Link>
        </div>
      ) : null}
      <div className="ia-row">
        <span className="ia-pill">Alerts only · no orders</span>
        <span className={`ia-pill ${data.upstoxConfigured ? 'ia-pill-ok' : 'ia-pill-bad'}`}>{data.upstoxConfigured ? 'Market data on' : 'Market data off'}</span>
        {telegram ? <span className="ia-pill"><BellRing size={12} /> {on ? `Alerts on: ${data.alerts.filter((row) => row.enabled).map((row) => timeframeName(row.timeframe)).join(', ')}` : 'No alerts on'}</span> : null}
        {data.barTime ? <span className="ia-muted">{data.timeframe === YEAR_TF ? 'Day candles up to' : 'Last closed candle'} {candleTime(data.barTime, data.timeframe)} · prices {data.pricesAt ? candleTime(data.pricesAt, 1) : 'of the last close'}</span> : null}
      </div>
      {loading.loaded < loading.total ? (
        <p className="secure-note"><LoaderCircle size={14} className="spin" /> Reading price history: {loading.loaded} of {loading.total} stocks. The first time takes about an hour.</p>
      ) : null}
      {loading.error && data.planAllowed ? <p className="form-error">{loading.error}</p> : null}
      {loadError ? <p className="form-error">{loadError}</p> : null}
      {actionError ? <p className="form-error">{actionError}</p> : null}

      <div className="nst-bar">
        <div className="nst-chips" role="group" aria-label="Timeframe">
          {data.timeframes.map((tf) => (
            <button key={tf} type="button" aria-pressed={timeframe === tf} className={`nst-chip ${timeframe === tf ? 'nst-chip-on' : ''}`} onClick={() => setTimeframe(tf)}>
              {timeframeName(tf)}
            </button>
          ))}
          {stale ? <LoaderCircle size={14} className="spin" /> : null}
        </div>
        <nav className="ia-tabs" role="tablist" aria-label="Nifty 500">
          {([['watch', 'Watch', data.stocks.length], ['signals', 'Signals', data.signals.length], ['alerts', 'Telegram alerts', on]] as [Tab, string, number][]).filter(([id]) => id !== 'alerts' || telegram).map(([id, label, count]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={`ia-tab ${tab === id ? 'ia-tab-on' : ''}`} onClick={() => setTab(id)}>
              {label}{count ? <span className="ia-count">{count}</span> : null}
            </button>
          ))}
        </nav>
      </div>

      {tab === 'watch' && data.timeframe === YEAR_TF ? <Years data={data} busy={busy} onStar={(symbol, starred) => void act('stars', { symbol, starred })} /> : null}
      {tab === 'watch' && data.timeframe !== YEAR_TF ? <Watch data={data} busy={busy} onStar={(symbol, starred) => void act('stars', { symbol, starred })} /> : null}
      {tab === 'signals' ? <Signals data={data} /> : null}
      {tab === 'alerts' && telegram ? (
        <Card title="Telegram alerts" note="One message for each candle that closes with news: new BUY, and when to leave.">
          {!data.telegramConfigured ? <p className="ia-error">Telegram is not set up on the server yet. Alerts cannot be sent.</p> : null}
          {!data.defaultChatId ? <p className="ia-muted">No default group yet. Pick a group in each row, or set the default under <Link href="/indian/strategies">Index Strategies</Link>.</p> : null}
          <div className="nst-alerts">
            {data.alerts.map((row) => (
              <AlertRow
                key={`${row.timeframe}-${row.telegramChatId}`} row={row} groups={groups} busy={busy} allowed={data.planAllowed}
                onSave={(change) => void act('alerts', { timeframe: row.timeframe, ...change })}
              />
            ))}
          </div>
          <p className="ia-muted">SELL is information only: shares cannot be sold short and kept overnight. 15m and 30m bring many messages over 500 stocks; starred stocks only keeps it quiet. 1W comes after the last trading day of the week and 1M after that of the month; when that weekday is a holiday, on the next trading day.</p>
        </Card>
      ) : null}
    </div>
  );
}

function AlertRow({ row, groups, busy, allowed, onSave }: {
  row: StockAlert; groups: TelegramChat[]; busy: boolean; allowed: boolean; onSave: (change: Partial<StockAlert>) => void;
}) {
  const [chat, setChat] = useState(row.telegramChatId);
  const name = timeframeName(row.timeframe);
  return (
    <div className="nst-alert">
      <button
        type="button" role="switch" aria-checked={row.enabled} className="ia-switch" aria-label={`${name} alerts`}
        disabled={busy || (!allowed && !row.enabled)} onClick={() => onSave({ enabled: !row.enabled })}
      >
        <span />
      </button>
      <strong>{name}</strong>
      <label><input type="checkbox" checked={row.starredOnly} disabled={busy} onChange={(event) => onSave({ starredOnly: event.target.checked })} /> Starred stocks only</label>
      <label><input type="checkbox" checked={row.withSell} disabled={busy} onChange={(event) => onSave({ withSell: event.target.checked })} /> SELL too (information)</label>
      <TelegramChatSelect value={chat} onChange={setChat} groups={groups} emptyLabel="Default group" label={`Telegram group for ${name}`} />
      {chat.trim() !== row.telegramChatId ? (
        <button type="button" className="ia-btn ia-btn-sm" disabled={busy} onClick={() => onSave({ telegramChatId: chat.trim() })}>Save group</button>
      ) : null}
      {row.lastError ? <p className="ia-error">{row.lastError}</p> : null}
    </div>
  );
}

function Watch({ data, busy, onStar }: { data: StocksOverview; busy: boolean; onStar: (symbol: string, starred: boolean) => void }) {
  const [filter, setFilter] = useState<StockFilter>('all');
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState('');
  const stars = useMemo(() => new Set(data.stars), [data.stars]);
  const industries = useMemo(() => [...new Set(data.stocks.map((row) => row.industry))].sort(), [data.stocks]);
  const rows = useMemo(() => pickStocks(data.stocks, filter, stars, search, industry), [data.stocks, filter, stars, search, industry]);
  if (!data.stocks.length) return null;
  return (
    <Card title="Stocks" count={rows.length}>
      <div className="nst-filters">
        <div className="nst-chips" role="group" aria-label="Show">
          {STOCK_FILTERS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} className={`nst-chip ${filter === id ? 'nst-chip-on' : ''}`} onClick={() => { setFilter(id); setLimit(PAGE); }}>
              {label} <small>{countStocks(data.stocks, id, stars)}</small>
            </button>
          ))}
        </div>
        <label className="nst-search"><Search size={14} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Symbol or company" aria-label="Search stocks" /></label>
        <select value={industry} onChange={(event) => setIndustry(event.target.value)} aria-label="Industry">
          <option value="">All industries</option>
          {industries.map((one) => <option key={one}>{one}</option>)}
        </select>
      </div>
      <ReportDownloads
        label="Download this list" formats={['pdf', 'csv']} unit={['stock', 'stocks']} disabled={!rows.length}
        load={(format) => indiaApi<ReportFile>(stockExportPath({ list: 'watch', timeframe: data.timeframe, filter, search, industry }, format))}
      />
      {rows.length === 0 ? <p className="ia-empty">No stock matches.</p> : (
        <div className="open-positions-table-wrap">
          <table className="ia-table nst-table">
            <thead><tr><th aria-label="Star" /><th>Stock</th><th>Price</th><th>Day</th><th>Trend</th><th>Signal</th><th>Entry</th><th>SL</th><th>Since entry</th></tr></thead>
            <tbody>
              {rows.slice(0, limit).map((row) => (
                <Fragment key={row.symbol}>
                  <Line row={row} starred={stars.has(row.symbol)} open={open === row.symbol} busy={busy} onStar={onStar} onOpen={() => setOpen(open === row.symbol ? '' : row.symbol)} />
                  {open === row.symbol ? <tr className="nst-detail"><td colSpan={9}><Chart symbol={row.symbol} timeframe={data.timeframe} barTime={data.barTime} /></td></tr> : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > limit ? <button type="button" className="ia-btn nst-more" onClick={() => setLimit(limit + PAGE)}>Show more ({rows.length - limit})</button> : null}
    </Card>
  );
}

/** Results by calendar year. The cloud cannot be drawn on years: it needs 81 candles. */
function Years({ data, busy, onStar }: { data: StocksOverview; busy: boolean; onStar: (symbol: string, starred: boolean) => void }) {
  const [filter, setFilter] = useState<StockFilter>('all');
  const [sort, setSort] = useState<YearSort>('up');
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState('');
  const stars = useMemo(() => new Set(data.stars), [data.stars]);
  const industries = useMemo(() => [...new Set(data.stocks.map((row) => row.industry))].sort(), [data.stocks]);
  const rows = useMemo(() => pickYears(data.stocks, filter, stars, search, industry, sort), [data.stocks, filter, stars, search, industry, sort]);
  const year = Number(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 4));
  if (!data.stocks.length) return null;
  return (
    <Card title="Results by year" count={rows.length} note="Price change only, without dividends. A dash: not listed the whole year. No signals here: the cloud needs 81 candles, and no stock has 81 years. A stock opens its monthly chart.">
      <div className="nst-filters">
        <div className="nst-chips" role="group" aria-label="Show">
          {YEAR_FILTERS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} className={`nst-chip ${filter === id ? 'nst-chip-on' : ''}`} onClick={() => { setFilter(id); setLimit(PAGE); }}>
              {label} <small>{countStocks(data.stocks, id, stars)}</small>
            </button>
          ))}
        </div>
        <label className="nst-search"><Search size={14} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Symbol or company" aria-label="Search stocks" /></label>
        <select value={industry} onChange={(event) => setIndustry(event.target.value)} aria-label="Industry">
          <option value="">All industries</option>
          {industries.map((one) => <option key={one}>{one}</option>)}
        </select>
        <select value={sort} onChange={(event) => setSort(event.target.value as YearSort)} aria-label="Order">
          {YEAR_SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>
      <ReportDownloads
        label="Download this list" formats={['pdf', 'csv']} unit={['stock', 'stocks']} disabled={!rows.length}
        load={(format) => indiaApi<ReportFile>(stockExportPath({ list: 'watch', timeframe: YEAR_TF, filter, search, industry, sort }, format))}
      />
      {rows.length === 0 ? <p className="ia-empty">No stock matches.</p> : (
        <div className="open-positions-table-wrap">
          <table className="ia-table nst-table">
            <thead>
              <tr>
                <th aria-label="Star" /><th>Stock</th><th>Price</th><th>{year} so far</th>{[1, 2, 3, 4, 5].map((ago) => <th key={ago}>{year - ago}</th>)}
                <th>52W high</th><th>From high</th><th>52W low</th><th>From low</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map(({ symbol, name, price, year: result }) => (
                <Fragment key={symbol}>
                  <tr>
                    <td><StarButton symbol={symbol} starred={stars.has(symbol)} busy={busy} onStar={onStar} /></td>
                    <td><button type="button" className="nst-name" aria-expanded={open === symbol} onClick={() => setOpen(open === symbol ? '' : symbol)}><strong>{symbol}</strong><span>{name}</span></button></td>
                    <td>{rupees(price)}</td>
                    <Percent value={result?.change} />
                    {[0, 1, 2, 3, 4].map((i) => <Percent key={i} value={result?.years[i] ?? undefined} />)}
                    <td>{rupees(result?.high)}</td><Percent value={result?.fromHigh} />
                    <td>{rupees(result?.low)}</td><Percent value={result?.fromLow} />
                  </tr>
                  {open === symbol ? <tr className="nst-detail"><td colSpan={13}><Chart symbol={symbol} timeframe={MONTH_TF} barTime={data.barTime} /></td></tr> : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > limit ? <button type="button" className="ia-btn nst-more" onClick={() => setLimit(limit + PAGE)}>Show more ({rows.length - limit})</button> : null}
    </Card>
  );
}

const Percent = ({ value }: { value?: number }) => <td style={tone(value)}>{value === undefined ? '—' : percentText(value)}</td>;

function StarButton({ symbol, starred, busy, onStar }: { symbol: string; starred: boolean; busy: boolean; onStar: (symbol: string, starred: boolean) => void }) {
  return (
    <button type="button" className="nst-star" aria-pressed={starred} disabled={busy} aria-label={`${starred ? 'Unstar' : 'Star'} ${symbol}`} onClick={() => onStar(symbol, !starred)}>
      <Star size={15} fill={starred ? 'currentColor' : 'none'} />
    </button>
  );
}

function Line({ row, starred, open, busy, onStar, onOpen }: {
  row: StockRow; starred: boolean; open: boolean; busy: boolean; onStar: (symbol: string, starred: boolean) => void; onOpen: () => void;
}) {
  const status = stockStatus(row.view);
  const signal = row.view?.signal;
  const gain = sinceEntry(row);
  const label = status.tone === 'warn' ? 'neutral' : status.tone;
  return (
    <tr>
      <td><StarButton symbol={row.symbol} starred={starred} busy={busy} onStar={onStar} /></td>
      <td><button type="button" className="nst-name" aria-expanded={open} onClick={onOpen}><strong>{row.symbol}</strong><span>{row.name}</span></button></td>
      <td>{rupees(row.price)}</td>
      <td style={tone(row.changePercent)}>{row.changePercent === undefined ? '—' : percentText(row.changePercent)}</td>
      <td><span className={`ia-reason ia-reason-${label}`} title={row.view?.range}>{status.label}</span></td>
      <td>{signal ? <span className={`ia-side ${signal.side === 'BUY' ? 'ia-side-ce' : 'ia-side-pe'}`}>{signal.side}{signal.parts ? ` · ${signal.parts}/3 booked` : ''}</span> : '—'}</td>
      <td>{signal ? rupees(signal.entry) : '—'}</td>
      <td>{signal ? rupees(signal.stopLoss) : '—'}</td>
      <td style={tone(gain)}>{gain === undefined ? '—' : percentText(gain)}</td>
    </tr>
  );
}

function Chart({ symbol, timeframe, barTime }: { symbol: string; timeframe: number; barTime: number }) {
  const [chart, setChart] = useState<StockChart | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    indiaApi<StockChart>(`stocks/chart/${encodeURIComponent(symbol)}?timeframe=${timeframe}`)
      .then((next) => { if (active) { setChart(next); setError(''); } })
      .catch((problem) => { if (active) setError(problem instanceof Error ? problem.message : 'Could not load the chart.'); });
    return () => { active = false; };
  }, [symbol, timeframe, barTime]);
  if (error) return <p className="form-error">{error}</p>;
  return chart ? <IndiaStockChart chart={chart} /> : <p className="secure-note"><LoaderCircle size={14} className="spin" /> Loading the chart…</p>;
}

function Signals({ data }: { data: StocksOverview }) {
  return (
    <Card title={`Newest signals on ${timeframeName(data.timeframe)}`} count={data.signals.length} note="Entry is the close of the signal candle. The exit is the opposite cloud cross or the SL; the result is before charges.">
      <ReportDownloads
        label="Download signals" formats={['pdf', 'csv']} unit={['signal', 'signals']} disabled={!data.signals.length}
        load={(format) => indiaApi<ReportFile>(stockExportPath({ list: 'signals', timeframe: data.timeframe }, format))}
      />
      {data.signals.length === 0 ? <p className="ia-empty">{data.timeframe === YEAR_TF ? 'The year shows results only. Pick another timeframe for signals.' : 'No signal yet.'}</p> : (
        <div className="open-positions-table-wrap">
          <table className="ia-table nst-table">
            <thead><tr><th>Candle</th><th>Stock</th><th>Side</th><th>Entry</th><th>SL</th><th>Status</th><th>Exit</th><th>Result</th></tr></thead>
            <tbody>
              {data.signals.map((s) => (
                <tr key={`${s.symbol}-${s.barTime}`}>
                  <td>{candleTime(s.barTime, data.timeframe)}</td>
                  <td><strong>{s.symbol}</strong></td>
                  <td><span className={`ia-side ${s.side === 'BUY' ? 'ia-side-ce' : 'ia-side-pe'}`}>{s.side}</span></td>
                  <td>{rupees(s.entry)}</td><td>{rupees(s.stopLoss)}</td>
                  <td>{signalResult(s)}</td><td>{rupees(s.exitPrice)}</td>
                  <td style={tone(s.percent)}>{s.percent === undefined ? '—' : percentText(s.percent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
