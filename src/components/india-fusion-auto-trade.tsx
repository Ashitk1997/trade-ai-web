'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { LoaderCircle, Plug, TriangleAlert, Zap } from 'lucide-react';
import { indiaApi, istTime, rupees, type Overview } from '@/lib/india-auto-trade';
import { FUSION_INDICES } from '@/lib/india-fusion';
import {
  FUSION_AUTO_UNTIL, fusionAutoChanges, fusionAutoForm, fusionAutoGoesLive, fusionAutoProblem, fusionAutoRows, sendFusionAuto,
  type FusionAutoForm,
} from '@/lib/india-fusion-auto';
import { ConfirmActionDialog } from './confirm-action-dialog';

const REFRESH_MS = 30_000;

/** Broker account, paper or live, indices and lots for India Fusion AI. The orders are placed by India auto trade. */
export function IndiaFusionAutoTrade() {
  const [data, setData] = useState<Overview | null>(null);
  const [now, setNow] = useState(0);
  const [loadError, setLoadError] = useState('');
  /** Unsaved changes; null = the form shows what runs now. */
  const [draft, setDraft] = useState<FusionAutoForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await indiaApi<Overview>('overview'));
      setNow(Date.now());
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load the auto trade settings.');
    }
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, [load]);

  if (!data) {
    return (
      <div className="ifz-settings">
        {loadError
          ? <p className="ia-error"><TriangleAlert size={13} /> {loadError} <button type="button" className="ia-btn ia-btn-sm" onClick={() => void load()}>Try again</button></p>
          : <p className="ifz-hint"><LoaderCircle size={14} className="spin" /> Loading…</p>}
      </div>
    );
  }

  const { account } = data;
  const strategy = data.options.strategies.find((row) => row.id === 'FUSION_AI');
  const rows = fusionAutoRows(data.deployments);
  const running = rows.some((row) => row.enabled);
  const form = draft ?? fusionAutoForm(rows, FUSION_INDICES);
  const broker = data.options.brokers.find((row) => row.id === account?.brokerId);
  const brokerName = broker?.name ?? account?.brokerId ?? 'broker';
  const loginEnded = Boolean(account) && new Date(account!.tokenExpiresAt).getTime() <= now;
  const maxLots = data.live?.maxLots ?? 0;
  const problem = fusionAutoProblem(form, maxLots);
  const changes = problem ? [] : fusionAutoChanges(form, rows);
  const goesLive = fusionAutoGoesLive(form, rows);
  const mixed = new Set(rows.filter((row) => row.enabled).map((row) => row.mode ?? 'PAPER')).size > 1;
  const blocked = !data.planAllowed || strategy?.locked ? 'Your plan does not include this. Auto trade needs the India plan or add-on.'
    : !strategy ? 'India Fusion AI is switched off for auto trade on your account.'
      : !account ? 'Connect a broker account first.' : '';
  const edit = (change: Partial<FusionAutoForm>) => { setNotice(''); setDraft({ ...form, ...change }); };
  const pick = (index: string, change: Partial<{ on: boolean; lots: string }>) =>
    edit({ picks: { ...form.picks, [index]: { ...form.picks[index], ...change } } });

  async function send(list: ReturnType<typeof fusionAutoChanges>, done: string) {
    setBusy(true);
    setProblems([]);
    setNotice('');
    const failed = await sendFusionAuto(list, (path, method, body) => indiaApi(path, method, body));
    await load();
    // The unsaved form stays after a problem, so Save tries only what is still missing.
    if (!failed.length) { setDraft(null); setNotice(done); }
    setProblems(failed);
    setBusy(false);
  }
  const save = () => void send(changes, running ? 'Settings saved. They apply from the next trade.' : `Auto trade started${form.mode === 'LIVE' ? ' with real orders' : ' on paper'}.`);

  function toggle() {
    setNotice('');
    setProblems([]);
    if (running) {
      const stops = rows.filter((row) => row.enabled).map((row) => ({ underlying: row.underlying, id: row._id, patch: { enabled: false } }));
      void send(stops, 'Auto trade stopped. A trade that is open still runs to its own exit.');
    } else setDraft(draft ? null : form);
  }

  const showForm = running || draft !== null;
  return (
    <div className="ifz-settings">
      <div className="ifz-setting ifz-setting-col">
        <div><b>Broker account</b><small>The orders of India Fusion AI go to this account</small></div>
        {account ? (
          <>
            <select className="ifz-select" aria-label="Broker account" value="account" onChange={() => undefined}>
              <option value="account">{brokerName} · {account.clientId}</option>
            </select>
            {loginEnded ? (
              <p className="ia-error"><TriangleAlert size={13} /> The {brokerName} login has ended. Live trading needs it: <Link href="/indian/auto-trade">log in again</Link>.</p>
            ) : <small>Logged in till {istTime(account.tokenExpiresAt)}. One account can be connected; change it on the <Link href="/indian/auto-trade">Auto trade page</Link>.</small>}
          </>
        ) : <Link className="ifz-btn-primary" href="/indian/auto-trade"><Plug size={14} /> Connect broker</Link>}
      </div>

      <div className="ifz-setting">
        <div>
          <b>Auto trade</b>
          <small>{running ? 'On: new trades are taken by themselves' : draft ? 'Choose below, then tap Start auto trade' : 'Off: no trade is taken'}</small>
        </div>
        <button type="button" role="switch" aria-label="Auto trade" aria-checked={showForm} className="ia-switch"
          disabled={busy || (!running && blocked !== '')} onClick={toggle}><span /></button>
      </div>
      {blocked ? <p className="ifz-hint">{blocked}</p> : null}
      {running && !data.engineRunning ? <p className="ia-error"><TriangleAlert size={13} /> The trading engine is not running on the server, so nothing is traded now.</p> : null}

      {showForm ? (
        <>
          <div className="ifz-setting ifz-setting-col">
            <div><b>Paper or live</b><small>{data.live?.allowed ? 'Live places real orders with your broker' : 'Live trading is not open for your account yet'}</small></div>
            <div className="ifz-seg" role="radiogroup" aria-label="Paper or live">
              <button type="button" role="radio" aria-checked={form.mode === 'PAPER'} className={form.mode === 'PAPER' ? 'on' : ''} disabled={busy}
                onClick={() => edit({ mode: 'PAPER' })}>Paper<small>No real money</small></button>
              <button type="button" role="radio" aria-checked={form.mode === 'LIVE'} className={form.mode === 'LIVE' ? 'on ifz-live' : ''} disabled={busy || (form.mode !== 'LIVE' && !data.live?.allowed)}
                onClick={() => edit({ mode: 'LIVE' })}>Live<small>Real orders</small></button>
            </div>
            {mixed ? <small>Now some indices run live and some on paper. Saving a change sets all of them to {form.mode === 'LIVE' ? 'live' : 'paper'}.</small> : null}
          </div>

          <div className="ifz-setting ifz-setting-col">
            <div><b>Index and lots</b><small>BANKNIFTY lost in the backtest</small></div>
            {FUSION_INDICES.map((index) => {
              const row = rows.find((one) => one.underlying === index);
              const { on, lots } = form.picks[index];
              return (
                <div key={index} className="ifz-auto-row">
                  <label><input type="checkbox" checked={on} disabled={busy} onChange={(event) => pick(index, { on: event.target.checked })} /> {index}</label>
                  {row?.enabled ? <span className={row.mode === 'LIVE' ? 'ia-tag-live ia-mini' : 'ifz-hint'}>{row.mode === 'LIVE' ? 'LIVE' : 'On paper'}</span> : null}
                  <label className="ifz-auto-lots">Lots
                    <input type="number" min={1} max={1000} step={1} aria-label={`${index} lots`} value={lots} disabled={busy || !on} onChange={(event) => pick(index, { lots: event.target.value })} />
                  </label>
                  {row?.enabled && row.lastError ? <small className="ia-error">{row.lastError}</small> : null}
                </div>
              );
            })}
          </div>

          <div className="ifz-setting ifz-setting-col">
            <div><b>New trades until</b><small>An open trade is squared off at 3:15 PM</small></div>
            <div className="ifz-seg" role="radiogroup" aria-label="New trades until">
              {FUSION_AUTO_UNTIL.map(({ value, label }) => (
                <button key={value} type="button" role="radio" aria-checked={form.entryUntil === value} className={form.entryUntil === value ? 'on' : ''}
                  disabled={busy} onClick={() => edit({ entryUntil: value })}>{label}</button>
              ))}
            </div>
          </div>

          <div className="ifz-setting">
            <div><b>SL trail for auto trade</b><small>At TP1 half is sold and the SL moves to the entry. 1 lot is held, only its SL moves</small></div>
            <button type="button" role="switch" aria-label="SL trail for auto trade" aria-checked={form.slTrail} className="ia-switch" disabled={busy}
              onClick={() => edit({ slTrail: !form.slTrail })}><span /></button>
          </div>

          {form.mode === 'LIVE' ? (
            <p className="ifz-hint">Live limits: {maxLots} lots a trade, and live trading stops for the day at a loss of {rupees(data.live?.maxDailyLoss ?? 0)}. Change them on the Auto trade page.</p>
          ) : null}
          {problem ? <p className="ia-error">{problem}</p> : null}
          <div className="ifz-auto-actions">
            {draft ? <button type="button" className="ia-btn" disabled={busy} onClick={() => { setDraft(null); setProblems([]); }}>Cancel</button> : null}
            <button type="button" className="ia-btn ia-btn-primary" disabled={busy || problem !== '' || changes.length === 0 || blocked !== ''}
              onClick={() => (goesLive.length ? setConfirm(true) : save())}>
              {busy ? <LoaderCircle size={14} className="spin" /> : null} {running ? 'Save changes' : 'Start auto trade'}
            </button>
          </div>
        </>
      ) : null}
      {problems.map((text) => <p key={text} className="ia-error" role="alert"><TriangleAlert size={13} /> {text}</p>)}
      {notice ? <p className="ifz-hint" role="status">{notice}</p> : null}
      {loadError ? <p className="ia-error">{loadError}</p> : null}
      <p className="ifz-hint">
        Auto trade uses the candle score only, the same as the backtest, so it can differ from the alerts, which also read the option chain and news.
        The trades are on the <Link href="/indian/auto-trade">Auto trade page</Link>.
      </p>
      <ConfirmActionDialog
        open={confirm}
        eyebrow="Real money"
        title="Trade India Fusion AI live?"
        subtitle={`From the next setup it buys and sells real options in your ${brokerName} account (${goesLive.map((index) => `${index} ${form.picks[index].lots} ${Number(form.picks[index].lots) === 1 ? 'lot' : 'lots'}`).join(', ')}), with a stop order at the broker. Losses are real. Live trades stop for the day at a loss of ${rupees(data.live?.maxDailyLoss ?? 0)}.`}
        confirmLabel="Yes, trade live"
        confirmIcon={<Zap size={14} />}
        onCancel={() => setConfirm(false)}
        onConfirm={() => { setConfirm(false); save(); }}
      />
    </div>
  );
}
