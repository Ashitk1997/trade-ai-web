'use client';

import { useState, type FormEvent } from 'react';
import { LoaderCircle } from 'lucide-react';
import type { Deployment, Overview } from '@/lib/india-auto-trade';
import { fvgFromIndia } from '@/lib/fvg-options';
import { fromOptions, toOptions } from '@/lib/ichimoku-options';
import { FvgFields } from './fvg-fields';
import { lotStep } from '@/lib/india-index-picks';
import { IchimokuFields } from './ichimoku-fields';
import { SlTrailSelect, slTrailBuiltIn } from './sl-trail-select';
import { StopSelect } from './stop-select';
import { TargetSelect, trailChange, TrailFields, trailInputOf } from './india-strategy-fields';

/** Settings of one added strategy. An open trade keeps the settings it started with. */
export function IndiaStrategyConfig({ row, strategy, liveMaxLots, busy, onSave, onClose }: {
  row: Deployment; strategy?: Overview['options']['strategies'][number]; liveMaxLots?: number;
  busy: boolean; onSave: (body: Record<string, unknown>) => Promise<boolean>; onClose: () => void;
}) {
  const step = lotStep(strategy ?? {});
  const [lots, setLots] = useState(String(row.lots));
  const [buffer, setBuffer] = useState(String(row.slBufferPoints));
  const [options, setOptions] = useState(() => fromOptions(row));
  const [targetR, setTargetR] = useState(row.targetR ?? 0);
  const [stop, setStop] = useState(row.stopPoints ? String(row.stopPoints) : '');
  const [fvg, setFvg] = useState(() => fvgFromIndia(row));
  const [slTrail, setSlTrail] = useState(Boolean(row.slTrail));
  const [trail, setTrail] = useState(() => trailInputOf(row));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const saved = await onSave({
      lots: Number(lots),
      ...(strategy?.noSlBuffer ? {} : { slBufferPoints: Number(buffer) }),
      ...(strategy?.configurable ? toOptions(options) : {}),
      ...(strategy?.fvgEntries ? fvg : {}),
      ...(strategy && !strategy.fixedTarget ? { targetR, stopPoints: Number(stop) || 0 } : {}),
      ...(slTrailBuiltIn(row.strategyId) ? {} : { slTrail }),
      ...(strategy?.noTrail ? {} : trailChange(row, trail)),
    });
    if (saved) onClose();
  }

  return (
    <form className="ia-srow-config" onSubmit={(event) => void submit(event)}>
      <div className="cs-config-grid ia-bt-grid">
        <label>
          {step > 1 ? `Lots (${step}, ${2 * step}, ${3 * step}…)` : 'Lots'}
          <input type="number" min={step} max={1000} step={step} required value={lots} onChange={(event) => setLots(event.target.value)} />
          {liveMaxLots !== undefined && Number(lots) > liveMaxLots ? <small>Live trading is limited to {liveMaxLots} lots. Raise it under Live trading.</small> : null}
        </label>
        {strategy?.noSlBuffer ? null : (
          <label>
            SL buffer (index points)
            <input type="number" min={0} max={1000} step={0.05} required value={buffer} disabled={Boolean(stop)} onChange={(event) => setBuffer(event.target.value)} />
            {stop ? <small>Not used with your own SL.</small> : null}
          </label>
        )}
        {!strategy || strategy.fixedTarget ? null : (
          <label>
            SL (index points)
            <StopSelect label="SL" value={stop} onChange={setStop} targetR={targetR} />
          </label>
        )}
        {!strategy || strategy.fixedTarget ? null : (
          <label>
            Target
            <TargetSelect value={targetR} onChange={setTargetR} />
            {trail.on && trail.removeTarget ? <small>Not used: the trailing SL (R) below removes the target.</small> : null}
          </label>
        )}
        <SlTrailSelect value={slTrail} onChange={setSlTrail} minLot="1 lot" builtIn={slTrailBuiltIn(row.strategyId)} note="With one target, TP1 is halfway to it; without a target it is 1:1." />
        {strategy?.noTrail ? null : <TrailFields value={trail} onChange={setTrail} />}
        {strategy?.configurable ? <IchimokuFields value={options} onChange={setOptions} options /> : null}
        {strategy?.fvgEntries ? <FvgFields value={fvg} onChange={setFvg} /> : null}
      </div>
      <div className="ia-bt-run">
        <span className="ia-muted">Used from the next trade. An open trade keeps its old settings.</span>
        <button type="button" className="ia-btn ia-btn-sm" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className="submit-button compact-submit" disabled={busy}>
          {busy ? <LoaderCircle size={14} className="spin" /> : null} Save
        </button>
      </div>
    </form>
  );
}
