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
        Consolidation filter
        <select value={value.rangeFilter ? 'on' : 'off'} onChange={(event) => set({ rangeFilter: event.target.value === 'on' })}>
          <option value="on">On</option>
          <option value="off">Off</option>
        </select>
      </label>
      <label>
        Strict Chikou rule
        <select value={value.strictLagging ? 'on' : 'off'} onChange={(event) => set({ strictLagging: event.target.value === 'on' })}>
          <option value="on">On</option>
          <option value="off">Off</option>
        </select>
      </label>
      <label>
        Side
        <select value={value.tradeSide} onChange={(event) => set({ tradeSide: event.target.value as IchimokuInput['tradeSide'] })}>
          <option value="BOTH">BUY and SELL</option>
          <option value="BUY">BUY only{options ? ' (CE)' : ''}</option>
          <option value="SELL">SELL only{options ? ' (PE)' : ''}</option>
        </select>
      </label>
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
