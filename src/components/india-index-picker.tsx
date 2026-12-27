'use client';

import { useState } from 'react';
import { StopSelect } from './stop-select';
import { defaultTimeframe, type PickableStrategy } from '@/lib/india-index-picks';

/**
 * Pick one or more strategies, each with its own timeframe. Inputs: strat_ID (checkbox) and tf_ID; read them with
 * readStrategyPicks. `onChange` reports the ticked ids, so the index picker can show what applies.
 */
export function StrategyPicker({ strategies, timeframes, initial, onChange }: {
  strategies: PickableStrategy[];
  /** All timeframes, for a strategy without limits. */
  timeframes: number[];
  initial?: string;
  onChange?: (ids: string[]) => void;
}) {
  const [on, setOn] = useState<string[]>(() => [
    initial && strategies.some((s) => s.id === initial && !s.locked) ? initial : strategies.find((s) => !s.locked)?.id ?? '',
  ]);
  const toggle = (id: string, checked: boolean) => {
    const next = checked ? [...on, id] : on.filter((one) => one !== id);
    setOn(next);
    onChange?.(next);
  };
  return (
    <fieldset className="cs-config-field-wide ia-picks">
      <legend>Strategies{on.length ? ` · ${on.length} selected` : ''}</legend>
      {strategies.map((strategy) => {
        const checked = on.includes(strategy.id);
        const allowed = strategy.timeframes?.length ? strategy.timeframes : timeframes;
        return (
          <div key={strategy.id} className={`ia-pick ia-pick-strat ${checked ? 'ia-pick-on' : ''} ${strategy.locked ? 'ia-pick-locked' : ''}`}>
            <label className="ia-pick-name" title={strategy.summary}>
              <input
                type="checkbox" name={`strat_${strategy.id}`} checked={checked && !strategy.locked} disabled={strategy.locked}
                onChange={(event) => toggle(strategy.id, event.target.checked)}
              />
              <span>
                {strategy.name}{strategy.side === 'BUY' ? ' (CE)' : strategy.side === 'SELL' ? ' (PE)' : ''}
                {strategy.locked ? (
                  <small>
                    Not in your plan. <a href={`/billing?feature=${strategy.feature ?? ''}`}>See plans</a>
                  </small>
                ) : checked && strategy.summary ? <small>{strategy.summary}</small> : null}
              </span>
            </label>
            <span className="ia-pick-selects">
              <select
                name={`tf_${strategy.id}`} defaultValue={defaultTimeframe(strategy, timeframes)} disabled={!checked || strategy.locked}
                aria-label={`${strategy.name} timeframe`}
              >
                {allowed.map((t) => <option key={t} value={t}>{t} min</option>)}
              </select>
              {strategy.entryUntil?.length ? (
                <select
                  name={`until_${strategy.id}`} defaultValue={strategy.entryUntil[0]} disabled={!checked || strategy.locked}
                  aria-label={`${strategy.name} entries until`} title="No new trade from this time"
                >
                  {strategy.entryUntil.map((t) => <option key={t} value={t}>Entries till {t}</option>)}
                </select>
              ) : null}
            </span>
          </div>
        );
      })}
      {on.length === 0 ? <small className="ia-picks-hint">Tick at least one strategy.</small> : null}
    </fieldset>
  );
}

/**
 * Pick one or more indices, each with its own lots (trading and alerts) and SL buffer. An empty SL buffer means each
 * strategy's own. Inputs: pick_X, lots_X, sl_X; read them with readIndexPicks.
 */
export function IndexPicker({ underlyings, withLots, expiryNotes = {}, evenNote, byLotsNote, stops }: {
  underlyings: string[];
  withLots: boolean;
  /** Per index: which chosen strategies trade there only on expiry day. */
  expiryNotes?: Record<string, string[]>;
  /** Names of chosen strategies that need even lots. */
  evenNote?: string[];
  /** Names of chosen strategies whose exits depend on the lots. */
  byLotsNote?: string[];
  /** Auto trade: also an SL for each index (input stop_X), with the chosen target for its note. */
  stops?: { targetR: number };
}) {
  const [stopOf, setStopOf] = useState<Record<string, string>>({});
  const [on, setOn] = useState<string[]>(underlyings.slice(0, 1));
  const toggle = (underlying: string, checked: boolean) =>
    setOn((current) => (checked ? [...current, underlying] : current.filter((one) => one !== underlying)));
  return (
    <fieldset className="cs-config-field-wide ia-picks">
      <legend>Indices{on.length ? ` · ${on.length} selected` : ''}</legend>
      <div className={`ia-picks-head ${withLots ? '' : 'ia-picks-nolots'}`} aria-hidden="true">
        <span>Index</span>
        {withLots ? <span>Lots</span> : null}
        <span>SL buffer (pts)</span>
      </div>
      {underlyings.map((underlying) => {
        const checked = on.includes(underlying);
        const expiry = expiryNotes[underlying] ?? [];
        return (
          <div key={underlying} className={`ia-pick ${checked ? 'ia-pick-on' : ''} ${withLots ? '' : 'ia-picks-nolots'}`}>
            <label className="ia-pick-name">
              <input type="checkbox" name={`pick_${underlying}`} checked={checked} onChange={(event) => toggle(underlying, event.target.checked)} />
              <span>
                {underlying}
                {expiry.length ? <small>expiry day only: {expiry.join(', ')}</small> : null}
              </span>
            </label>
            {withLots ? (
              <input
                name={`lots_${underlying}`} type="number" min={1} max={1000} step={1} defaultValue={1}
                disabled={!checked} required={checked} aria-label={`${underlying} lots`}
              />
            ) : null}
            <input
              name={`sl_${underlying}`} type="number" min={0} max={1000} step={0.05} placeholder="Default"
              disabled={!checked} aria-label={`${underlying} SL buffer in index points (empty: each strategy's own)`}
            />
            {stops && checked ? (
              <label className="ia-pick-stop">
                {underlying} SL (index points)
                <StopSelect
                  name={`stop_${underlying}`} label={`${underlying} SL`} targetR={stops.targetR} value={stopOf[underlying] ?? ''}
                  onChange={(value) => setStopOf((current) => ({ ...current, [underlying]: value }))}
                />
              </label>
            ) : null}
          </div>
        );
      })}
      {on.length === 0 ? <small className="ia-picks-hint">Tick at least one index.</small> : null}
      <small className="ia-muted">
        Empty SL buffer: each strategy&apos;s own.{stops ? ' With an SL chosen here the buffer is not used.' : ''}
        {withLots && evenNote?.length ? ` ${evenNote.join(', ')} sells half at TP1: odd lots go up by one.` : ''}
        {withLots && byLotsNote?.length ? ` ${byLotsNote.join(', ')} sells by lots: 1 lot at the conversion line, 2 lots one by one, 3 or more in thirds.` : ''}
      </small>
    </fieldset>
  );
}
