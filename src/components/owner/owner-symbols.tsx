'use client';

import { useEffect, useMemo, useState } from 'react';
import { ListChecks, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { loadSymbols } from '@/lib/symbols';
import { EmptyState, OwnerHeader, ownerFetch, Pill, RefreshButton, SectionHead, useOwnerData } from './owner-shared';

type Row = { symbol: string; enabled: boolean };

const SYMBOL_RE = /^[A-Za-z0-9._#-]{1,32}$/;
const keyOf = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Owner master symbol list: what customers can see and trade. */
export function OwnerSymbols() {
  const remote = useOwnerData<{ symbols: Row[] }>('/api/v1/admin/owner/symbols');
  const [rows, setRows] = useState<Row[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (remote.data) setRows(remote.data.symbols);
  }, [remote.data]);

  const dirty = useMemo(() => JSON.stringify(rows) !== JSON.stringify(remote.data?.symbols ?? []), [rows, remote.data]);
  const enabledCount = rows.filter((r) => r.enabled).length;

  function add() {
    const symbol = draft.trim().toUpperCase();
    setError('');
    if (!SYMBOL_RE.test(symbol)) {
      setError('Symbol: 1–32 letters, digits, ".", "_", "#" or "-".');
      return;
    }
    if (rows.some((r) => keyOf(r.symbol) === keyOf(symbol))) {
      setError(`${symbol} is already in the list.`);
      return;
    }
    setRows([...rows, { symbol, enabled: true }]);
    setDraft('');
  }

  async function save() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const saved = await ownerFetch<{ symbols: Row[] }>('/api/v1/admin/owner/symbols', { method: 'PUT', body: { symbols: rows } });
      remote.setData(saved);
      setMessage('Symbol list saved. Customers see the change within a minute.');
      void loadSymbols(true).catch(() => undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="owner-console">
      <OwnerHeader
        icon={<ListChecks size={20} />}
        eyebrow="SYMBOLS"
        title="Symbols customers can trade"
        subtitle="Only enabled symbols appear in symbol dropdowns. New trades on a disabled symbol are refused for every source (manual, auto-trade, Telegram). Open positions and history are never hidden."
        actions={<RefreshButton loading={remote.loading} onClick={() => void remote.reload()} />}
      />
      {(error || remote.error) && <p className="ocd-alert ocd-alert-bad">{error || remote.error}</p>}
      {message && <p className="ocd-alert ocd-alert-ok">{message}</p>}

      <section className="section-panel admin-table-wrap">
        <SectionHead
          icon={<ListChecks size={16} />}
          eyebrow="MASTER LIST"
          title={`${enabledCount} of ${rows.length} enabled`}
          subtitle="Broker names with a suffix (XAUUSDm, XAUUSD.r) follow the listed symbol. Symbols not in this list are allowed."
          actions={
            <button type="button" className="owner-btn owner-btn-primary" disabled={!dirty || busy} onClick={() => void save()}>
              {busy ? <Loader2 className="spin" size={14} /> : <Save size={14} />} Save changes
            </button>
          }
        />
        <div className="owner-action-row">
          <input
            placeholder="Add a symbol, e.g. GBPJPY"
            value={draft}
            maxLength={32}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
          />
          <button type="button" className="owner-btn" disabled={!draft.trim()} onClick={add}>
            <Plus size={14} /> Add
          </button>
        </div>
        <div className="owner-scroll">
          <table className="admin-user-table">
            <thead>
              <tr><th>Symbol</th><th>Status</th><th>Enabled</th><th aria-label="Remove" /></tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.symbol}>
                  <td className="owner-mono"><strong>{row.symbol}</strong></td>
                  <td><Pill tone={row.enabled ? 'ok' : 'muted'}>{row.enabled ? 'Enabled' : 'Disabled'}</Pill></td>
                  <td>
                    <label className="symbol-switch">
                      <input
                        type="checkbox"
                        checked={row.enabled}
                        onChange={(e) => setRows(rows.map((r, i) => (i === index ? { ...r, enabled: e.target.checked } : r)))}
                      />
                      <span>{row.enabled ? 'On' : 'Off'}</span>
                    </label>
                  </td>
                  <td>
                    <button type="button" className="owner-btn" title={`Remove ${row.symbol}`} onClick={() => setRows(rows.filter((_, i) => i !== index))}>
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {remote.data && rows.length === 0 && <EmptyState>No symbols listed: every symbol is allowed.</EmptyState>}
      </section>
    </div>
  );
}
