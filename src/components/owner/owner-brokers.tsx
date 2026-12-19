'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { Loader2, Plug, Save } from 'lucide-react';
import { EmptyState, OwnerHeader, ownerFetch, Pill, RefreshButton, SectionHead, useOwnerData } from './owner-shared';

type Field = { key: string; label: string; secret: boolean; optional?: boolean; hint?: string; saved: boolean; value: string };
type Broker = {
  id: string;
  name: string;
  enabled: boolean;
  loginReady: boolean;
  liveOrders: boolean;
  setupSteps: string[];
  fields: Field[];
};
type Payload = { brokers: Broker[] };

const URL = '/api/india/admin/brokers';

/** Owner: which brokers customers can connect for India auto trade, and each broker's API keys. */
export function OwnerBrokers() {
  const remote = useOwnerData<Payload>(URL);
  const brokers = remote.data?.brokers ?? [];
  return (
    <div className="owner-console">
      <OwnerHeader
        icon={<Plug size={20} />}
        eyebrow="INDIA BROKERS"
        title="Brokers for India auto trade"
        subtitle="Turn a broker on to offer it to customers, and enter the keys of your app at that broker. Secrets are stored encrypted and are never shown again. The India worker picks up a change within 30 seconds."
        actions={<RefreshButton loading={remote.loading} onClick={() => void remote.reload()} />}
      />
      {remote.error && <p className="ocd-alert ocd-alert-bad">{remote.error}</p>}
      {brokers.map((broker) => (
        <BrokerPanel key={broker.id} broker={broker} onSaved={(saved) => remote.setData(saved)} />
      ))}
      {remote.data && !brokers.length ? <EmptyState>No brokers.</EmptyState> : null}
    </div>
  );
}

function BrokerPanel({ broker, onSaved }: { broker: Broker; onSaved: (payload: Payload) => void }) {
  const [enabled, setEnabled] = useState(broker.enabled);
  /** Typed values only. A secret left empty keeps its saved value. */
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    setEnabled(broker.enabled);
    setKeys({});
  }, [broker]);

  const valueOf = (field: Field) => keys[field.key] ?? (field.secret ? '' : field.value);
  const changed = enabled !== broker.enabled
    || broker.fields.some((field) => keys[field.key] !== undefined && keys[field.key] !== (field.secret ? '' : field.value));

  async function save(body: { enabled?: boolean; keys?: Record<string, string> }, done: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      onSaved(await ownerFetch<Payload>(`${URL}/${broker.id}`, { method: 'PUT', body }));
      setMessage(done);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  }

  function submit() {
    const typed = Object.fromEntries(Object.entries(keys).filter(([key, value]) => {
      const field = broker.fields.find((f) => f.key === key);
      return field && (field.secret ? value.trim() !== '' : value !== field.value);
    }));
    void save({ enabled, keys: typed }, `${broker.name} saved.`);
  }

  return (
    <section className="section-panel admin-table-wrap">
      <SectionHead
        icon={<Plug size={16} />}
        eyebrow={broker.id.toUpperCase()}
        title={broker.name}
        subtitle={
          <>
            <Pill tone={broker.enabled ? 'ok' : 'muted'}>{broker.enabled ? 'Offered' : 'Off'}</Pill>{' '}
            <Pill tone={broker.loginReady ? 'ok' : 'warn'}>{broker.loginReady ? 'Login ready' : 'Login not set up'}</Pill>{' '}
            {broker.liveOrders ? <Pill tone="muted">Live orders</Pill> : null}
          </>
        }
        actions={
          <button type="button" className="owner-btn owner-btn-primary" disabled={!changed || busy} onClick={submit}>
            {busy ? <Loader2 className="spin" size={14} /> : <Save size={14} />} Save
          </button>
        }
      />
      {error && <p className="ocd-alert ocd-alert-bad">{error}</p>}
      {message && <p className="ocd-alert ocd-alert-ok">{message}</p>}
      <label className="symbol-switch">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        <span>{enabled ? 'Offered to customers' : 'Not offered'}</span>
      </label>
      <div className="owner-broker-fields">
        {broker.fields.map((field) => (
          <label key={field.key} className="owner-field">
            {field.label}
            {field.optional ? ' (optional)' : ''}
            <input
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={valueOf(field)}
              placeholder={field.secret && field.saved ? 'Saved. Type to replace.' : ''}
              style={field.secret ? ({ WebkitTextSecurity: 'disc' } as CSSProperties) : undefined}
              onChange={(e) => setKeys({ ...keys, [field.key]: e.target.value })}
            />
            {field.hint ? <small className="zone-copy">{field.hint}</small> : null}
            {field.secret && field.saved ? (
              <button
                type="button"
                className="owner-btn"
                disabled={busy}
                onClick={() => void save({ keys: { [field.key]: '' } }, `${field.label} removed.`)}
              >
                Remove saved {field.label.toLowerCase()}
              </button>
            ) : null}
          </label>
        ))}
      </div>
      <details className="owner-broker-steps">
        <summary>How to set up {broker.name}</summary>
        <ol>{broker.setupSteps.map((step) => <li key={step}>{step}</li>)}</ol>
      </details>
    </section>
  );
}
