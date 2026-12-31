'use client';

import { useState } from 'react';
import type { Overview, TrailSettings } from '@/lib/india-auto-trade';
import type { PickableStrategy } from '@/lib/india-index-picks';
import { TARGET_CHOICES } from '@/lib/ichimoku-options';
import { SlTrailSelect } from './sl-trail-select';
import { IndexPicker, StrategyPicker } from './india-index-picker';

export const SL_TRAIL_NOTE = 'With one target, TP1 is halfway to it; without a target it is 1:1. Opening Range Retest always does this.';

/**
 * One or more strategies (each with its timeframe), one or more indices (each with lots and SL buffer) and the
 * trailing stop. Read them with readStrategyPicks and readIndexPicks.
 */
export function IndiaStrategyFields({ options, initial }: { options: Overview['options']; initial?: string }) {
  const [chosen, setChosen] = useState<string[]>(() => [initial ?? options.strategies[0]?.id ?? '']);
  const [targetR, setTargetR] = useState(0);
  const [slTrail, setSlTrail] = useState(false);
  const [trail, setTrail] = useState<TrailInput>(TRAIL_OFF);
  return (
    <>
      <StrategyPicker strategies={options.strategies} timeframes={options.timeframes} initial={initial} onChange={setChosen} />
      <IndexPicker underlyings={options.underlyings} withLots stops={{ targetR }} {...pickerNotes(options.strategies, chosen)} />
      <label>
        Target
        <TargetSelect name="targetR" value={targetR} onChange={setTargetR} />
        <small>1:2 = twice the SL distance, in index points.{options.strategies.some((s) => s.fixedTarget && chosen.includes(s.id)) ? ' India Fusion AI keeps its own SL and target.' : ''}</small>
      </label>
      <SlTrailSelect value={slTrail} onChange={setSlTrail} minLot="1 lot" note={SL_TRAIL_NOTE} />
      {slTrail ? <input type="hidden" name="slTrail" value="on" /> : null}
      <TrailFields value={trail} onChange={setTrail} />
    </>
  );
}

/** Target 1:1 to 1:5, or the strategy's own (0). With only a name, a form reads it. */
export function TargetSelect({ name, value, onChange }: { name?: string; value?: number; onChange?: (value: number) => void }) {
  return (
    <select name={name} {...(onChange ? { value, onChange: (event) => onChange(Number(event.target.value)) } : { defaultValue: 0 })}>
      {TARGET_CHOICES.map((one) => <option key={one.value} value={one.value}>{one.label}</option>)}
    </select>
  );
}

/** For the index picker: expiry-day-only strategies per index, and those that need even lots. */
export function pickerNotes(strategies: PickableStrategy[], chosen: string[]) {
  const picked = strategies.filter((s) => chosen.includes(s.id));
  const expiryNotes: Record<string, string[]> = {};
  for (const s of picked) for (const u of s.expiryDayOnly ?? []) (expiryNotes[u] ??= []).push(s.name);
  return { expiryNotes, evenNote: picked.filter((s) => s.evenLots).map((s) => s.name), byLotsNote: picked.filter((s) => s.sellsByLots).map((s) => s.name) };
}

export type TrailInput = { on: boolean; start: string; distance: string; removeTarget: boolean };
export const TRAIL_OFF: TrailInput = { on: false, start: '1', distance: '1', removeTarget: false };
/** The settings to send; nothing when the trailing stop is off. */
export const trailSettings = (input: TrailInput): TrailSettings => (input.on
  ? { trailStartR: Number(input.start), trailDistanceR: Number(input.distance), trailRemoveTarget: input.removeTarget } : {});
/** The trailing stop of an added strategy, for its settings form. */
export const trailInputOf = (row: TrailSettings): TrailInput => (row.trailDistanceR === undefined ? TRAIL_OFF
  : { on: true, start: String(row.trailStartR ?? 0), distance: String(row.trailDistanceR), removeTarget: Boolean(row.trailRemoveTarget) });
/** What to send to change it: nothing when it is the same; `trailDistanceR: null` turns it off. */
export const trailChange = (row: TrailSettings, input: TrailInput): Record<string, unknown> => {
  const now = trailSettings(input);
  const same = now.trailDistanceR === row.trailDistanceR
    && (!input.on || (now.trailStartR === (row.trailStartR ?? 0) && input.removeTarget === Boolean(row.trailRemoveTarget)));
  return same ? {} : input.on ? { ...now } : { trailDistanceR: null };
};

/** Optional trailing stop. The inputs have names, so a form can read them. */
export function TrailFields({ value, onChange }: { value: TrailInput; onChange: (value: TrailInput) => void }) {
  const set = (change: Partial<TrailInput>) => onChange({ ...value, ...change });
  return (
    <>
      <label>
        Trailing SL (R)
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
