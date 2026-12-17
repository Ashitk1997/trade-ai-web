'use client';

import { useState } from 'react';
import type { Overview, TrailSettings } from '@/lib/india-auto-trade';

/** Strategy, index, timeframe, lots and SL buffer, limited to what the chosen strategy supports. */
export function IndiaStrategyFields({ options }: { options: Overview['options'] }) {
  const [strategyId, setStrategyId] = useState(options.strategies[0]?.id ?? '');
  const strategy = options.strategies.find((s) => s.id === strategyId);
  const [trail, setTrail] = useState<TrailInput>(TRAIL_OFF);
  const timeframes = strategy?.timeframes ?? options.timeframes;
  const step = strategy?.evenLots ? 2 : 1;
  // Back to the suggested values only when the new strategy has other ones.
  const key = `${strategy?.timeframes ?? ''}|${step}|${strategy?.defaultSlBuffer ?? ''}`;
  return (
    <>
      <label>
        Strategy
        <select name="strategyId" value={strategyId} onChange={(event) => setStrategyId(event.target.value)}>
          {options.strategies.map((s) => (
            <option key={s.id} value={s.id}>{s.name}{s.side === 'BUY' ? ' (CE)' : s.side === 'SELL' ? ' (PE)' : ''}</option>
          ))}
        </select>
      </label>
      <label>
        Index
        <select name="underlying">{options.underlyings.map((u) => <option key={u}>{u}</option>)}</select>
        {strategy?.expiryDayOnly?.length ? <small>{strategy.expiryDayOnly.join(', ')}: trades only on expiry day</small> : null}
      </label>
      <label>
        Timeframe
        <select key={key} name="timeframe" defaultValue={timeframes.includes(15) ? 15 : timeframes[0]}>
          {timeframes.map((t) => <option key={t} value={t}>{t} min</option>)}
        </select>
      </label>
      <label>
        {step === 2 ? 'Lots (2, 4, 6…: half is sold at TP1)' : 'Lots'}
        <input key={key} name="lots" type="number" min={step} max={1000} step={step} defaultValue={step} required />
      </label>
      <TrailFields value={trail} onChange={setTrail} />
      <label>
        SL buffer (index points)
        <input
          key={key} name="slBufferPoints" type="number" min={0} max={1000} step={0.05}
          defaultValue={strategy?.defaultSlBuffer ?? 5} required
        />
      </label>
    </>
  );
}

export type TrailInput = { on: boolean; start: string; distance: string; removeTarget: boolean };
export const TRAIL_OFF: TrailInput = { on: false, start: '1', distance: '1', removeTarget: false };
/** The settings to send; nothing when the trailing stop is off. */
export const trailSettings = (input: TrailInput): TrailSettings => (input.on
  ? { trailStartR: Number(input.start), trailDistanceR: Number(input.distance), trailRemoveTarget: input.removeTarget } : {});

/** Optional trailing stop. The inputs have names, so a form can read them. */
export function TrailFields({ value, onChange }: { value: TrailInput; onChange: (value: TrailInput) => void }) {
  const set = (change: Partial<TrailInput>) => onChange({ ...value, ...change });
  return (
    <>
      <label>
        SL trail
        <select value={value.on ? 'on' : 'off'} onChange={(event) => set({ on: event.target.value === 'on' })}>
          <option value="off">Off</option>
          <option value="on">On</option>
        </select>
        {value.on ? <small>R = entry to SL. The SL follows the best index price and never moves back.</small> : null}
      </label>
      {value.on ? (
        <>
          <label>
            Start at profit (R)
            <input name="trailStartR" type="number" min={0} max={20} step={0.1} value={value.start} onChange={(event) => set({ start: event.target.value })} required />
          </label>
          <label>
            Stay behind (R)
            <input name="trailDistanceR" type="number" min={0.1} max={20} step={0.1} value={value.distance} onChange={(event) => set({ distance: event.target.value })} required />
          </label>
          <label className="cs-config-check">
            <span>
              <input name="trailRemoveTarget" type="checkbox" checked={value.removeTarget} onChange={(event) => set({ removeTarget: event.target.checked })} />{' '}
              Remove the target
            </span>
            <small>Only the SL or 3:15 closes the trade.</small>
          </label>
        </>
      ) : null}
    </>
  );
}
