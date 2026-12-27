'use client';

import { FVG_ENTRIES, fvgLocked, type FvgInput } from '@/lib/fvg-options';

/** On/Off for each of the three FVG + IFVG entries, as labels for a form grid. */
export function FvgFields({ value, onChange }: { value: FvgInput; onChange: (value: FvgInput) => void }) {
  return (
    <>
      {FVG_ENTRIES.map(({ key, label }) => (
        <label key={key}>
          {label}
          <select value={value[key] ? 'on' : 'off'} onChange={(event) => onChange({ ...value, [key]: event.target.value === 'on' })}>
            <option value="on">On</option>
            <option value="off" disabled={fvgLocked(value, key)}>Off{fvgLocked(value, key) ? ' (one entry must stay on)' : ''}</option>
          </select>
        </label>
      ))}
    </>
  );
}
