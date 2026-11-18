'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { LoaderCircle, Radio, RefreshCw, Search, Unplug, Wifi } from 'lucide-react';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import {
  parseDiscoverPayload,
  parseGroupList,
  tgApiMessage,
  tgFetchJson,
} from '@/lib/telegram-group-signals-fetch';

type ConnectionStatus = {
  status: string;
  phoneNumberMasked?: string;
  notifyLiveSignals?: boolean;
  autoTradeEnabled?: boolean;
  autoTradeAccountId?: string;
  autoTradeVolume?: number;
  autoTradeEntryTolerancePoints?: number;
  enabledGroups?: number;
  lastError?: string;
};

type GroupRow = {
  _id?: string;
  chatId: string;
  title: string;
  enabled: boolean;
  historyImportLimit?: number;
};

type SignalRow = {
  id: string;
  status: string;
  ingestKind: string;
  rejectReason?: string;
  rawMessage?: string;
  signal: {
    symbol: string;
    direction: string;
    stopLoss: number;
    targets?: Array<{ target: number; price: number }>;
    source?: { groupName?: string; messageId?: number };
  };
  createdAt?: string;
};

type BrokerPick = {
  id: string;
  platform: string;
  brokerName: string;
  accountLogin: string;
  displayName?: string;
  connectionStatus: string;
};

