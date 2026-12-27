'use client';

import { useState } from 'react';
import { levelsNote, STOP_CHOICES } from '@/lib/ichimoku-options';

/**
 * SL of an India strategy: its own (''), a number of index points from the list, or a typed one. `name`: a form reads
 * the points. The note shows the points as option premium.
 */
export function StopSelect({ value, onChange, name, label, disabled = false, targetR = 0 }: {
  value: string; onChange: (value: string) => void; name?: string; label: string; disabled?: boolean; targetR?: number;
}) {
  const [custom, setCustom] = useState(() => value !== '' && !STOP_CHOICES.includes(Number(value)));
  const note = levelsNote(value, targetR);
  return (
    <>
      <select
        aria-label={label} disabled={disabled} value={custom ? 'custom' : value}
        onChange={(event) => {
          const next = event.target.value;
          setCustom(next === 'custom');
          if (next !== 'custom') onChange(next);
        }}
      >
        <option value="">Strategy default</option>
        {STOP_CHOICES.map((points) => <option key={points} value={String(points)}>{points} points</option>)}
        <option value="custom">Custom</option>
      </select>
      {custom ? (
        <input
          aria-label={`${label}: index points`} type="number" min={1} max={5000} step={0.05} required disabled={disabled}
          placeholder="Index points" value={value} onChange={(event) => onChange(event.target.value)}
        />
      ) : null}
      {name ? <input type="hidden" name={name} value={value} /> : null}
      {note ? <small>{note}</small> : null}
    </>
  );
}
