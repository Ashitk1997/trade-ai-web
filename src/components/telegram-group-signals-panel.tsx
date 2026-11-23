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

type AutoTradeAccountRow = { accountId: string; volume: number };

type ConnectionStatus = {
  status: string;
  phoneNumberMasked?: string;
  notifyLiveSignals?: boolean;
  autoTradeEnabled?: boolean;
  autoTradeAccountId?: string;
  autoTradeVolume?: number;
  autoTradeAccounts?: AutoTradeAccountRow[];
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
  tradeTicket?: number;
  tradePending?: boolean;
  tradeExecutions?: Array<{ accountId: string; tradeTicket: number; tradePending?: boolean }>;
  tradeExecutionError?: string;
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
  const [pickedAccounts, setPickedAccounts] = useState<Record<string, boolean>>({});
  const [volumesByAccount, setVolumesByAccount] = useState<Record<string, string>>({});
  const [defaultVolume, setDefaultVolume] = useState('0.01');
  const [entryTol, setEntryTol] = useState('3');
  const [brokerAccounts, setBrokerAccounts] = useState<BrokerPick[]>([]);
  const [groupQuery, setGroupQuery] = useState('');
  const [groupsOnlyEnabled, setGroupsOnlyEnabled] = useState(false);

  const loadStatus = useCallback(async () => {
    const { ok, payload } = await tgFetchJson('status');
    if (!ok) throw new Error(tgApiMessage(payload, 'Could not load status.'));
    const row = payload as ConnectionStatus;
    setStatus(row);
    const configured = row.autoTradeAccounts?.length
      ? row.autoTradeAccounts
      : row.autoTradeAccountId
        ? [{ accountId: row.autoTradeAccountId, volume: row.autoTradeVolume ?? 0.01 }]
        : [];
    if (configured.length > 0) {
      const picked: Record<string, boolean> = {};
      const vols: Record<string, string> = {};
      for (const item of configured) {
        picked[item.accountId] = true;
        vols[item.accountId] = String(item.volume);
      }
      setPickedAccounts(picked);
      setVolumesByAccount(vols);
      setDefaultVolume(String(configured[0]?.volume ?? 0.01));
    }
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
    const { ok, payload } = await tgFetchJson('signals?limit=80&today=true');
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

  useEffect(() => {
    setVolumesByAccount((prev) => {
      const next = { ...prev };
      for (const account of mt5Accounts) {
        if (next[account.id] === undefined) next[account.id] = defaultVolume;
      }
      return next;
    });
  }, [mt5Accounts, defaultVolume]);

  function toggleAutoAccount(accountId: string) {
    setPickedAccounts((prev) => ({ ...prev, [accountId]: !prev[accountId] }));
  }

  function parseAccountVolume(accountId: string): number | undefined {
    const raw = (volumesByAccount[accountId] ?? defaultVolume).trim();
    const volume = Number.parseFloat(raw);
    if (!Number.isFinite(volume) || volume < 0.01) return undefined;
    return volume;
  }

  function buildAccountVolumes(): AutoTradeAccountRow[] | undefined {
    const rows: AutoTradeAccountRow[] = [];
    for (const account of mt5Accounts) {
      if (!pickedAccounts[account.id]) continue;
      const volume = parseAccountVolume(account.id);
      if (volume === undefined) return undefined;
      rows.push({ accountId: account.id, volume });
    }
    return rows;
  }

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
    const accountVolumes = buildAccountVolumes();
    if (enabled && (accountVolumes === undefined || accountVolumes.length === 0)) {
      setError(
        accountVolumes === undefined
          ? 'Each selected account needs lots ≥ 0.01.'
          : 'Select at least one MT5 account for auto-trade.',
      );
      setBusy('');
      return;
    }
    try {
      const tol = Number.parseFloat(entryTol);
      await patchJson('settings/auto-trade', {
        enabled,
        accountVolumes: accountVolumes ?? [],
        entryTolerancePoints: Number.isFinite(tol) ? tol : 3,
      });
      setInfo(
        enabled
          ? `MT5 auto-trade on ${accountVolumes?.length ?? 0} account(s) — per-account lots saved.`
          : 'MT5 auto-trade disabled.',
      );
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

      <div className="tg-signals-body">
        {!connected ? (
          <section className="section-panel tg-card tg-connect-card">
            <h3 className="tg-card-title"><Radio size={14} /> Connection</h3>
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
          </section>
        ) : (
          <div className="tg-row-2up tg-connected-strip">
            <section className="section-panel tg-card">
              <h3 className="tg-card-title"><Radio size={14} /> Connection</h3>
              <button type="button" className="lab-secondary-btn" disabled={!!busy} onClick={() => void disconnect()}>
                <Unplug size={14} /> Disconnect Telegram
              </button>
            </section>
            <section className="section-panel tg-card">
              <h3 className="tg-card-title">Bot alerts</h3>
              <label className="lab-inline-check tg-wrap-check">
                <input
                  type="checkbox"
                  checked={Boolean(status?.notifyLiveSignals)}
                  onChange={(e) => void toggleNotify(e.target.checked)}
                />
                <span>Mirror live signals to your bot chat</span>
              </label>
            </section>
          </div>
        )}

        {connected ? (
            <section className="section-panel tg-card tg-card-accent tg-auto-trade-card">
              <h3 className="tg-card-title"><Wifi size={14} /> MT5 auto-trade</h3>
              <div className="tg-auto-trade-hints zone-copy">
                <div className="tg-hint-row tg-hint-row-duo">
                  <p>Market or pending entry · SL + TP from signal</p>
                  <p>Deleted signal message closes tickets</p>
                </div>
                <p className="tg-hint-row tg-hint-row-solo">Per-account lot size below</p>
              </div>
              <label className="lab-inline-check tg-card-check">
                <input
                  type="checkbox"
                  checked={Boolean(status?.autoTradeEnabled)}
                  onChange={(e) => void saveAutoTrade(e.target.checked)}
                  disabled={!!busy}
                />
                  <span>
                    Place orders on live signals (independent of main Auto-Trade engine — same MT5 account OK)
                  </span>
              </label>
              <div className="tg-form-stack tg-auto-trade-form">
                {mt5Accounts.length === 0 ? (
                  <p className="zone-copy">Add and connect an MT5 account under Broker accounts first.</p>
                ) : (
                  <>
                    <div className="tg-auto-trade-default">
                      <label>
                        Default lots
                        <input
                          value={defaultVolume}
                          onChange={(e) => setDefaultVolume(e.target.value)}
                          placeholder="0.01"
                          inputMode="decimal"
                        />
                      </label>
                      <label>
                        Entry tolerance (pts)
                        <input value={entryTol} onChange={(e) => setEntryTol(e.target.value)} placeholder="3" />
                      </label>
                    </div>
                    <div className="tg-acct-list" role="list" aria-label="Auto-trade accounts">
                      {mt5Accounts.map((account) => {
                        const on = Boolean(pickedAccounts[account.id]);
                        return (
                          <div
                            key={account.id}
                            className={`tg-acct-row${on ? ' is-on' : ''}`}
                            role="listitem"
                          >
                            <label className="tg-acct-pick">
                              <input
                                type="checkbox"
                                checked={on}
                                onChange={() => toggleAutoAccount(account.id)}
                                aria-label={`Auto-trade on ${brokerAccountLabel(account)}`}
                              />
                            </label>
                            <div className="tg-acct-meta">
                              <strong title={brokerAccountLabel(account)}>{brokerAccountLabel(account)}</strong>
                              <span className={`manual-trade-status-badge ${account.connectionStatus.toLowerCase()}`}>
                                {account.connectionStatus}
                              </span>
                            </div>
                            <label className="tg-acct-lots">
                              <span className="tg-acct-lots-label">Lots</span>
                              <input
                                value={volumesByAccount[account.id] ?? defaultVolume}
                                onChange={(e) =>
                                  setVolumesByAccount((prev) => ({ ...prev, [account.id]: e.target.value }))
                                }
                                inputMode="decimal"
                                aria-label={`Lots for ${account.accountLogin}`}
                              />
                            </label>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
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
        ) : null}

        <div className={`tg-row-2up tg-feed-split${connected ? '' : ' tg-feed-split-solo'}`}>
          {connected ? (
            <section className="section-panel tg-card tg-feed-col">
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
                <label className="lab-inline-check tg-wrap-check">
                  <input
                    type="checkbox"
                    checked={groupsOnlyEnabled}
                    onChange={(e) => setGroupsOnlyEnabled(e.target.checked)}
                  />
                  <span>Listening only</span>
                </label>
              </div>
              <div className="tg-group-scroll">
                {filteredGroups.map((row) => (
                  <article key={row.chatId} className={`tg-group-row${row.enabled ? ' is-active' : ''}`}>
                    <div className="tg-group-main">
                      <strong title={row.title}>{row.title}</strong>
                      <span className="tg-group-id" title={row.chatId}>{row.chatId}</span>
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

          <section className="section-panel tg-card tg-feed-col">
            <h3 className="tg-card-title">Today&apos;s signals (IST)</h3>
            <ul className="tg-signal-feed tg-signal-feed-scroll">
              {signals.map((row) => (
                <li key={row.id} className="tg-signal-feed-row">
                  <SignalSummary row={row} />
                </li>
              ))}
              {signals.length === 0 ? (
                <li className="zone-copy tg-signal-empty">No signals today yet (IST calendar day).</li>
              ) : null}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

function SignalSummary({ row }: { row: SignalRow }) {
  const tps = row.signal.targets?.map((t) => `TP${t.target} ${t.price}`).join(' · ') ?? '';
  const raw = row.rawMessage?.replace(/\s+/g, ' ').trim() ?? '';
  const ticket =
    row.tradeTicket
    ?? row.tradeExecutions?.find((ex) => ex.tradeTicket > 0)?.tradeTicket;
  const pending =
    row.tradePending
    ?? row.tradeExecutions?.some((ex) => ex.tradePending);
  return (
    <article className="tg-signal-item">
      <div className="tg-signal-head">
        <strong>
          {row.signal.symbol} {row.signal.direction}
        </strong>
        <div className="tg-signal-badges">
          <span
            className={`auto-trade-badge${row.status === 'REJECTED' || row.status === 'CANCELLED' ? ' auto-trade-badge-muted' : ''}`}
          >
            {row.status}
          </span>
          {ticket ? (
            <span className="auto-trade-badge" title="MT5 order from channel auto-trade">
              {pending ? `Pending #${ticket}` : `MT5 #${ticket}`}
            </span>
          ) : row.status === 'NOTIFIED' && !row.tradeExecutionError ? (
            <span className="auto-trade-badge auto-trade-badge-muted" title="Parsed only; no broker ticket stored">
              No MT5 ticket
            </span>
          ) : null}
          <span className="tg-signal-kind">{row.ingestKind}</span>
        </div>
      </div>
      <p className="tg-signal-meta">
        SL {row.signal.stopLoss}
        {tps ? <> · {tps}</> : null}
        {row.signal.source?.groupName ? <> · {row.signal.source.groupName}</> : null}
      </p>
      {row.tradeExecutionError ? <p className="tg-signal-reason">{row.tradeExecutionError}</p> : null}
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