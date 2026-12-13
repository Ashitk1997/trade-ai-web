'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CircleAlert, LoaderCircle, RefreshCw, Send, TrendingUp } from 'lucide-react';
import {
  MT5_ORDER_TYPE_OPTIONS,
  Mt5OrderTypeValue,
  orderNeedsEntryPrice,
  orderNeedsStopLimitPrice,
} from '@/lib/mt5-order-types';
import { VOLUME_LOT_PRESETS, VOLUME_PRESET_CUSTOM, volumePresetKey } from '@/lib/volume-lots';
import { brokerAccountLabel, brokerAccountTitle } from '@/lib/broker-account-label';
import { MultiTradePositions } from './multi-trade-positions';
import { BrokerPendingHistory } from './broker-pending-history';
import { notifyPositionsRefresh } from '@/lib/positions-refresh-bus';
import { ProfitProtectPicker } from './profit-protect-picker';
import { InfoTip } from './info-tip';
import type { ProfitProtectSettings } from '@/lib/profit-protect-types';
import { SymbolInput } from './symbol-input';

type ConnectionStatus = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'DEGRADED' | 'UNKNOWN';

type BrokerAccount = {
  id: string;
  platform: 'MT4' | 'MT5';
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  connectionStatus: ConnectionStatus;
  balance?: number;
  equity?: number;
  freeMargin?: number;
  currency?: string;
};

type OrderExecution = {
  order?: number;
  deal?: number;
  price?: number;
  volume?: number;
  returnedStringCode?: string;
};

type BulkOrderRow = {
  accountId: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  ok: boolean;
  symbol?: string;
  side?: 'BUY' | 'SELL';
  execution?: OrderExecution;
  message?: string;
};

type BulkOrderResponse = {
  elapsedMs: number;
  outcomes: BulkOrderRow[];
  message?: string | string[];
};

function outcomeFromBulkRow(row: BulkOrderRow): AccountOrderOutcome {
  const label = brokerAccountLabel(row);
  if (!row.ok) {
    return { accountId: row.accountId, label, ok: false, detail: row.message ?? 'Order failed' };
  }
  const price = row.execution?.price;
  const ticket = row.execution?.order;
  const code = row.execution?.returnedStringCode ?? 'DONE';
  const detail =
    price != null && ticket != null
      ? `${row.side} @ ${price} · ticket ${ticket} · ${code}`
      : `${row.side} ${row.symbol} · ${code}`;
  return { accountId: row.accountId, label, ok: true, detail };
}

type AccountOrderOutcome = {
  accountId: string;
  label: string;
  ok: boolean;
  detail: string;
};

function errorMessage(message: string | string[] | undefined, fallback: string) {
  return Array.isArray(message) ? message.join(' ') : message ?? fallback;
}

function parseOptionalPrice(raw: string): number | undefined {
  const t = raw.trim();
  if (!t) return undefined;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return n;
}

function formatAccountMoney(value: number | undefined, currency?: string) {
  if (value === undefined || !Number.isFinite(value)) return '—';
  const c = currency?.trim() || '';
  return `${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${c ? ` ${c}` : ''}`;
}

