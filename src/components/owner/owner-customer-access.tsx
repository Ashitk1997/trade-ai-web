'use client';

import { useEffect, useState } from 'react';
import { ownerFetch } from './owner-shared';
import { STRATEGY_MARKETS, type OwnerStrategyRow } from './owner-strategies';

type Access = { owner: boolean; telegramSettings: boolean; overrides: Array<{ key: string; enabled: boolean }>; strategies: OwnerStrategyRow[] };

/** One customer's Telegram switch and strategy exceptions. "Same as all" follows the owner's Strategies page. */
export function OwnerCustomerAccess({ customerId }: { customerId: string }) {
  const url = `/api/v1/admin/owner/customers/${customerId}/access`;
  const [data, setData] = useState<Access | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    ownerFetch<Access>(url)
      .then((next) => { if (live) setData(next); })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : 'Could not load the access of this customer.'); });
    return () => { live = false; };
  }, [url]);

  async function save(body: { telegramSettings?: boolean; overrides?: Access['overrides'] }) {
    setBusy(true);
    setError('');
    try {
      setData(await ownerFetch<Access>(url, { method: 'PATCH', body }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  }

  if (!data) return error ? <p className="ocd-alert ocd-alert-bad">{error}</p> : <p className="ocd-empty">Loading…</p>;
  if (data.owner) return <p className="ocd-empty">The platform owner always has every strategy and the Telegram settings.</p>;
  const own = new Map(data.overrides.map((row) => [row.key, row.enabled]));
  const choose = (key: string, value: string) => void save({
    overrides: [...data.overrides.filter((row) => row.key !== key), ...(value === 'same' ? [] : [{ key, enabled: value === 'on' }])],
  });

  return (
    <>
      {error && <p className="ocd-alert ocd-alert-bad">{error}</p>}
      <div className="ocd-action">
        <span className="ocd-action-label">Telegram group settings</span>
        <div className="ocd-action-controls">
          <label className="symbol-switch">
            <input type="checkbox" aria-label="Telegram group settings" disabled={busy} checked={data.telegramSettings} onChange={(e) => void save({ telegramSettings: e.target.checked })} />
            <span>{data.telegramSettings ? 'On' : 'Off'}</span>
          </label>
        </div>
        <small className="ocd-hint">Off: the customer does not see these settings, and messages to groups already set stop.</small>
      </div>
      <details className="owner-access-list">
        <summary>Strategies: {own.size ? `${own.size} set for this customer only` : 'same as all customers'}</summary>
        {STRATEGY_MARKETS.map(([market, label]) => (
          <div key={market}>
            <span className="ocd-action-label">{label}</span>
            {data.strategies.filter((row) => row.market === market).map((row) => (
              <label key={row.key} className="owner-access-row">
                <span>{row.name}</span>
                <select disabled={busy} value={own.has(row.key) ? (own.get(row.key) ? 'on' : 'off') : 'same'} onChange={(e) => choose(row.key, e.target.value)}>
                  <option value="same">Same as all ({row.enabled ? 'on' : 'off'})</option>
                  <option value="on">On</option>
                  <option value="off">Off</option>
                </select>
              </label>
            ))}
          </div>
        ))}
      </details>
    </>
  );
}
