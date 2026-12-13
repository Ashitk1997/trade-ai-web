'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Activity, CircleAlert, LoaderCircle, Pencil, Plus, RefreshCw, ShieldCheck, Trash2, Unplug, Wifi, X } from 'lucide-react';
import { brokerAccountLabel, brokerAccountTitle } from '@/lib/broker-account-label';
import { InfoTip } from './info-tip';
type ConnectionStatus = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'DEGRADED' | 'UNKNOWN';
type TradingMode = 'PAPER_TRADING' | 'LIVE';
type BrokerAccount = {
  id: string;
  platform: 'MT4' | 'MT5';
  displayName?: string;
  brokerName: string;
  serverName: string;
  accountLogin: string;
  connectionMode: 'CLUSTER' | 'HOST';
  port?: number;
  connectionStatus: ConnectionStatus;
  lastCheckedAt?: string;
  lastConnectionError?: string;
  enabled?: boolean;
  tradingMode?: TradingMode;
  liveTradingEnabled?: boolean;
  tradingAllowed?: boolean;
  balance?: number;
  equity?: number;
  margin?: number;
  freeMargin?: number;
  currency?: string;
  dailyMinProfitUsd?: number;
  dailyMinProfitApproachUsd?: number;
  dailyProfitLockGivebackPct?: number;
  dailyProfitLockKeepTrading?: boolean;
  dailyMinProfitGate?: {
    istDay?: string;
    minProfitMet?: boolean;
    peakPnlUsd?: number;
    lockUsd?: number;
    lockHit?: boolean;
    lockCount?: number;
    bankedUsd?: number;
    stopReason?: string;
  } | null;
};

