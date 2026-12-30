'use client';

import { useEffect, useMemo, useState } from 'react';
import { ListTree, Loader2, Save, Search } from 'lucide-react';
import { EmptyState, OwnerHeader, ownerFetch, Pill, RefreshButton, SectionHead, useOwnerData } from './owner-shared';

export type OwnerStrategyRow = { key: string; market: 'FOREX' | 'INDIA'; id: string; name: string; code: string; enabled: boolean };
const URL = '/api/v1/admin/owner/strategies';
export const STRATEGY_MARKETS = [['FOREX', 'Forex'], ['INDIA', 'India']] as const;

/** The owner's list for all customers: a strategy switched off here is hidden and refused for everybody without an exception. */
export function OwnerStrategies() {
  const remote = useOwnerData<{ strategies: OwnerStrategyRow[] }>(URL);
  const [rows, setRows] = useState<OwnerStrategyRow[]>([]);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => { if (remote.data) setRows(remote.data.strategies); }, [remote.data]);

  const changed = useMemo(() => {
    const saved = new Map(remote.data?.strategies.map((row) => [row.key, row.enabled]));
    return rows.filter((row) => saved.get(row.key) !== row.enabled).length;
  }, [rows, remote.data]);
  const text = query.trim().toLowerCase();
  const shown = rows.filter((row) => !text || `${row.name} ${row.code}`.toLowerCase().includes(text));
  const setEnabled = (keys: string[], enabled: boolean) => {
    setMessage('');
    setRows(rows.map((row) => (keys.includes(row.key) ? { ...row, enabled } : row)));
  };

  async function save() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      remote.setData(await ownerFetch<{ strategies: OwnerStrategyRow[] }>(URL, {
        method: 'PUT', body: { disabled: rows.filter((row) => !row.enabled).map((row) => row.key) },
      }));
      setMessage('Saved. Customers see the change within a minute.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="owner-console">
      <OwnerHeader
        icon={<ListTree size={20} />}
        eyebrow="STRATEGIES"
        title="Strategies customers can use"
        subtitle="A strategy that is off is hidden from customers and gives no new alerts or trades. Trades already open are managed to their exit. You always see every strategy. To make an exception for one customer, open that customer."
        actions={<RefreshButton loading={remote.loading} onClick={() => void remote.reload()} />}
      />
      {(error || remote.error) && <p className="ocd-alert ocd-alert-bad">{error || remote.error}</p>}
      {message && <p className="ocd-alert ocd-alert-ok">{message}</p>}
      <div className="owner-action-row owner-strategy-bar">
        <label className="owner-strategy-search"><Search size={14} />
          <input placeholder="Search strategies" aria-label="Search strategies" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <button type="button" className="owner-btn owner-btn-primary" disabled={!changed || busy} onClick={() => void save()}>
          {busy ? <Loader2 className="spin" size={14} /> : <Save size={14} />} {changed ? `Save ${changed} ${changed === 1 ? 'change' : 'changes'}` : 'Save changes'}
        </button>
      </div>
      {STRATEGY_MARKETS.map(([market, label]) => {
        const all = rows.filter((row) => row.market === market);
        const list = shown.filter((row) => row.market === market);
        return (
          <section key={market} className="section-panel admin-table-wrap">
            <SectionHead
              icon={<ListTree size={16} />}
              eyebrow={label.toUpperCase()}
              title={`${all.filter((row) => row.enabled).length} of ${all.length} on`}
              actions={<>
                <button type="button" className="owner-btn" disabled={busy || !list.length} onClick={() => setEnabled(list.map((row) => row.key), true)}>{text ? 'Shown on' : 'All on'}</button>
                <button type="button" className="owner-btn" disabled={busy || !list.length} onClick={() => setEnabled(list.map((row) => row.key), false)}>{text ? 'Shown off' : 'All off'}</button>
              </>}
            />
            <div className="owner-scroll">
              <table className="admin-user-table">
                <thead><tr><th>Strategy</th><th>Status</th><th>Customers</th></tr></thead>
                <tbody>
                  {list.map((row) => (
                    <tr key={row.key}>
                      <td><strong>{row.name}</strong>{row.code && <small className="owner-strategy-code">{row.code}</small>}</td>
                      <td><Pill tone={row.enabled ? 'ok' : 'muted'}>{row.enabled ? 'Shown' : 'Hidden'}</Pill></td>
                      <td>
                        <label className="symbol-switch">
                          <input type="checkbox" aria-label={`${row.name} for customers`} disabled={busy} checked={row.enabled} onChange={(e) => setEnabled([row.key], e.target.checked)} />
                          <span>{row.enabled ? 'On' : 'Off'}</span>
                        </label>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {remote.data && !list.length && <EmptyState>No strategy matches the search.</EmptyState>}
          </section>
        );
      })}
    </div>
  );
}
