'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { publishSymbols, useSymbolAccess, type SymbolAccess } from '@/lib/symbols';

/** Settings → My symbols: switch off symbols you do not trade. Only owner-enabled symbols are listed. */
export function MySymbolsSettings() {
  const access = useSymbolAccess();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const rows = access.symbols.filter((row) => row.ownerEnabled);

  async function toggle(symbol: string, enabled: boolean) {
    setBusy(symbol);
    setError('');
    try {
      const response = await fetch('/api/v1/symbols/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol, enabled }),
        cache: 'no-store',
      });
      const body = (await response.json().catch(() => ({}))) as Partial<SymbolAccess> & { message?: string | string[] };
      if (!response.ok) {
        throw new Error(Array.isArray(body.message) ? body.message.join(' · ') : body.message ?? `Save failed (${response.status}).`);
      }
      publishSymbols({ symbols: body.symbols ?? [], enabled: body.enabled ?? [] });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="section-panel">
      <span className="eyebrow">MY SYMBOLS</span>
      <h2>Symbols I trade</h2>
      <p className="settings-help">
        Switched-off symbols are hidden from symbol dropdowns, and new trades on them are refused (manual, auto-trade and
        Telegram). Open positions and history always stay visible.
      </p>
      {!access.loaded && <p className="settings-help"><Loader2 className="spin" size={14} /> Loading…</p>}
      {access.loaded && rows.length === 0 && <p className="settings-help">No symbols are enabled for your account yet.</p>}
      <div className="my-symbols-grid">
        {rows.map((row) => (
          <label key={row.symbol} className={`settings-toggle my-symbol-row${row.enabled ? ' my-symbol-row--on' : ''}`}>
            <input
              type="checkbox"
              checked={row.enabled}
              disabled={busy !== ''}
              onChange={(e) => void toggle(row.symbol, e.target.checked)}
            />
            <strong>{row.symbol}</strong>
            {busy === row.symbol ? <Loader2 className="spin" size={13} /> : <span>{row.enabled ? 'On' : 'Off'}</span>}
          </label>
        ))}
      </div>
      {error && <p className="form-error">{error}</p>}
    </section>
  );
}
