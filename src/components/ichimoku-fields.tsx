'use client';

import type { IchimokuInput } from '@/lib/ichimoku-options';

/** The Ichimoku Cloud settings as labels for a form grid. `options`: India, where BUY is a CE and SELL a PE. */
export function IchimokuFields({ value, onChange, options = false }: {
  value: IchimokuInput; onChange: (value: IchimokuInput) => void; options?: boolean;
}) {
  const set = (change: Partial<IchimokuInput>) => onChange({ ...value, ...change });
  return (
    <>
      <label>
        Side
        <select value={value.tradeSide} onChange={(event) => set({ tradeSide: event.target.value as IchimokuInput['tradeSide'] })}>
          <option value="BOTH">BUY and SELL</option>
          <option value="BUY">BUY only{options ? ' (CE)' : ''}</option>
          <option value="SELL">SELL only{options ? ' (PE)' : ''}</option>
        </select>
      </label>
      {options ? (
        <label>
          Max SL, % of the index (0 = no limit)
          <input
            type="number" min={0} max={5} step={0.01} required value={value.maxStopPercent}
            title="A trade whose SL is further away is skipped. 0.2% is about 50 points of NIFTY."
            onChange={(event) => set({ maxStopPercent: event.target.value })}
          />
        </label>
      ) : null}
      <label>
        Max trades a day (0 = no limit)
        <input
          type="number" min={0} max={50} step={1} required value={value.maxTradesPerDay}
          onChange={(event) => set({ maxTradesPerDay: event.target.value })}
        />
      </label>
    </>
  );
}
