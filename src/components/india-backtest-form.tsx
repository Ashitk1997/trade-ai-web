'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LoaderCircle, Play } from 'lucide-react';
import type { Overview } from '@/lib/india-auto-trade';
import { ICHIMOKU_DEFAULT, toOptions, type IchimokuInput, type StrategyOptions } from '@/lib/ichimoku-options';
import { IchimokuFields } from './ichimoku-fields';
import { fvgFromIndia } from '@/lib/fvg-options';
import { FvgFields } from './fvg-fields';
import { SlTrailSelect, slTrailBuiltIn } from './sl-trail-select';
import { StopSelect } from './stop-select';
import { SL_TRAIL_NOTE, TargetSelect, TRAIL_OFF, TrailFields, trailSettings, type TrailInput } from './india-strategy-fields';

export type BacktestRequest = {
  strategies: ({ strategyId: string; timeframe: number; slBufferPoints: number; trailStartR?: number; trailDistanceR?: number; trailRemoveTarget?: boolean } & StrategyOptions)[];
  underlyings: string[]; lots: number; from: string; to: string;
  /** SL in index points for each index; missing = each strategy's own. */
  stopPoints?: Record<string, number>;
};
type Choice = { id: string; label: string };

/** A dropdown in which several choices can be ticked. */
function MultiSelect({ label, choices, chosen, onChange }: {
  label: string; choices: Choice[]; chosen: string[]; onChange: (ids: string[]) => void;
}) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: Event) => {
      if (box.current && !(event instanceof KeyboardEvent ? event.key !== 'Escape' : box.current.contains(event.target as Node))) {
        box.current.open = false;
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, []);
  const all = chosen.length === choices.length;
  const text = all && choices.length > 1 ? `All (${choices.length})`
    : chosen.length === 1 ? choices.find((c) => c.id === chosen[0])?.label : chosen.length ? `${chosen.length} selected` : 'Select';
  // In the order of the list, not in the order of the clicks.
  const toggle = (id: string) => onChange(
    choices.map((c) => c.id).filter((one) => (one === id ? !chosen.includes(one) : chosen.includes(one))),
  );
  return (
    <div className="multi-select">
      <span>{label}</span>
      <details ref={box}>
        <summary aria-label={`${label}: ${text}`}>{text}</summary>
        <div className="multi-select-list" role="group" aria-label={label}>
          <label className="multi-select-all">
            <input type="checkbox" checked={all} onChange={() => onChange(all ? [] : choices.map((c) => c.id))} /> Select all
          </label>
          {choices.map((c) => (
            <label key={c.id}>
              <input type="checkbox" checked={chosen.includes(c.id)} onChange={() => toggle(c.id)} /> {c.label}
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}

export function IndiaBacktestForm({ options, firstDay, lastDay, startDay, busy, blocked, onRun }: {
  options: Overview['options']; firstDay: string; lastDay: string; startDay: string;
  busy: boolean; /** Why a backtest cannot start now. */ blocked?: string; onRun: (request: BacktestRequest) => void;
}) {
  const [strategyIds, setStrategyIds] = useState(() => options.strategies.slice(0, 1).map((s) => s.id));
  const [underlyings, setUnderlyings] = useState(() => options.underlyings.slice(0, 1));
  /** Only what the user chose; the others use the strategy's own timeframe. */
  const [frames, setFrames] = useState<Record<string, number>>({});
  /** Only what the user typed; until then the smallest number the strategies allow. */
  const [typedLots, setLots] = useState('');
  const [from, setFrom] = useState(startDay);
  const [to, setTo] = useState(lastDay);
  /** Only what the user typed; the others use the strategy's suggested buffer. */
  const [buffers, setBuffers] = useState<Record<string, string>>({});
  /** Only what the user chose; 0 = the strategy's own target. */
  const [targets, setTargets] = useState<Record<string, number>>({});
  /** SL in index points for each index; '' = each strategy's own. */
  const [stops, setStops] = useState<Record<string, string>>({});
  const [trail, setTrail] = useState<TrailInput>(TRAIL_OFF);
  const [slTrail, setSlTrail] = useState(false);
  const [ichimoku, setIchimoku] = useState<IchimokuInput>(ICHIMOKU_DEFAULT);
  const [fvg, setFvg] = useState(() => fvgFromIndia({}));

  const strategies = options.strategies.filter((s) => strategyIds.includes(s.id));
  const ownFrame = (s: (typeof strategies)[number]) => {
    const live = s.timeframes ?? options.timeframes;
    return live.includes(15) ? 15 : live[0];
  };
  const frameOf = (s: (typeof strategies)[number]) => frames[s.id] ?? ownFrame(s);
  const bufferOf = (s: (typeof strategies)[number]) => buffers[s.id] ?? String(s.defaultSlBuffer ?? 5);
  const step = strategies.some((s) => s.evenLots) ? 2 : 1;
  const lots = typedLots || '2';
  const missing = !strategies.length ? 'Choose at least one strategy' : !underlyings.length ? 'Choose at least one index' : undefined;

  function submit(event: FormEvent) {
    event.preventDefault();
    onRun({
      strategies: strategies.map((s) => ({ strategyId: s.id, timeframe: frameOf(s), slBufferPoints: Number(bufferOf(s)), ...trailSettings(trail), ...(slTrail && !slTrailBuiltIn(s.id) ? { slTrail: true } : {}), ...(s.configurable ? toOptions(ichimoku) : {}), ...(s.fvgEntries ? fvg : {}), ...(targets[s.id] ? { targetR: targets[s.id] } : {}) })),
      underlyings, lots: Number(lots), from, to,
      ...(underlyings.some((u) => Number(stops[u])) ? { stopPoints: Object.fromEntries(underlyings.filter((u) => Number(stops[u])).map((u) => [u, Number(stops[u])])) } : {}),
    });
  }

  /** Quick periods ending yesterday. */
  const setPeriod = (months: number) => {
    const end = new Date(`${lastDay}T00:00:00Z`);
    const start = new Date(end);
    start.setUTCMonth(start.getUTCMonth() - months);
    if (months === 12) start.setUTCDate(start.getUTCDate() + 1);
    const day = start.toISOString().slice(0, 10);
    setTo(lastDay);
    setFrom(day < firstDay ? firstDay : day);
  };
  /** For the SL notes: the target, when every strategy has the same one. */
  const sameTarget = strategies.every((s) => targets[s.id] === targets[strategies[0].id]) ? targets[strategies[0]?.id] ?? 0 : 0;
  const reason = blocked ?? missing;

  return (
    <form className="ia-bt-form" onSubmit={submit}>
      <div className="cs-config-grid ia-bt-grid">
        <MultiSelect
          label="Strategies" chosen={strategyIds} onChange={setStrategyIds}
          choices={options.strategies.map((s) => ({ id: s.id, label: `${s.name}${s.side === 'BUY' ? ' (CE)' : s.side === 'SELL' ? ' (PE)' : ''}` }))}
        />
        <MultiSelect label="Indices" chosen={underlyings} onChange={setUnderlyings} choices={options.underlyings.map((u) => ({ id: u, label: u }))} />
        <label>
          {step > 1 ? `Lots (${step}, ${2 * step}, ${3 * step}…)` : 'Lots'}
          <input type="number" min={step} max={1000} step={step} value={lots} onChange={(event) => setLots(event.target.value)} required />
        </label>
        <label>
          From
          <input type="date" min={firstDay} max={lastDay} value={from} onChange={(event) => setFrom(event.target.value)} required />
        </label>
        <label>
          To
          <input type="date" min={firstDay} max={lastDay} value={to} onChange={(event) => setTo(event.target.value)} required />
        </label>
        <div className="ia-bt-quick">
          <span>Period (max 1 year)</span>
          <div>
            {[[1, '1M'], [3, '3M'], [6, '6M'], [12, '1Y']].map(([months, label]) => (
              <button key={label} type="button" className="ia-chip" onClick={() => setPeriod(Number(months))}>{label}</button>
            ))}
          </div>
        </div>
        <SlTrailSelect value={slTrail} onChange={setSlTrail} minLot="1 lot" note={SL_TRAIL_NOTE} />
        <TrailFields value={trail} onChange={setTrail} />
      </div>
      {strategies.length ? (
        <div className="ia-bt-buffers">
          <span className="ia-bt-label">Timeframe</span>
          <div className="cs-config-grid ia-bt-grid">
            {strategies.map((s) => (
              <label key={s.id}>
                {s.name}
                <select value={frameOf(s)} onChange={(event) => setFrames((current) => ({ ...current, [s.id]: Number(event.target.value) }))}>
                  {options.timeframes.map((t) => <option key={t} value={t}>{t} min{t === ownFrame(s) ? ' (default)' : ''}</option>)}
                </select>
                {s.timeframes && !s.timeframes.includes(frameOf(s)) ? <small>Live: {s.timeframes.join(', ')} min only</small> : null}
              </label>
            ))}
          </div>
        </div>
      ) : null}
      {strategies.some((s) => !s.fixedTarget) ? (
        <div className="ia-bt-buffers">
          <span className="ia-bt-label">Target (1:2 = twice the SL distance, in index points)</span>
          <div className="cs-config-grid ia-bt-grid">
            {strategies.filter((s) => !s.fixedTarget).map((s) => (
              <label key={s.id}>
                {s.name}
                <TargetSelect value={targets[s.id] ?? 0} onChange={(value) => setTargets((current) => ({ ...current, [s.id]: value }))} />
              </label>
            ))}
          </div>
        </div>
      ) : null}
      {underlyings.length ? (
        <div className="ia-bt-buffers">
          <span className="ia-bt-label">SL (index points from the entry, for every chosen strategy)</span>
          <div className="cs-config-grid ia-bt-grid">
            {underlyings.map((u) => (
              <label key={u}>
                {u}
                <StopSelect
                  label={`${u} SL`} value={stops[u] ?? ''} targetR={sameTarget}
                  onChange={(value) => setStops((current) => ({ ...current, [u]: value }))}
                />
              </label>
            ))}
          </div>
        </div>
      ) : null}
      {strategies.length ? (
        <div className="ia-bt-buffers">
          <span className="ia-bt-label">SL buffer (index points){underlyings.some((u) => stops[u]) ? ', not used where an SL is chosen' : ''}</span>
          <div className="cs-config-grid ia-bt-grid">
            {strategies.map((s) => (
              <label key={s.id}>
                {s.name}
                <input
                  type="number" min={0} max={1000} step={0.05} value={bufferOf(s)} required
                  onChange={(event) => setBuffers((current) => ({ ...current, [s.id]: event.target.value }))}
                />
                {s.expiryDayOnly?.some((u) => underlyings.includes(u)) ? <small>{s.expiryDayOnly.join(', ')}: expiry day only</small> : null}
              </label>
            ))}
          </div>
        </div>
      ) : null}
      {strategies.filter((s) => s.configurable).map((s) => (
        <div key={s.id} className="ia-bt-buffers">
          <span className="ia-bt-label">{s.name} settings</span>
          <div className="cs-config-grid ia-bt-grid"><IchimokuFields value={ichimoku} onChange={setIchimoku} options /></div>
        </div>
      ))}
      {strategies.filter((s) => s.fvgEntries).map((s) => (
        <div key={s.id} className="ia-bt-buffers">
          <span className="ia-bt-label">{s.name} entries</span>
          <div className="cs-config-grid ia-bt-grid"><FvgFields value={fvg} onChange={setFvg} /></div>
        </div>
      ))}
      <div className="ia-bt-run">
        {reason ? <span className="ia-muted">{reason}</span> : null}
        <button type="submit" className="submit-button compact-submit" disabled={busy || Boolean(reason)} title={reason}>
          {busy ? <LoaderCircle size={14} className="spin" /> : <Play size={14} />} Run backtest
        </button>
      </div>
    </form>
  );
}