/** IST calendar day, same key the API stores on the lock. */
function istToday(): string {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

type EditDraft = {
  displayName: string;
  serverName: string;
  accountLogin: string;
  password: string;
  connectionMode: 'CLUSTER' | 'HOST';
  port: string;
  dailyMinProfitUsd: string;
  dailyProfitLockGivebackPct: string;
  dailyProfitLockKeepTrading: boolean;
};

type ApiResult<T> = T & { message?: string | string[] };
type AccountPosition = { ticket: number; profit?: number };
type AccountPendingOrder = { ticket: number; symbol: string };
type BulkCloseResult = { outcomes?: Array<{ ok: boolean }> };
type PendingCancelResult = { requested: number; canceled: number; outcomes: Array<{ ok: boolean; message?: string }> };

async function readJson<T>(response: Response): Promise<ApiResult<T>> {
  return response.json() as Promise<ApiResult<T>>;
}

function errorMessage(message: string | string[] | undefined, fallback: string) {
  return Array.isArray(message) ? message.join(' ') : message ?? fallback;
}

function formatBrokerMoney(value: number | undefined, currency?: string) {
  if (value === undefined || !Number.isFinite(value)) return '—';
  const c = currency?.trim() || '';
  return `${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${c ? ` ${c}` : ''}`;
}

export function BrokerAccounts() {
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyAccount, setBusyAccount] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [listError, setListError] = useState('');
  const [accountActionNotice, setAccountActionNotice] = useState('');
  const [connectionMode, setConnectionMode] = useState<'CLUSTER' | 'HOST'>('CLUSTER');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [companySearch, setCompanySearch] = useState('');
  const [serverSearchBusy, setServerSearchBusy] = useState(false);
  const [serverSearchError, setServerSearchError] = useState('');
  const [serverSearchHits, setServerSearchHits] = useState<
    { company: string; servers: { name: string; hosts: string[] }[] }[]
  >([]);
  const [removeTarget, setRemoveTarget] = useState<BrokerAccount | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);

  function applyServerName(name: string, hostWithPort?: string) {
    const serverInput = document.querySelector<HTMLInputElement>('input[name="serverName"]');
    const portInput = document.querySelector<HTMLInputElement>('input[name="port"]');
    if (hostWithPort) {
      setConnectionMode('HOST');
      const [host, portPart] = hostWithPort.split(':');
      if (serverInput) serverInput.value = host;
      if (portInput && portPart) portInput.value = portPart;
    } else {
      setConnectionMode('CLUSTER');
      if (serverInput) serverInput.value = name;
    }
    setServerSearchHits([]);
    setServerSearchError('');
  }

  async function searchBrokerServers() {
    setServerSearchError('');
    setServerSearchBusy(true);
    setServerSearchHits([]);
    try {
      const response = await fetch(`/api/brokers/server-search?company=${encodeURIComponent(companySearch.trim())}`);
      const result = await readJson<{ company: string; servers: { name: string; hosts: string[] }[] }[]>(response);
      if (!response.ok || !Array.isArray(result)) {
        setServerSearchError(errorMessage(result.message, 'Could not search broker servers.'));
        return;
      }
      setServerSearchHits(result);
      if (result.length === 0) setServerSearchError('No servers found — try another company name.');
    } catch {
      setServerSearchError('Broker search request failed.');
    } finally {
      setServerSearchBusy(false);
    }
  }

  function openEdit(account: BrokerAccount) {
    setEditingId(account.id);
    setEditError('');
    setEditDraft({
      displayName: account.displayName ?? '',
      serverName: account.serverName,
      accountLogin: account.accountLogin,
      password: '',
      connectionMode: account.connectionMode,
      port: account.port ? String(account.port) : '443',
      dailyMinProfitUsd: String(account.dailyMinProfitUsd ?? 0),
      dailyProfitLockGivebackPct: String(account.dailyProfitLockGivebackPct ?? 30),
      dailyProfitLockKeepTrading: account.dailyProfitLockKeepTrading === true,
    });
  }

  function closeEdit() {
    setEditingId(null);
    setEditDraft(null);
    setEditError('');
  }

  async function loadAccounts() {
    setListError('');
    try {
      const response = await fetch('/api/brokers/accounts', { cache: 'no-store' });
      const result = await readJson<BrokerAccount[]>(response);
      if (!response.ok || !Array.isArray(result)) {
        setListError(errorMessage(result.message, 'Could not load broker accounts.'));
        return;
      }
      setAccounts(result);
    } catch {
      setListError('Could not reach the broker API.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadAccounts(); }, []);

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');
    setSaving(true);
    const form = event.currentTarget;
    const values = new FormData(form);
    const body: Record<string, string | number> = {
      platform: String(values.get('platform')),
      displayName: String(values.get('displayName')),
      brokerName: String(values.get('brokerName')),
      serverName: String(values.get('serverName')),
      accountLogin: String(values.get('accountLogin')),
      password: String(values.get('password')),
      connectionMode,
    };
    if (connectionMode === 'HOST') body.port = Number(values.get('port'));

    try {
      const response = await fetch('/api/brokers/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await readJson<BrokerAccount>(response);
      if (!response.ok) {
        setFormError(errorMessage(result.message, 'Could not save this broker account.'));
        return;
      }
      form.reset();
      setConnectionMode('CLUSTER');
      await loadAccounts();
    } catch {
      setFormError('Could not reach the broker API.');
    } finally {
      setSaving(false);
    }
  }

  async function patchControls(account: BrokerAccount, body: { enabled?: boolean; tradingAllowed?: boolean }) {
    setBusyAccount(account.id);
    setListError('');
    try {
      const response = await fetch(`/api/brokers/accounts/${account.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await readJson<BrokerAccount>(response);
      if (!response.ok) {
        setListError(errorMessage(result.message, 'Could not update account controls.'));
        return;
      }
      setAccounts((current) => current.map((item) => (item.id === account.id ? result : item)));
    } catch {
      setListError('Could not reach the broker API.');
    } finally {
      setBusyAccount(null);
    }
  }

  function askRemoveAccount(account: BrokerAccount) {
    if (account.connectionStatus === 'CONNECTING') {
      setListError('Wait until the connection attempt finishes, then remove this account.');
      return;
    }
    setRemoveTarget(account);
  }

  async function confirmRemoveAccount() {
    const account = removeTarget;
    if (!account) return;
    setRemoveBusy(true);
    setListError('');
    if (editingId === account.id) closeEdit();
    try {
      const response = await fetch(`/api/brokers/accounts/${account.id}`, { method: 'DELETE' });
      const result = await readJson<{ ok?: boolean; message?: string | string[] }>(response);
      if (!response.ok) {
        setListError(errorMessage(result.message, 'Could not remove this broker account.'));
        return;
      }
      setAccounts((current) => current.filter((item) => item.id !== account.id));
      setRemoveTarget(null);
    } catch {
      setListError('Could not reach the broker API.');
    } finally {
      setRemoveBusy(false);
      setBusyAccount(null);
    }
  }

  async function runAction(account: BrokerAccount, action: 'connect' | 'disconnect' | 'status') {
    setBusyAccount(account.id);
    setListError('');
    try {
      const response = await fetch(`/api/brokers/accounts/${account.id}/${action}`, {
        method: action === 'status' ? 'GET' : 'POST',
      });
      const result = await readJson<BrokerAccount>(response);
      if (!response.ok) {
        setListError(errorMessage(result.message, `Could not ${action} this terminal.`));
        return;
      }
      setAccounts((current) => current.map((item) => item.id === account.id ? result : item));
    } catch {
      setListError('The broker API did not confirm the requested operation. Check connection status before retrying.');
    } finally {
      setBusyAccount(null);
    }
  }

  async function runAccountTradeAction(
    account: BrokerAccount,
    action: 'close-all' | 'close-profitable' | 'close-losing' | 'delete-pending',
  ) {
    if (account.platform !== 'MT5' || account.connectionStatus !== 'CONNECTED') {
      setListError('Connect this MT5 account before managing its trades.');
      return;
    }
    setBusyAccount(account.id);
    setListError('');
    setAccountActionNotice('');
    try {
      if (action === 'delete-pending') {
        const previewResponse = await fetch(`/api/brokers/accounts/${account.id}/pending-orders`, { cache: 'no-store' });
        const preview = await readJson<{ orders?: AccountPendingOrder[] }>(previewResponse);
        if (!previewResponse.ok) {
          setListError(errorMessage(preview.message, 'Could not load this account’s pending orders.'));
          return;
        }
        const orders = preview.orders ?? [];
        if (orders.length === 0) {
          setAccountActionNotice(`${brokerAccountLabel(account)}: no pending orders.`);
          return;
        }
        if (!window.confirm(`Delete ${orders.length} pending order(s) on ${brokerAccountLabel(account)}?`)) return;
        const response = await fetch(`/api/brokers/accounts/${account.id}/pending-orders`, { method: 'DELETE' });
        const result = await readJson<PendingCancelResult>(response);
        if (!response.ok) {
          setListError(errorMessage(result.message, 'Could not delete pending orders.'));
          return;
        }
        const failed = result.requested - result.canceled;
        setAccountActionNotice(`${brokerAccountLabel(account)}: deleted ${result.canceled}/${result.requested} pending order(s)${failed ? `; ${failed} failed` : ''}.`);
        return;
      }

      const positionsResponse = await fetch(`/api/brokers/accounts/${account.id}/positions`, { cache: 'no-store' });
      const positionPayload = await readJson<{ positions?: AccountPosition[] }>(positionsResponse);
      if (!positionsResponse.ok) {
        setListError(errorMessage(positionPayload.message, 'Could not load this account’s positions.'));
        return;
      }
      const allPositions = positionPayload.positions ?? [];
      const positions = action === 'close-profitable'
        ? allPositions.filter((row) => (row.profit ?? 0) > 0)
        : action === 'close-losing'
          ? allPositions.filter((row) => (row.profit ?? 0) < 0)
          : allPositions;
      if (positions.length === 0) {
        setAccountActionNotice(`${brokerAccountLabel(account)}: no matching open positions.`);
        return;
      }
      const label = action === 'close-profitable' ? 'profitable' : action === 'close-losing' ? 'losing' : 'open';
      if (!window.confirm(`Close ${positions.length} ${label} position(s) on ${brokerAccountLabel(account)} at market?`)) return;

      const response = await fetch('/api/brokers/accounts/close-positions/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountIds: [account.id], tickets: positions.map((row) => row.ticket), slippage: 30 }),
      });
      const result = await readJson<BulkCloseResult>(response);
      if (!response.ok) {
        setListError(errorMessage(result.message, 'Could not close the selected positions.'));
        return;
      }
      const outcomes = result.outcomes ?? [];
      const closed = outcomes.filter((row) => row.ok).length;
      setAccountActionNotice(`${brokerAccountLabel(account)}: closed ${closed}/${positions.length} ${label} position(s).`);
    } catch {
      setListError('The broker API did not confirm the requested account action. Refresh positions before retrying.');
    } finally {
      setBusyAccount(null);
    }
  }

  async function updateAccount(event: FormEvent<HTMLFormElement>, accountId: string) {
    event.preventDefault();
    if (!editDraft) return;
    setEditError('');
    setEditSaving(true);

    const body: Record<string, string | number | boolean> = {
      displayName: editDraft.displayName.trim(),
      serverName: editDraft.serverName.trim(),
      accountLogin: editDraft.accountLogin.trim(),
      connectionMode: editDraft.connectionMode,
    };
    if (editDraft.password.trim()) body.password = editDraft.password;
    if (accounts.find((a) => a.id === accountId)?.platform === 'MT5') {
      body.dailyMinProfitUsd = Math.max(0, Number(editDraft.dailyMinProfitUsd) || 0);
      const giveback = Number(editDraft.dailyProfitLockGivebackPct);
      body.dailyProfitLockGivebackPct = Number.isFinite(giveback) ? Math.min(90, Math.max(5, Math.round(giveback))) : 30;
      body.dailyProfitLockKeepTrading = editDraft.dailyProfitLockKeepTrading;
    }
    if (editDraft.connectionMode === 'HOST') {
      const port = Number(editDraft.port);
      if (!Number.isFinite(port) || port < 1) {
        setEditError('Enter a valid port for host connections.');
        setEditSaving(false);
        return;
      }
      body.port = port;
    }

    try {
      const response = await fetch(`/api/brokers/accounts/${accountId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await readJson<BrokerAccount>(response);
      if (!response.ok) {
        setEditError(errorMessage(result.message, 'Could not update broker details.'));
        return;
      }
      setAccounts((current) => current.map((item) => (item.id === accountId ? result : item)));
      closeEdit();
    } catch {
      setEditError('Could not reach the broker API.');
    } finally {
      setEditSaving(false);
    }
  }

  const accountListBody = (
    <>
      {listError && <p className="broker-alert" role="alert"><CircleAlert size={15} />{listError}</p>}
      {accountActionNotice && <p className="broker-alert broker-action-notice" role="status">{accountActionNotice}</p>}
      {loading ? (
        <div className="broker-empty"><LoaderCircle size={18} className="spin" /><span>Loading accounts...</span></div>
      ) : accounts.length === 0 ? (
        <div className="broker-empty">
          <span className="broker-empty-icon"><Activity size={18} /></span>
          <strong>No broker accounts added</strong>
          <p>Use the add form on the left to create your first MT5 login.</p>
        </div>
      ) : (
        <div className="broker-account-list broker-account-list-clean">
          {accounts.map((account) => (
              <article className="broker-account-row-wrap broker-simple-card" key={account.id}>
                <div className="broker-account-row broker-simple-row">
                  <span className={`platform-mark ${account.platform.toLowerCase()}`}>{account.platform}</span>
                  <div className="broker-account-details">
                    <strong>{brokerAccountTitle(account)}</strong>
                    <span>
                      {account.brokerName} · {account.accountLogin} · {account.serverName}
                    </span>
                    {account.connectionStatus === 'CONNECTED' ? (
                      <p className="broker-balance-line">
                        Balance <strong>{formatBrokerMoney(account.balance, account.currency)}</strong>
                        {' · '}
                        Equity <strong>{formatBrokerMoney(account.equity, account.currency)}</strong>
                      </p>
                    ) : (
                      <p className="broker-balance-line broker-balance-line-muted">Connect to see balance</p>
                    )}
                    {account.platform === 'MT5' && (account.dailyMinProfitUsd ?? 0) > 0 ? (
                      (() => {
                        const gate = account.dailyMinProfitGate?.istDay === istToday() ? account.dailyMinProfitGate : null;
                        return (
                          <p className={`broker-balance-line broker-balance-line-muted${gate?.lockHit ? ' broker-lock-hit' : ''}`} title={gate?.stopReason}>
                            Profit lock from <strong>${Number(account.dailyMinProfitUsd).toFixed(0)}</strong>, give back{' '}
                            {account.dailyProfitLockGivebackPct ?? 30}%
                            {account.dailyProfitLockKeepTrading ? ' · keeps trading after lock' : ''}
                            {gate?.lockHit
                              ? <> · <strong>Locked today at ${Number(gate.lockUsd ?? 0).toFixed(2)}</strong>: new trades off till tomorrow</>
                              : gate?.minProfitMet
                                ? <>
                                    {' '}· peak ${Number(gate.peakPnlUsd ?? 0).toFixed(2)}, lock <strong>${Number(gate.lockUsd ?? 0).toFixed(2)}</strong>
                                    {gate.lockCount ? <> · booked ${Number(gate.bankedUsd ?? 0).toFixed(2)} ({gate.lockCount}×)</> : null}
                                  </>
                                : <> · not reached today</>}
                          </p>
                        );
                      })()
                    ) : null}
                  </div>
                  <span className={`connection-badge ${account.connectionStatus.toLowerCase()}`}>
                    <i />
                    {account.connectionStatus}
                  </span>
                  <div className="broker-row-actions broker-simple-actions">
                    {(account.connectionStatus === 'DISCONNECTED' || account.connectionStatus === 'UNKNOWN') ? (
                      <button type="button" className="row-connect" onClick={() => void runAction(account, 'connect')} disabled={busyAccount === account.id}>
                        <Wifi size={14} />
                        {busyAccount === account.id ? '…' : 'Connect'}
                      </button>
                    ) : account.connectionStatus === 'CONNECTING' ? (
                      <button type="button" className="row-connect" disabled>
                        <LoaderCircle size={14} className="spin" />
                      </button>
                    ) : (
                      <button type="button" className="row-action disconnect-action" onClick={() => void runAction(account, 'disconnect')} disabled={busyAccount === account.id} title="Disconnect">
                        <Unplug size={14} />
                      </button>
                    )}
                    <button type="button" className="row-action" onClick={() => void runAction(account, 'status')} disabled={busyAccount === account.id} title="Refresh balance">
                      <RefreshCw size={14} />
                    </button>
                    <button type="button" className="row-action" onClick={() => (editingId === account.id ? closeEdit() : openEdit(account))} disabled={busyAccount === account.id || editSaving} title="Edit">
                      <Pencil size={14} />
                    </button>
                    <button type="button" className="row-action remove-action" onClick={() => askRemoveAccount(account)} disabled={busyAccount === account.id} title="Remove">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                {account.lastConnectionError && editingId !== account.id && (
                  <p className="account-error">{account.lastConnectionError}</p>
                )}
                {editingId === account.id && editDraft && (
                  <form className="broker-edit-form" onSubmit={(event) => void updateAccount(event, account.id)}>
                    <div className="broker-edit-heading">
                      <span>Update credentials</span>
                      <button type="button" className="row-action" onClick={closeEdit} aria-label="Close edit"><X size={14} /></button>
                    </div>
                    <div className="broker-form-grid broker-edit-grid">
                      <label>
                        Account name
                        <input
                          value={editDraft.displayName}
                          onChange={(event) => setEditDraft({ ...editDraft, displayName: event.target.value })}
                          maxLength={80}
                          required
                        />
                      </label>
                      <label>
                        Connection type
                        <select
                          value={editDraft.connectionMode}
                          onChange={(event) => setEditDraft({ ...editDraft, connectionMode: event.target.value as 'CLUSTER' | 'HOST' })}
                        >
                          <option value="CLUSTER">Broker server / cluster</option>
                          <option value="HOST">Host and port</option>
                        </select>
                      </label>
                      <label>
                        {editDraft.connectionMode === 'CLUSTER' ? 'Server / cluster name' : 'Host'}
                        <input
                          value={editDraft.serverName}
                          onChange={(event) => setEditDraft({ ...editDraft, serverName: event.target.value })}
                          maxLength={180}
                          required
                        />
                      </label>
                      <label>
                        Account number
                        <input
                          value={editDraft.accountLogin}
                          onChange={(event) => setEditDraft({ ...editDraft, accountLogin: event.target.value })}
                          inputMode="numeric"
                          pattern="[0-9]{1,20}"
                          maxLength={20}
                          required
                        />
                      </label>
                      <label>
                        New password
                        <input
                          value={editDraft.password}
                          onChange={(event) => setEditDraft({ ...editDraft, password: event.target.value })}
                          type="password"
                          autoComplete="new-password"
                          maxLength={256}
                          placeholder="Leave blank to keep current password"
                        />
                      </label>
                      {editDraft.connectionMode === 'HOST' && (
                        <label>
                          Port
                          <input
                            value={editDraft.port}
                            onChange={(event) => setEditDraft({ ...editDraft, port: event.target.value })}
                            type="number"
                            min={1}
                            max={65535}
                            required
                          />
                        </label>
                      )}
                      {account.platform === 'MT5' ? (
                        <>
                          <label>
                            <span className="field-label-row">Profit lock start (USD, 0 = off)<InfoTip k="bkLockStart" /></span>
                            <input
                              value={editDraft.dailyMinProfitUsd}
                              onChange={(event) =>
                                setEditDraft({ ...editDraft, dailyMinProfitUsd: event.target.value })
                              }
                              type="number"
                              min={0}
                              step={1}
                            />
                          </label>
                          <label>
                            <span className="field-label-row">Give back (% of today's peak, 5–90)<InfoTip k="bkLockGiveback" /></span>
                            <input
                              value={editDraft.dailyProfitLockGivebackPct}
                              onChange={(event) =>
                                setEditDraft({ ...editDraft, dailyProfitLockGivebackPct: event.target.value })
                              }
                              type="number"
                              min={5}
                              max={90}
                              step={1}
                            />
                          </label>
                          <label className="broker-edit-check">
                            <input
                              type="checkbox"
                              checked={editDraft.dailyProfitLockKeepTrading}
                              onChange={(event) =>
                                setEditDraft({ ...editDraft, dailyProfitLockKeepTrading: event.target.checked })
                              }
                            />
                            Keep trading after the lock (optional) <InfoTip k="bkLockKeep" />
                          </label>
                        </>
                      ) : null}
                    </div>
                    <p className="broker-edit-note">
                      Credential changes disconnect the terminal. Profit lock covers every trade on this MT5 account
                      (Telegram, Fusion, manual, multi, auto-trade). It starts once today's profit reaches the start
                      amount, then trails the day's peak (profit is unlimited). If the profit falls back by the give-back
                      share, every open trade closes and new trades stay off until tomorrow (IST). A day in loss is never
                      touched. Example: start $50, give back 30%: peak $120 → lock $84. With &quot;Keep trading after the
                      lock&quot; on, new trades are never stopped: open trades close once at $84, the profit is booked and
                      the lock re-arms at once at $58.80 (84 less 30%), while re-entries keep running.
                    </p>
                    {editError && <p className="form-error" role="alert">{editError}</p>}
                    <button className="submit-button broker-submit broker-edit-save" type="submit" disabled={editSaving}>
                      {editSaving ? <LoaderCircle size={15} className="spin" /> : <Pencil size={15} />}
                      {editSaving ? 'Saving...' : 'Save changes'}
                    </button>
                  </form>
                )}
              </article>
            ))}
        </div>
      )}
    </>
  );

  return (
    <div className="broker-page-layout broker-page-layout-stacked">
      <div className="broker-form-sessions-pair broker-list-form-pair" id="account-form">
        <div className="broker-pair-header-row">
          <div className="broker-pair-header-cell">
            <p className="panel-title-one-line">
              <span className="eyebrow">NEW CONNECTION</span>
              <span className="panel-title-sep" aria-hidden>·</span>
              <span>Add broker account</span>
            </p>
            <span className="secure-note"><ShieldCheck size={14} /> Encrypted at rest</span>
          </div>
          <div className="broker-pair-header-cell">
            <p className="panel-title-one-line">
              <span className="eyebrow">SAVED TERMINALS</span>
              <span className="panel-title-sep" aria-hidden>·</span>
              <span>Broker accounts</span>
              <span className="count-badge">{accounts.length}</span>
            </p>
            <button
              type="button"
              className="refresh-button"
              onClick={() => void loadAccounts()}
              disabled={loading}
              aria-label="Refresh accounts"
              title="Refresh accounts"
            >
              <RefreshCw size={15} />
            </button>
          </div>
        </div>
        <div className="broker-pair-content-row">
          <section className="section-panel broker-form-panel broker-form-panel-inset">
            <form className="broker-form" onSubmit={createAccount}>
          <div className="broker-form-grid">
            <label>Platform<select name="platform" defaultValue="MT5"><option value="MT5">MetaTrader 5</option><option value="MT4">MetaTrader 4</option></select></label>
            <label>Connection type<select value={connectionMode} onChange={(event) => setConnectionMode(event.target.value as 'CLUSTER' | 'HOST')}><option value="CLUSTER">Broker server / cluster</option><option value="HOST">Host and port</option></select></label>
            <label>Account name<input name="displayName" placeholder="e.g. Main live, Prop #2" maxLength={80} required /></label>
            <label>Broker company<input name="brokerName" placeholder="e.g. IC Markets" maxLength={120} required /></label>
            <label>{connectionMode === 'CLUSTER' ? 'Server / cluster name' : 'Host'}<input name="serverName" placeholder={connectionMode === 'CLUSTER' ? 'ECMarketsGroupLtd-Live01' : '183.36.36.88'} maxLength={180} required /></label>
            <label>Account number<input name="accountLogin" inputMode="numeric" autoComplete="off" pattern="[0-9]{1,20}" maxLength={20} required /></label>
            {connectionMode === 'HOST' ? (
              <label className="broker-field-span-2">Port<input name="port" type="number" min={1} max={65535} defaultValue={443} required /></label>
            ) : null}
            <label>Account password<input name="password" type="password" autoComplete="new-password" maxLength={256} required /></label>
            <label>
              Find exact server name
              <input
                value={companySearch}
                onChange={(event) => setCompanySearch(event.target.value)}
                placeholder="EC Markets, Octa, Exness…"
                maxLength={80}
              />
            </label>
            <div className="broker-search-btn-wrap">
              <span className="broker-search-btn-label">Server lookup</span>
              <button
                type="button"
                className="broker-search-submit"
                onClick={() => void searchBrokerServers()}
                disabled={serverSearchBusy}
              >
                {serverSearchBusy ? <LoaderCircle size={15} className="spin" /> : null}
                <span>{serverSearchBusy ? 'Searching…' : 'Search servers'}</span>
              </button>
            </div>
          </div>
          {serverSearchError && <p className="form-error" role="alert">{serverSearchError}</p>}
          {serverSearchHits.length > 0 && (
            <ul className="broker-server-picklist">
              {serverSearchHits.flatMap((group) => group.servers.map((server) => (
                <li key={`${group.company}-${server.name}`}>
                  <button type="button" onClick={() => applyServerName(server.name)}>
                    {server.name}
                  </button>
                  {server.hosts[0] && (
                    <button type="button" className="broker-host-pick" onClick={() => applyServerName(server.name, server.hosts[0])}>
                      Use host {server.hosts[0]}
                    </button>
                  )}
                </li>
              )))}
            </ul>
          )}
          {formError && <p className="form-error" role="alert">{formError}</p>}
          <div className="broker-form-footer">
            <p>Use the <strong>trading password</strong> from MT5. Server name must match exactly.</p>
            <button className="submit-button broker-submit" type="submit" disabled={saving}>
              {saving ? <LoaderCircle size={15} className="spin" /> : <Plus size={15} />}
              {saving ? 'Saving...' : 'Save account'}
            </button>
          </div>
        </form>
          </section>
          <section className="section-panel broker-list-panel broker-list-panel-inset broker-form-panel-inset">
            {accountListBody}
          </section>
        </div>
      </div>

      {removeTarget && (
        <div
          className="confirm-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-broker-title"
          onClick={() => {
            if (!removeBusy) setRemoveTarget(null);
          }}
        >
          <div className="confirm-dialog confirm-dialog-premium" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-dialog-icon" aria-hidden="true">
              <Trash2 size={22} strokeWidth={1.75} />
            </div>
            <header className="confirm-dialog-head">
              <span className="eyebrow">REMOVE ACCOUNT</span>
              <h2 id="remove-broker-title">Delete broker login?</h2>
              <p className="confirm-dialog-subtitle">This action is permanent for this workspace.</p>
            </header>
            <article className="confirm-dialog-account-card">
              <span className={`platform-mark ${removeTarget.platform.toLowerCase()}`}>{removeTarget.platform}</span>
              <div className="confirm-dialog-account-meta">
                <strong>{brokerAccountLabel(removeTarget)}</strong>
                <span>
                  {removeTarget.accountLogin} <i>/</i> {removeTarget.serverName}
                </span>
                <small>{removeTarget.connectionMode === 'HOST' ? 'Host connection' : 'Broker cluster'}</small>
              </div>
            </article>
            <ul className="confirm-dialog-list">
              <li>Disconnects the MetaRPC terminal session</li>
              <li>Removes auto-trade and strategy assignments for this login</li>
              <li>Deletes saved credentials permanently — this cannot be undone</li>
            </ul>
            <div className="confirm-dialog-actions">
              <button
                type="button"
                className="confirm-btn-secondary"
                disabled={removeBusy}
                onClick={() => setRemoveTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="confirm-btn-danger"
                disabled={removeBusy}
                onClick={() => void confirmRemoveAccount()}
              >
                {removeBusy ? <LoaderCircle size={16} className="spin" /> : <Trash2 size={16} />}
                <span>{removeBusy ? 'Removing…' : 'Remove account'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}