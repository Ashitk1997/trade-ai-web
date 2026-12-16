'use client';

import { Plus, X } from 'lucide-react';
import { InfoTip } from './info-tip';
import { SymbolInput } from './symbol-input';
import { incompleteReentrySlRows, type ReentrySlFormRow } from '@/lib/profit-protect-types';

/** Re-entry SL per symbol, shared by Manual trade, Telegram and Fusion (auto-trade runs one symbol per session). */
export function ReentrySlBySymbol({
  rows,
  onChange,
  disabled,
}: {
  rows: ReentrySlFormRow[];
  onChange: (next: ReentrySlFormRow[]) => void;
  disabled?: boolean;
}) {
  const patch = (index: number, part: Partial<ReentrySlFormRow>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...part } : row)));
  return (
    <div className="loss-guard-panel">
      <span className="field-label-row">Re-entry SL per symbol<InfoTip k="reSlSymbol" /></span>
      {rows.map((row, i) => (
        <div className="reentry-sl-row" key={i}>
          <SymbolInput
            value={row.symbol}
            onValueChange={(symbol) => patch(i, { symbol })}
            disabled={disabled}
            placeholder="BTCUSD"
            aria-label="Symbol"
            showNote={false}
          />
          <input
            inputMode="decimal"
            value={row.points}
            disabled={disabled}
            onChange={(e) => patch(i, { points: e.target.value })}
            placeholder="Points"
            aria-label={`Re-entry SL points for ${row.symbol || 'this symbol'}`}
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(rows.filter((_, j) => j !== i))}
            aria-label={`Remove ${row.symbol || 'row'}`}
          >
            <X size={14} />
          </button>
        </div>
      ))}
      {rows.length < 30 ? (
        <button
          type="button"
          className="reentry-sl-add"
          disabled={disabled}
          onClick={() => onChange([...rows, { symbol: '', points: '' }])}
        >
          <Plus size={13} /> Add symbol
        </button>
      ) : null}
      {incompleteReentrySlRows(rows) ? (
        <p className="loss-guard-hint" role="alert">Rows without a symbol or with points of 0 or less are not saved.</p>
      ) : null}
      <p className="loss-guard-hint">
        Points are in price: 5 on XAUUSD = $5.00 away from the entry. Used for profit and AI re-entries. Symbols not
        listed use the general re-entry SL. Keep it at least twice the spread, otherwise the re-entry waits. A re-entry
        after the price comes back past the early-exit level always uses the original SL.
      </p>
    </div>
  );
}