export function TelegramGroupSignalsPanel() {
  const [status, setStatus] = useState<ConnectionStatus | null>(null);
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [signals, setSignals] = useState<SignalRow[]>([]);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [autoAccountId, setAutoAccountId] = useState('');
  const [autoVolume, setAutoVolume] = useState('0.01');
  const [entryTol, setEntryTol] = useState('3');
  const [brokerAccounts, setBrokerAccounts] = useState<BrokerPick[]>([]);
  const [groupQuery, setGroupQuery] = useState('');
  const [groupsOnlyEnabled, setGroupsOnlyEnabled] = useState(false);

  const loadStatus = useCallback(async () => {
    const { ok, payload } = await tgFetchJson('status');
    if (!ok) throw new Error(tgApiMessage(payload, 'Could not load status.'));
    const row = payload as ConnectionStatus;
    setStatus(row);
    if (row.autoTradeAccountId) setAutoAccountId(row.autoTradeAccountId);
    if (row.autoTradeVolume) setAutoVolume(String(row.autoTradeVolume));
    if (row.autoTradeEntryTolerancePoints != null) {
      setEntryTol(String(row.autoTradeEntryTolerancePoints));
    }
  }, []);

  const loadGroups = useCallback(async () => {
    const { ok, payload } = await tgFetchJson('groups');
    if (!ok) throw new Error(tgApiMessage(payload, 'Could not load groups.'));
    setGroups(parseGroupList(payload));
  }, []);

  const loadSignals = useCallback(async () => {
    const { ok, payload } = await tgFetchJson('signals?limit=30');
    if (!ok) throw new Error(tgApiMessage(payload, 'Could not load signals.'));
    setSignals(Array.isArray(payload) ? (payload as SignalRow[]) : []);
  }, []);

  const refreshAll = useCallback(async () => {
    setBusy('refresh');
    setError('');
    const [st, gr, sg] = await Promise.allSettled([loadStatus(), loadGroups(), loadSignals()]);
    if (st.status === 'rejected') {
      setError(st.reason instanceof Error ? st.reason.message : 'Could not load connection status.');
    } else if (gr.status === 'rejected') {
      setError(gr.reason instanceof Error ? gr.reason.message : 'Could not load saved groups.');
    } else if (sg.status === 'rejected') {
      setError(sg.reason instanceof Error ? sg.reason.message : 'Could not load recent signals.');
    }
    setBusy('');
  }, [loadGroups, loadSignals, loadStatus]);

  const displayGroups = useMemo(
    () => [...groups].sort((a, b) => a.title.localeCompare(b.title)),
    [groups],
  );

  const filteredGroups = useMemo(() => {
    const q = groupQuery.trim().toLowerCase();
    return displayGroups.filter((row) => {
      if (groupsOnlyEnabled && !row.enabled) return false;
      if (!q) return true;
      return row.title.toLowerCase().includes(q) || row.chatId.includes(q);
    });
  }, [displayGroups, groupQuery, groupsOnlyEnabled]);

  const mt5Accounts = useMemo(
    () => brokerAccounts.filter((row) => row.platform === 'MT5'),
    [brokerAccounts],
  );

  const enabledGroupCount = useMemo(
    () => displayGroups.filter((row) => row.enabled).length,
    [displayGroups],
  );

  const loadBrokers = useCallback(async () => {
    try {
      const response = await fetch('/api/brokers/accounts', { cache: 'no-store', credentials: 'same-origin' });
      const payload = await response.json();
      if (Array.isArray(payload)) setBrokerAccounts(payload as BrokerPick[]);
    } catch {
      /* optional */
    }
  }, []);

  useEffect(() => {
    void loadBrokers();
  }, [loadBrokers]);

  useEffect(() => {
    void refreshAll();
    const timer = setInterval(() => void loadSignals().catch(() => undefined), 30_000);
    return () => clearInterval(timer);
  }, [loadSignals, refreshAll]);

  async function postJson(path: string, body?: unknown) {
    const { ok, payload } = await tgFetchJson(path, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!ok) throw new Error(tgApiMessage(payload, 'Request failed.'));
    return payload;
  }

  async function patchJson(path: string, body: unknown) {
    const { ok, payload } = await tgFetchJson(path, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    if (!ok) throw new Error(tgApiMessage(payload, 'Request failed.'));
    return payload;
  }

  async function sendPhone() {
    setBusy('phone');
    setError('');
    try {
      await postJson('connect/phone', { phoneNumber: phone.trim() });
      setInfo('OTP sent on Telegram. Enter the code below.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send code.');
    } finally {
      setBusy('');
    }
  }

  async function sendCode() {
    setBusy('code');
    setError('');
    try {
      const result = await postJson('connect/code', { code: code.trim() }) as { status?: string };
      if (result.status === 'awaiting_password') {
        setInfo('2FA enabled — enter your Telegram password.');
      } else {
        setInfo('Telegram connected.');
        await refreshAll();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Code rejected.');
    } finally {
      setBusy('');
    }
  }

  async function sendPassword() {
    setBusy('password');
    setError('');
    try {
      await postJson('connect/password', { password });
      setInfo('Telegram connected with 2FA.');
      await refreshAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Password rejected.');
    } finally {
      setBusy('');
    }
  }

  async function disconnect() {
    setBusy('disconnect');
    setError('');
    try {
      await postJson('disconnect');
      setInfo('Disconnected.');
      await refreshAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Disconnect failed.');
    } finally {
      setBusy('');
    }
  }

  async function discoverGroups() {
    setBusy('discover');
    setError('');
    setInfo('');
    try {
      const { ok, status, payload } = await tgFetchJson('groups/discover');
      if (status === 401) {
        setError('Your web session expired. Reload the page and sign in again.');
        return;
      }
      if (!ok) throw new Error(tgApiMessage(payload, 'Discover failed.'));

      const { discovered: count, groups: synced } = parseDiscoverPayload(payload);
      let list = synced;
      if (list.length === 0) {
        const { ok: groupsOk, payload: groupsPayload } = await tgFetchJson('groups');
        if (groupsOk) list = parseGroupList(groupsPayload);
      }
      setGroups(list);
      const total = Math.max(count, list.length);
      if (total === 0) {
        setInfo('No Telegram groups or channels found on this account.');
      } else {
        setInfo(
          `Loaded ${total} chat(s). Turn on “Read signals” for the channel or group where trade calls are posted.`,
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Discover failed.');
    } finally {
      setBusy('');
    }
  }

  async function toggleGroup(chatId: string, enabled: boolean) {
    setBusy(`tg-${chatId}`);
    setError('');
    try {
      await patchJson(`groups/${encodeURIComponent(chatId)}`, { enabled });
      await loadGroups();
      await loadStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update group.');
    } finally {
      setBusy('');
    }
  }

  async function toggleNotify(enabled: boolean) {
    setBusy('notify');
    try {
      await patchJson('settings/notify-live', { enabled });
      await loadStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update notify setting.');
    } finally {
      setBusy('');
    }
  }

  async function saveAutoTrade(enabled: boolean) {
    setBusy('auto-trade');
    setError('');
    if (enabled && !autoAccountId.trim()) {
      setError('Pick an MT5 broker account for auto-trade.');
      setBusy('');
      return;
    }
    try {
      const volume = Number.parseFloat(autoVolume);
      const tol = Number.parseFloat(entryTol);
      await patchJson('settings/auto-trade', {
        enabled,
        accountId: autoAccountId.trim() || undefined,
        volume: Number.isFinite(volume) ? volume : 0.01,
        entryTolerancePoints: Number.isFinite(tol) ? tol : 3,
      });
      setInfo(enabled ? 'MT5 auto-trade enabled for live signals.' : 'MT5 auto-trade disabled.');
      await loadStatus();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update auto-trade.');
    } finally {
      setBusy('');
    }
  }

  async function importHistory(chatId: string) {
    setBusy(`hist-${chatId}`);
    setError('');
    try {
      const result = await postJson(`groups/${encodeURIComponent(chatId)}/import-history`, { limit: 80 }) as { processed?: number };
      setInfo(`History import: ${result.processed ?? 0} valid signals.`);
      await loadSignals();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed.');
    } finally {
      setBusy('');
    }
  }

  const connected = status?.status === 'connected';

  return (
    <div className="tg-signals-page">
      <header className="section-panel tg-signals-hero">
        <div className="tg-signals-hero-top">
          <div>
            <span className="eyebrow">TELEGRAM READER</span>
            <h2 className="tg-signals-hero-title">Group &amp; channel signals</h2>
          </div>
          <button type="button" className="lab-secondary-btn" disabled={!!busy} onClick={() => void refreshAll()}>
            {busy === 'refresh' ? <LoaderCircle size={14} className="spin" /> : <RefreshCw size={14} />}
            {' '}Refresh
          </button>
        </div>
        <div className="tg-stat-row">
          <span className={`tg-stat-pill ${connected ? 'is-on' : ''}`}>
            <Radio size={12} />
            {status?.status ?? '…'}
          </span>
          {status?.phoneNumberMasked ? <span className="tg-stat-pill">{status.phoneNumberMasked}</span> : null}
          {connected ? (
            <span className="tg-stat-pill is-on">
              {enabledGroupCount} listening · {displayGroups.length} saved
            </span>
          ) : null}
        </div>
      </header>

      {info ? <p className="trade-success tg-signals-banner" role="status">{info}</p> : null}
      {error ? <p className="broker-alert tg-signals-banner" role="alert">{error}</p> : null}

      <div className="tg-signals-grid">
        <aside className="tg-signals-col">
          <section className="section-panel tg-card">
            <h3 className="tg-card-title"><Radio size={14} /> Connection</h3>
            {!connected ? (
              <div className="tg-form-stack">
                <label>Phone number <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+919876543210" /></label>
                <p className="zone-copy">Same as in the Telegram app (+ country code).</p>
                <button type="button" className="lab-primary-btn" disabled={!!busy} onClick={() => void sendPhone()}>
                  {busy === 'phone' ? <LoaderCircle size={14} className="spin" /> : null} Send OTP
                </button>
                <label>OTP <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="12345" /></label>
                <button type="button" className="lab-secondary-btn" disabled={!!busy} onClick={() => void sendCode()}>Verify code</button>
                {status?.status === 'awaiting_password' ? (
                  <>
                    <label>2FA <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
                    <button type="button" className="lab-secondary-btn" disabled={!!busy} onClick={() => void sendPassword()}>Verify password</button>
                  </>
                ) : null}
              </div>
            ) : (
              <button type="button" className="lab-secondary-btn" disabled={!!busy} onClick={() => void disconnect()}>
                <Unplug size={14} /> Disconnect Telegram
              </button>
            )}
          </section>

          {connected ? (
            <>
              <section className="section-panel tg-card">
                <h3 className="tg-card-title">Bot alerts</h3>
                <label className="lab-inline-check">
                  <input
                    type="checkbox"
                    checked={Boolean(status?.notifyLiveSignals)}
                    onChange={(e) => void toggleNotify(e.target.checked)}
                  />
                  Mirror live signals to your bot chat
                </label>
              </section>

              <section className="section-panel tg-card tg-card-accent">
                <h3 className="tg-card-title"><Wifi size={14} /> MT5 auto-trade</h3>
                <p className="zone-copy tg-card-hint">
                  Limit/stop or market · SL + TP3/TP1 · delete message cancels/closes ticket.
                </p>
                <label className="lab-inline-check tg-card-check">
                  <input
                    type="checkbox"
                    checked={Boolean(status?.autoTradeEnabled)}
                    onChange={(e) => void saveAutoTrade(e.target.checked)}
                    disabled={!!busy}
                  />
                  Place orders on live signals
                </label>
                <div className="tg-form-stack">
                  <label>
                    Broker account
                    <select
                      value={autoAccountId}
                      onChange={(e) => setAutoAccountId(e.target.value)}
                      className="tg-select"
                    >
                      <option value="">Select MT5 account…</option>
                      {mt5Accounts.map((account) => (
                        <option
                          key={account.id}
                          value={account.id}
                          disabled={account.connectionStatus !== 'CONNECTED'}
                        >
                          {brokerAccountLabel(account)} · {account.connectionStatus}
                        </option>
                      ))}
                    </select>
                  </label>
                  {mt5Accounts.length === 0 ? (
                    <p className="zone-copy">Add and connect an MT5 account under Broker accounts first.</p>
                  ) : null}
                  <label>
                    Lot size
                    <input value={autoVolume} onChange={(e) => setAutoVolume(e.target.value)} placeholder="0.01" />
                  </label>
                  <label>
                    Entry tolerance (pts)
                    <input value={entryTol} onChange={(e) => setEntryTol(e.target.value)} placeholder="3" />
                  </label>
                  <button
                    type="button"
                    className="lab-primary-btn"
                    disabled={!!busy}
                    onClick={() => void saveAutoTrade(Boolean(status?.autoTradeEnabled))}
                  >
                    Save trade settings
                  </button>
                </div>
              </section>
            </>
          ) : null}
        </aside>

        <main className="tg-signals-col tg-signals-main">
          {connected ? (
            <section className="section-panel tg-card">
              <div className="tg-card-head">
                <h3 className="tg-card-title">Signal sources</h3>
                <button type="button" className="lab-primary-btn" disabled={!!busy} onClick={() => void discoverGroups()}>
                  {busy === 'discover' ? <LoaderCircle size={14} className="spin" /> : null}
                  Sync from Telegram
                </button>
              </div>
              <div className="tg-group-filters">
                <span className="tg-search-wrap">
                  <Search size={14} />
                  <input
                    value={groupQuery}
                    onChange={(e) => setGroupQuery(e.target.value)}
                    placeholder="Search chats…"
                    aria-label="Search chats"
                  />
                </span>
                <label className="lab-inline-check">
                  <input
                    type="checkbox"
                    checked={groupsOnlyEnabled}
                    onChange={(e) => setGroupsOnlyEnabled(e.target.checked)}
                  />
                  Listening only
                </label>
              </div>
              <div className="tg-group-scroll">
                {filteredGroups.map((row) => (
                  <article key={row.chatId} className={`tg-group-row${row.enabled ? ' is-active' : ''}`}>
                    <div className="tg-group-main" title={row.chatId}>
                      <strong>{row.title}</strong>
                    </div>
                    <div className="lab-toolbar tg-group-actions">
                      <label className="lab-inline-check tg-toggle">
                        <input
                          type="checkbox"
                          checked={row.enabled}
                          disabled={!!busy}
                          onChange={(e) => void toggleGroup(row.chatId, e.target.checked)}
                        />
                        <span>Read</span>
                      </label>
                      <button
                        type="button"
                        className="lab-secondary-btn tg-history-btn"
                        disabled={!!busy}
                        onClick={() => void importHistory(row.chatId)}
                      >
                        History
                      </button>
                    </div>
                  </article>
                ))}
                {filteredGroups.length === 0 ? (
                  <div className="broker-empty tg-group-empty">
                    <strong>{displayGroups.length === 0 ? 'No chats yet' : 'No matches'}</strong>
                    <p>
                      {displayGroups.length === 0
                        ? 'Sync from Telegram, then enable signal channels.'
                        : 'Try another search or turn off “Listening only”.'}
                    </p>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          <section className="section-panel tg-card">
            <h3 className="tg-card-title">Recent signals</h3>
            <ul className="tg-signal-feed">
              {signals.map((row) => (
                <li key={row.id} className="tg-signal-feed-row">
                  <SignalSummary row={row} />
                </li>
              ))}
              {signals.length === 0 ? <li className="zone-copy tg-signal-empty">No signals yet.</li> : null}
            </ul>
          </section>
        </main>
      </div>
    </div>
  );
}

function SignalSummary({ row }: { row: SignalRow }) {
  const tps = row.signal.targets?.map((t) => `TP${t.target} ${t.price}`).join(' · ') ?? '';
  const raw = row.rawMessage?.replace(/\s+/g, ' ').trim() ?? '';
  return (
    <article className="tg-signal-item">
      <div className="tg-signal-head">
        <strong>
          {row.signal.symbol} {row.signal.direction}
        </strong>
        <span
          className={`auto-trade-badge${row.status === 'REJECTED' || row.status === 'CANCELLED' ? ' auto-trade-badge-muted' : ''}`}
        >
          {row.status}
        </span>
        <span className="tg-signal-kind">{row.ingestKind}</span>
      </div>
      <p className="tg-signal-meta">
        SL {row.signal.stopLoss}
        {tps ? <> · {tps}</> : null}
        {row.signal.source?.groupName ? <> · {row.signal.source.groupName}</> : null}
      </p>
      {row.rejectReason ? <p className="tg-signal-reason">{row.rejectReason}</p> : null}
      {(row.status === 'REJECTED' || row.status === 'CANCELLED') && raw ? (
        <p className="tg-signal-raw">
          {raw.slice(0, 200)}
          {raw.length > 200 ? '…' : ''}
        </p>
      ) : null}
    </article>
  );
}