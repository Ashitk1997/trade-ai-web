'use client';

import { useState } from 'react';
import type { Overview } from '@/lib/india-auto-trade';

/** Strategy, index, timeframe, lots and SL buffer, limited to what the chosen strategy supports. */
export function IndiaStrategyFields({ options }: { options: Overview['options'] }) {
  const [strategyId, setStrategyId] = useState(options.strategies[0]?.id ?? '');
  const strategy = options.strategies.find((s) => s.id === strategyId);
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
