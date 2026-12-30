'use client';

/** Strategies whose own rules already do this, so the switch would change nothing. */
const BUILT_IN = new Set(['PDH_PDL_MID_SWEEP', 'OPENING_RANGE_RETEST']);
export const slTrailBuiltIn = (strategyId?: string) => BUILT_IN.has(strategyId ?? '');

/** On/Off of the SL trail: at TP1 half of the lot is closed and the SL of the rest moves to the entry. */
export function SlTrailSelect({ value, onChange, minLot, builtIn = false, note }: {
  value: boolean; onChange: (value: boolean) => void;
  /** The lot that cannot be halved, in words: "0.01 lot" or "1 lot". */
  minLot: string; builtIn?: boolean; note?: string;
}) {
  if (builtIn) {
    return (
      <label>
        SL trail at TP1
        <input value="Always on for this strategy" readOnly />
        <small>Its own rules close half at TP1 and move the SL to the entry.</small>
      </label>
    );
  }
  return (
    <label>
      SL trail at TP1
      <select value={value ? 'on' : 'off'} onChange={(event) => onChange(event.target.value === 'on')}>
        <option value="off">Off</option>
        <option value="on">On</option>
      </select>
      {value ? (
        <small>
          At TP1 50% of the lot closes and the SL of the rest moves to the entry. {minLot} cannot be halved: it is held and only its SL moves.
          {note ? ` ${note}` : ''}
        </small>
      ) : null}
    </label>
  );
}
