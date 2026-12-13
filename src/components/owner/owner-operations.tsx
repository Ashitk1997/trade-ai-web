'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ClipboardCheck, Server } from 'lucide-react';
import { EmptyState, Pager, Pill, RefreshButton, SectionHead, toneOf, useOwnerData, when, type Paged } from './owner-shared';

type Terminal = {
  id: string;
  customerId: string;
  brokerName: string;
  accountLogin: string;
  platform: string;
  connectionStatus: string;
  desiredState: string;
  lastConnectedAt: string | null;
  lastError: string | null;
  reconnectAttempts: number;
  usage: { month: string; connectedHours: number };
};
type Intent = {
  id: string;
  customerId: string;
  customerEmail: string | null;
  symbol: string;
  side: string;
  volume: number;
  state: string;
  ticket: string | number | null;
  error: string | null;
  createdAt: string;
};

export function OwnerOperations() {
  const [termStatus, setTermStatus] = useState('');
  const [termPage, setTermPage] = useState(1);
  const [intentState, setIntentState] = useState('needs_check');
  const [intentPage, setIntentPage] = useState(1);
  const terminals = useOwnerData<Paged<Terminal>>(`/api/v1/admin/terminals?limit=25&page=${termPage}${termStatus ? `&status=${termStatus}` : ''}`);
  const intents = useOwnerData<Paged<Intent>>(`/api/v1/admin/owner/order-intents?limit=25&page=${intentPage}${intentState ? `&state=${intentState}` : ''}`);

  return (
    <div className="owner-console">
      <section className="section-panel admin-table-wrap">
        <SectionHead
          icon={<ClipboardCheck size={16} />}
          eyebrow="AUTOMATED ORDERS"
          title="Telegram / Fusion order records"
          subtitle={<>&quot;Needs check&quot;: the broker did not confirm and nothing was found automatically. Check the customer&apos;s MT5 history; never resend blindly.</>}
          actions={<>
            <select value={intentState} onChange={(e) => { setIntentState(e.target.value); setIntentPage(1); }}>
              <option value="needs_check">Needs check</option>
              <option value="">All</option>
              <option value="sending">Sending</option>
              <option value="placed">Placed</option>
              <option value="recovered">Recovered</option>
              <option value="failed">Failed</option>
            </select>
            <RefreshButton loading={intents.loading} onClick={() => void intents.reload()} />
          </>}
        />
        {intents.error && <p className="form-error">{intents.error}</p>}
        <div className="owner-scroll">
        <table className="admin-user-table">
          <thead><tr><th>Time</th><th>Customer</th><th>Order</th><th>State</th><th>Ticket</th><th>Error</th></tr></thead>
          <tbody>
            {(intents.data?.items ?? []).map((r) => (
              <tr key={r.id}>
                <td className="owner-mono">{when(r.createdAt)}</td>
                <td><Link className="owner-link" href={`/owner/customers?customer=${r.customerId}`}>{r.customerEmail ?? r.customerId}</Link></td>
                <td><span className={`owner-side owner-side-${r.side.toLowerCase()}`}>{r.side}</span> <span className="owner-mono">{r.volume} {r.symbol}</span></td>
                <td><Pill tone={toneOf(r.state)}>{r.state.replace(/_/g, ' ')}</Pill></td>
                <td className="owner-mono">{r.ticket ?? '—'}</td>
                <td className="owner-error-cell">{r.error ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {intents.data && intents.data.items.length === 0 && <EmptyState>Nothing here.</EmptyState>}
        <Pager data={intents.data} onPage={setIntentPage} />
      </section>

      <section className="section-panel admin-table-wrap">
        <SectionHead
          icon={<Server size={16} />}
          eyebrow="TERMINALS"
          title="All MT5 terminals"
          actions={<>
            <select value={termStatus} onChange={(e) => { setTermStatus(e.target.value); setTermPage(1); }}>
              <option value="">All</option>
              <option value="connected">Connected</option>
              <option value="error">Error</option>
              <option value="reconnecting">Reconnecting</option>
              <option value="disconnected">Disconnected</option>
            </select>
            <RefreshButton loading={terminals.loading} onClick={() => void terminals.reload()} />
          </>}
        />
        {terminals.error && <p className="form-error">{terminals.error}</p>}
        <div className="owner-scroll">
        <table className="admin-user-table">
          <thead><tr><th>Account</th><th>Customer</th><th>Status</th><th>Last connected</th><th>Hours (month)</th><th>Error</th></tr></thead>
          <tbody>
            {(terminals.data?.items ?? []).map((t) => (
              <tr key={t.id}>
                <td><span className="owner-cell-stack"><strong>{t.brokerName}</strong><small className="owner-mono">{t.platform} · {t.accountLogin}</small></span></td>
                <td><Link className="owner-link" href={`/owner/customers?customer=${t.customerId}`}>Open customer</Link></td>
                <td><Pill tone={toneOf(t.connectionStatus)}>{t.connectionStatus}</Pill>{t.reconnectAttempts ? <small className="owner-muted"> {t.reconnectAttempts} retries</small> : null}</td>
                <td className="owner-mono">{when(t.lastConnectedAt)}</td>
                <td className="owner-mono">{t.usage.connectedHours}</td>
                <td className="owner-error-cell">{t.lastError ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {terminals.data && terminals.data.items.length === 0 && <EmptyState>No terminals match.</EmptyState>}
        <Pager data={terminals.data} onPage={setTermPage} />
      </section>
    </div>
  );
}
