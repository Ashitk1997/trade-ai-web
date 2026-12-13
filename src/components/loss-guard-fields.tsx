'use client';

import { ShieldAlert } from 'lucide-react';
import { lossGuardUsdExamples, type LossGuardForm } from '@/lib/profit-protect-types';

/**
 * "Early exit before SL" settings, shared by Manual trade, Telegram, Fusion and Auto-trade.
 * Off by default; works with or without profit protection. Distance in $ per 0.01 lot (default) or pips.
 */
export function LossGuardFields({
  value,
  onChange,
  disabled,
}: {
  value: LossGuardForm;
  onChange: (next: LossGuardForm) => void;
  disabled?: boolean;
}) {
  const usdMode = value.bufferMode === 'usd';
  const pips = Number.parseFloat(value.bufferPips);
  const usd = Number.parseFloat(value.bufferUsd);
  const usdOk = Number.isFinite(usd) && usd > 0;
  const examples = lossGuardUsdExamples(value.bufferUsd);
  return (
    <div className="loss-guard-panel">
      <label className="loss-guard-toggle">
        <input
          type="checkbox"
          checked={value.enabled}
          disabled={disabled}
          onChange={(e) => onChange({ ...value, enabled: e.target.checked })}
        />
        <span>
          <ShieldAlert size={13} /> SL protection: early exit before SL + re-entry
        </span>
      </label>
      {value.enabled ? (
        <>
          <div className="loss-guard-mode" role="radiogroup" aria-label="Exit distance in">
            <button
              type="button"
              role="radio"
              aria-checked={usdMode}
              className={usdMode ? 'active' : ''}
              disabled={disabled}
              onClick={() => onChange({ ...value, bufferMode: 'usd' })}
            >
              $ per 0.01 lot
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={!usdMode}
              className={!usdMode ? 'active' : ''}
              disabled={disabled}
              onClick={() => onChange({ ...value, bufferMode: 'pips' })}
            >
              Pips
            </button>
          </div>
          <div className="loss-guard-fields">
            {usdMode ? (
              <label>
                Exit at loss of ($ per 0.01 lot)
                <input
                  inputMode="decimal"
                  value={value.bufferUsd}
                  disabled={disabled}
                  onChange={(e) => onChange({ ...value, bufferUsd: e.target.value })}
                  placeholder="1"
                />
              </label>
            ) : (
              <label>
                Exit after (pips past entry)
                <input
                  inputMode="decimal"
                  value={value.bufferPips}
                  disabled={disabled}
                  onChange={(e) => onChange({ ...value, bufferPips: e.target.value })}
                  placeholder="30"
                />
              </label>
            )}
            <label>
              Re-entry wait (seconds)
              <input
                inputMode="numeric"
                value={value.reEntryDelaySec}
                disabled={disabled}
                onChange={(e) => onChange({ ...value, reEntryDelaySec: e.target.value })}
                placeholder="10"
              />
            </label>
          </div>
          {usdMode ? (
            <p className="loss-guard-hint">
              {examples ? <><b>{examples}</b>. </> : null}
              The amount grows with the lot size. On XAUUSD ${usdOk ? usd : 1} per 0.01 lot is{' '}
              {(usdOk ? usd : 1).toFixed(2)} in price: BUY 4000 with SL 3990 closes at {(4000 - (usdOk ? usd : 1)).toFixed(2)}.
              When the price stays back past that level for the wait time, it re-enters with the same lot, SL and TP,
              until the original SL (or TP) is touched. The distance comes from the broker&apos;s tick value; if the
              broker does not give it, nothing is closed. Each exit costs about this amount plus spread and slippage
              (commission not included).
            </p>
          ) : (
            <p className="loss-guard-hint">
              Example BUY 4000, SL 3990, {value.bufferPips || '30'} pips on XAUUSD (1 pip = 0.1 →{' '}
              {Number.isFinite(pips) ? (pips * 0.1).toFixed(1) : '—'}): when price reaches{' '}
              {Number.isFinite(pips) ? (4000 - pips * 0.1).toFixed(1) : '…'} the whole position closes. When it stays back
              above that level for the wait time, it re-enters with the same lot, SL and TP. This repeats until the
              original SL (or TP) is touched. Skipped while the SL has already been moved to that level or better, and on
              symbols without a known pip size (indices). Each exit costs about the buffer plus spread.
            </p>
          )}
        </>
      ) : null}
    </div>
  );
}