export function ManualTrade({
  accounts,
  showOpenPositions = false,
  onRefreshAccounts,
  accountsRefreshing = false,
}: {
  accounts: BrokerAccount[];
  /** Broker accounts page hides positions (use Positions nav). */
  showOpenPositions?: boolean;
  onRefreshAccounts?: () => void;
  accountsRefreshing?: boolean;
}) {
  const mt5Accounts = useMemo(
    () => accounts.filter((account) => account.platform === 'MT5'),
    [accounts],
  );

  const connected = useMemo(
    () => mt5Accounts.filter((account) => account.connectionStatus === 'CONNECTED'),
    [mt5Accounts],
  );

  const canPlace = connected.length > 0;

  const [symbol, setSymbol] = useState('XAUUSD');
  const [defaultVolume, setDefaultVolume] = useState('0.01');
  const [volumePreset, setVolumePreset] = useState('0.01');
  const [volumesByAccount, setVolumesByAccount] = useState<Record<string, string>>({});
  const [orderType, setOrderType] = useState<Mt5OrderTypeValue>('MARKET_BUY');
  const [entryPrice, setEntryPrice] = useState('');
  const [stopLimitPrice, setStopLimitPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');

  const needsPrice = orderNeedsEntryPrice(orderType);
  const needsStopLimit = orderNeedsStopLimitPrice(orderType);

  const [allConnected, setAllConnected] = useState(true);
  const [picked, setPicked] = useState<Record<string, boolean>>({});

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [outcomes, setOutcomes] = useState<AccountOrderOutcome[]>([]);
  const [lastElapsedMs, setLastElapsedMs] = useState<number | null>(null);
  const [profitProtectBusy, setProfitProtectBusy] = useState(false);
  const [profitProtectMsg, setProfitProtectMsg] = useState('');
  useEffect(() => {
    setPicked((prev) => {
      const next = { ...prev };
      for (const account of connected) {
        if (next[account.id] === undefined) next[account.id] = true;
      }
      return next;
    });
    setVolumesByAccount((prev) => {
      const next = { ...prev };
      for (const account of connected) {
        if (next[account.id] === undefined) next[account.id] = defaultVolume;
      }
      return next;
    });
  }, [connected]);

  const targetIds = useMemo(() => {
    if (allConnected) return connected.map((a) => a.id);
    return connected.filter((a) => picked[a.id]).map((a) => a.id);
  }, [allConnected, connected, picked]);

  function toggleAccount(id: string) {
    setPicked((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function onVolumePresetChange(preset: string) {
    setVolumePreset(preset);
    if (preset !== VOLUME_PRESET_CUSTOM) setDefaultVolume(preset);
  }

  function onDefaultVolumeChange(next: string) {
    setDefaultVolume(next);
    setVolumePreset(volumePresetKey(next));
  }

  function setAccountVolume(accountId: string, lots: string) {
    setVolumesByAccount((prev) => ({ ...prev, [accountId]: lots }));
  }

  function applyDefaultVolumeToAll() {
    const d = defaultVolume.trim();
    if (!d) return;
    setVolumesByAccount((prev) => {
      const next = { ...prev };
      for (const account of connected) next[account.id] = d;
      return next;
    });
  }

  function parseVolumeForAccount(accountId: string): number | undefined {
    const raw = (volumesByAccount[accountId] ?? defaultVolume).trim();
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0.01) return undefined;
    return n;
  }

  async function applyProfitProtect(settings: ProfitProtectSettings) {
    if (targetIds.length === 0) return;
    setProfitProtectBusy(true);
    setProfitProtectMsg('');
    try {
      const response = await fetch('/api/brokers/accounts/manual-profit-protect/bulk', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountIds: targetIds, profitProtect: settings }),
      });
      const payload = (await response.json()) as { message?: string; updated?: number };
      if (!response.ok) {
        setProfitProtectMsg(errorMessage(payload.message, 'Could not save profit protection.'));
        return;
      }
      setProfitProtectMsg(
        settings.enabled
          ? `Profit protect applied on ${payload.updated ?? targetIds.length} account(s).`
          : `Profit protect disabled on ${payload.updated ?? targetIds.length} account(s).`,
      );
    } catch {
      setProfitProtectMsg('Could not reach the API.');
    } finally {
      setProfitProtectBusy(false);
    }
  }

  async function submitOrder(event?: FormEvent, quickOrderType?: Mt5OrderTypeValue) {
    event?.preventDefault();

    setBusy(true);
    setError('');
    setOutcomes([]);

    const activeOrderType = quickOrderType ?? orderType;
    const needsPriceQuick = orderNeedsEntryPrice(activeOrderType);
    const needsStopLimitQuick = orderNeedsStopLimitPrice(activeOrderType);

    const sym = symbol.trim();
    if (!sym) {
      setError('Symbol is required.');
      setBusy(false);
      return;
    }

    if (targetIds.length === 0) {
      setError(allConnected ? 'No connected MT5 accounts.' : 'Select at least one connected account.');
      setBusy(false);
      return;
    }

    const accountVolumes: Array<{ accountId: string; volume: number }> = [];
    for (const id of targetIds) {
      const vol = parseVolumeForAccount(id);
      if (vol === undefined) {
        setError(`Volume for account must be at least 0.01 lots.`);
        setBusy(false);
        return;
      }
      accountVolumes.push({ accountId: id, volume: vol });
    }
    const fallbackVolume = accountVolumes[0]?.volume ?? Number(defaultVolume);

    const entry = parseOptionalPrice(entryPrice);
    const stopLimit = parseOptionalPrice(stopLimitPrice);
    if (needsPriceQuick && entry === undefined) {
      setError('Entry / trigger price is required for this order type.');
      setBusy(false);
      return;
    }
    if (needsStopLimitQuick && stopLimit === undefined) {
      setError('Stop-limit price is required for stop-limit orders.');
      setBusy(false);
      return;
    }

    const sl = parseOptionalPrice(stopLoss);
    const tp = parseOptionalPrice(takeProfit);
    if (sl === undefined) {
      setError('Stop loss is required (positive price level).');
      setBusy(false);
      return;
    }
    if (takeProfit.trim() && tp === undefined) {
      setError('Take profit must be a positive number or empty.');
      setBusy(false);
      return;
    }

    const body: Record<string, unknown> = {
      symbol: sym,
      orderType: activeOrderType,
      volume: fallbackVolume,
      accountVolumes,
    };
    if (entry !== undefined) body.price = entry;
    if (stopLimit !== undefined) body.stopLimitPrice = stopLimit;
    body.stopLoss = sl;
    if (tp !== undefined) body.takeProfit = tp;
    if (!allConnected) body.accountIds = targetIds;

    let results: AccountOrderOutcome[] = [];
    setLastElapsedMs(null);

    try {
      const response = await fetch('/api/brokers/accounts/orders/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as BulkOrderResponse;
      if (!response.ok) {
        setError(errorMessage(payload.message, 'The orders could not be placed.'));
        setBusy(false);
        return;
      }
      setLastElapsedMs(payload.elapsedMs);
      results = payload.outcomes.map((row) => outcomeFromBulkRow(row));
    } catch {
      setError('Could not reach the trading API.');
      setBusy(false);
      return;
    }

    setOutcomes(results);
    setBusy(false);

    const placedAccountIds = results.filter((r) => r.ok).map((r) => r.accountId);
    if (placedAccountIds.length > 0) notifyPositionsRefresh(placedAccountIds);

    const failed = results.filter((r) => !r.ok).length;
    if (failed === results.length) {
      setError('No orders were placed. Check connection and symbol name.');
    } else if (failed > 0) {
      setError(`${failed} of ${results.length} accounts failed — see results below.`);
    }
  }

  return (
    <>
    <section className="section-panel broker-form-panel manual-trade-panel" id="multi-trade">
      <div className="panel-heading broker-form-heading">
        <div>
          <span className="eyebrow">ONE FORM · UP TO 5 MT5</span>
          <h2>Multi-account manual trade</h2>
        </div>
        <span className="secure-note manual-trade-heading-actions">
          <TrendingUp size={14} /> MT5 market &amp; pending
          {onRefreshAccounts ? (
            <button
              type="button"
              className="refresh-button"
              onClick={() => onRefreshAccounts()}
              disabled={accountsRefreshing}
              title="Refresh balances and connection status"
              aria-label="Refresh accounts"
            >
              {accountsRefreshing ? <LoaderCircle size={15} className="spin" /> : <RefreshCw size={15} />}
            </button>
          ) : null}
        </span>
      </div>
      <p className="manual-trade-note">
        Set <strong>lots per account</strong>, then one click places the same symbol/SL/TP on every selected MT5 in parallel.
        Pick <strong>order type</strong> and <strong>stop loss</strong> (required), then one button sends to every selected account. Symbol must match the broker
        (XAUUSD / XAUUSDm). Use <strong>Profit protection</strong> below on selected accounts — same profiles as Telegram
        and Auto Trade (manual legs only).
      </p>
      {mt5Accounts.length === 0 ? (
        <p className="broker-alert" role="status">
          <CircleAlert size={15} />
          No MT5 accounts yet.{' '}
          <Link href="/brokers/accounts#account-form">Add a broker account</Link> first, then return here to trade.
        </p>
      ) : null}

      {!canPlace && mt5Accounts.length > 0 ? (
        <p className="broker-alert" role="status">
          <CircleAlert size={15} />
          All MT5 terminals are offline. Use <strong>Connect</strong> on each row in Broker accounts, then refresh this
          page — the form stays here so you can trade as soon as status is CONNECTED.
        </p>
      ) : null}

      <form className="broker-form" onSubmit={(event) => void submitOrder(event)}>
        <fieldset className="manual-trade-accounts">
          <legend>
            MT5 accounts · {connected.length} connected / {mt5Accounts.length} saved
          </legend>
          <label className="manual-trade-check auto-trade-check">
            <input
              type="checkbox"
              checked={allConnected}
              disabled={!canPlace}
              onChange={(event) => setAllConnected(event.target.checked)}
            />
            Include every connected account on submit
          </label>
          <div className="manual-trade-default-volume">
            <label>
              Default lots
              <div className="manual-trade-volume-row">
                <select
                  value={volumePreset}
                  onChange={(event) => onVolumePresetChange(event.target.value)}
                  aria-label="Quick volume preset"
                  disabled={!canPlace}
                >
                  {VOLUME_LOT_PRESETS.map((preset) => (
                    <option key={preset} value={preset}>
                      {preset}
                    </option>
                  ))}
                  <option value={VOLUME_PRESET_CUSTOM}>Custom</option>
                </select>
                <input
                  value={defaultVolume}
                  onChange={(event) => onDefaultVolumeChange(event.target.value)}
                  inputMode="decimal"
                  placeholder="0.01"
                  disabled={!canPlace}
                  aria-label="Default volume in lots"
                />
              </div>
            </label>
            <button
              type="button"
              className="text-action"
              disabled={!canPlace}
              onClick={applyDefaultVolumeToAll}
            >
              Apply default to all rows
            </button>
          </div>
          {mt5Accounts.length === 0 ? (
            <p className="manual-trade-target-hint">No MT5 accounts saved yet.</p>
          ) : (
            <table className="watch-table manual-trade-volume-table" aria-label="Per-account volume">
              <thead>
                <tr>
                  {!allConnected ? <th>Inc.</th> : null}
                  <th>Account</th>
                  <th>Balance</th>
                  <th>Equity</th>
                  <th>Lots</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {mt5Accounts.map((account) => {
                  const isConnected = account.connectionStatus === 'CONNECTED';
                  const included = isConnected && (allConnected || Boolean(picked[account.id]));
                  return (
                    <tr key={account.id} data-included={included ? '1' : '0'}>
                      {!allConnected ? (
                        <td>
                          <input
                            type="checkbox"
                            checked={Boolean(picked[account.id])}
                            onChange={() => toggleAccount(account.id)}
                            disabled={!isConnected}
                            aria-label={`Include ${brokerAccountTitle(account)}`}
                          />
                        </td>
                      ) : null}
                      <td>{brokerAccountLabel(account)}</td>
                      <td title={account.freeMargin !== undefined ? `Free margin ${formatAccountMoney(account.freeMargin, account.currency)}` : undefined}>
                        {formatAccountMoney(account.balance, account.currency)}
                      </td>
                      <td>{formatAccountMoney(account.equity, account.currency)}</td>
                      <td>
                        <input
                          className="manual-trade-row-volume"
                          value={volumesByAccount[account.id] ?? defaultVolume}
                          onChange={(e) => setAccountVolume(account.id, e.target.value)}
                          inputMode="decimal"
                          disabled={!isConnected}
                          aria-label={`Lots for ${account.accountLogin}`}
                        />
                      </td>
                      <td>
                        <span className={`manual-trade-status-badge ${account.connectionStatus.toLowerCase()}`}>
                          {account.connectionStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {connected.length === 0 && mt5Accounts.length > 0 ? (
            <p className="manual-trade-target-hint">
              Connect terminals on <Link href="/brokers/accounts">Broker accounts</Link> to enable lots and orders.
            </p>
          ) : null}
          <p className="manual-trade-target-hint">
            One click will send to {targetIds.length} account{targetIds.length === 1 ? '' : 's'} with the lots above.
          </p>
        </fieldset>

        <ProfitProtectPicker
          selectedAccountCount={targetIds.length}
          busy={profitProtectBusy}
          statusMessage={profitProtectMsg}
          onApply={applyProfitProtect}
        />

        <div className="manual-trade-order-grid">
          <label>
            Symbol
            <SymbolInput
              value={symbol}
              onValueChange={setSymbol}
              maxLength={32}
              required
            />
          </label>
          <label>
            <span className="field-label-row">Order type<InfoTip k="mtOrderType" /></span>
            <select
              value={orderType}
              onChange={(event) => setOrderType(event.target.value as Mt5OrderTypeValue)}
            >
              {MT5_ORDER_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            {needsStopLimit ? 'Trigger price' : 'Entry price'}
            <input
              value={entryPrice}
              onChange={(event) => setEntryPrice(event.target.value)}
              inputMode="decimal"
              placeholder={needsPrice ? 'Required' : 'Market'}
              disabled={!needsPrice}
            />
          </label>
          <label>
            Stop loss (required)
            <input
              value={stopLoss}
              onChange={(event) => setStopLoss(event.target.value)}
              inputMode="decimal"
              required
              placeholder="Required"
            />
          </label>
          <label>
            Take profit (optional)
            <input value={takeProfit} onChange={(event) => setTakeProfit(event.target.value)} inputMode="decimal" />
          </label>
          {needsStopLimit ? (
            <label className="manual-trade-type-label">
              Stop-limit price
              <input
                value={stopLimitPrice}
                onChange={(event) => setStopLimitPrice(event.target.value)}
                inputMode="decimal"
                placeholder="Required"
              />
            </label>
          ) : null}
        </div>

        {error && (
          <p className="broker-alert" role="alert">
            <CircleAlert size={15} />
            {error}
          </p>
        )}

        <div className="manual-trade-actions">
          <button
            type="submit"
            className={`submit-button manual-trade-submit${
              orderType === 'MARKET_BUY' ? ' trade-buy' : orderType === 'MARKET_SELL' ? ' trade-sell' : ''
            }`}
            disabled={busy || !canPlace || targetIds.length === 0}
            onClick={(event) => void submitOrder(event)}
          >
            {busy ? <LoaderCircle size={15} className="spin" /> : <Send size={15} />}
            Place on all accounts
          </button>
        </div>
        <p className="manual-trade-target-hint">
          Uses <strong>{orderType.replace(/_/g, ' ')}</strong> · {targetIds.length} terminal
          {targetIds.length === 1 ? '' : 's'} · per-account lots above
        </p>

        {lastElapsedMs != null && outcomes.length > 0 ? (
          <p className="trade-success" role="status">
            {outcomes.filter((r) => r.ok).length} order{outcomes.filter((r) => r.ok).length === 1 ? '' : 's'} in{' '}
            {(lastElapsedMs / 1000).toFixed(2)}s (parallel MetaRPC)
          </p>
        ) : null}

        {outcomes.length > 0 ? (
          <ul className="manual-trade-results" aria-live="polite">
            {outcomes.map((row) => (
              <li key={row.accountId} className={row.ok ? 'manual-trade-result-ok' : 'manual-trade-result-fail'}>
                <strong>{row.label}</strong>
                <span>{row.detail}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </form>
    </section>
    {showOpenPositions ? <MultiTradePositions accountIds={targetIds} /> : null}
    <BrokerPendingHistory accountIds={targetIds} />
    </>
  );
}