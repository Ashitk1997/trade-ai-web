'use client';

import { useEffect, useState } from 'react';
import { LoaderCircle, Play, Settings2, Square } from 'lucide-react';
import { brokerAccountTitle } from '@/lib/broker-account-label';
import { fusionAgentApi } from '@/lib/fusion-agent-fetch';
import { timeframeLabel } from '@/lib/trading-timeframes';

type StrategyId = string;

type BrokerAccount = {
  id: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  connectionStatus: string;
};

type StrategyDefinition = { id: StrategyId; name: string };

type AutoTradeSession = {
  accountId: string;
  enabled?: boolean;
  telegramAlertsEnabled?: boolean;
  strategyId: StrategyId;
  symbol?: string;
  timeframe?: number;
  lastSignal?: string;
  lastError?: string;
};

function sessionRunning(row: AutoTradeSession | undefined) {
  if (!row) return false;
  return Boolean(row.enabled) || Boolean(row.telegramAlertsEnabled);
}

function strategyName(catalog: StrategyDefinition[], id: string) {
  return catalog.find((s) => s.id === id)?.name ?? id.replaceAll('_', ' ');
}

/** Lots by account id where Fusion AI Agent auto trade runs. It has its own settings, so the sessions do not show it. */
function useFusionLots() {
  const [lots, setLots] = useState<Record<string, number>>({});
  useEffect(() => {
    let left = false;
    const load = () => void fusionAgentApi.settings()
      .then((settings) => {
        const rows = settings.mt5AutoTradeEnabled ? settings.mt5AutoTradeAccounts ?? [] : [];
        if (!left) setLots(Object.fromEntries(rows.map((row) => [row.accountId, row.volume])));
      })
      .catch(() => undefined); // Only a badge: the page works without it.
    load();
    window.addEventListener('focus', load);
    return () => { left = true; window.removeEventListener('focus', load); };
  }, []);
  return lots;
}

export function AutoTradeAccountCards({
  accounts,
  catalog,
  sessions,
  selectedAccountId,
  busyAccountId,
  onSelect,
  onStart,
  onStop,
}: {
  accounts: BrokerAccount[];
  catalog: StrategyDefinition[];
  sessions: AutoTradeSession[];
  selectedAccountId: string;
  busyAccountId: string;
  onSelect: (accountId: string) => void;
  onStart: (accountId: string) => void;
  onStop: (accountId: string) => void;
}) {
  const fusionLots = useFusionLots();
  const connected = accounts.filter((a) => a.connectionStatus === 'CONNECTED');
  const runningCount = connected.filter((a) => sessionRunning(sessions.find((s) => s.accountId === a.id))).length;

  if (connected.length === 0) {
    return (
      <section className="section-panel auto-trade-accounts-strip">
        <span className="eyebrow">MULTI ACCOUNT</span>
        <h2>One strategy per account</h2>
        <p className="zone-copy">Connect MT5 terminals on Broker accounts — each can run its own strategy in parallel.</p>
      </section>
    );
  }

  return (
    <section className="section-panel auto-trade-accounts-strip">
      <header className="auto-trade-accounts-head">
        <div>
          <span className="eyebrow">MULTI ACCOUNT</span>
          <h2>One strategy per account</h2>
          <p className="zone-copy">
            <strong>{runningCount}</strong> / {connected.length} running · Setup selects account for detailed settings below
          </p>
        </div>
      </header>
      <div className="auto-trade-account-grid">
        {connected.map((acc) => {
          const row = sessions.find((s) => s.accountId === acc.id);
          const on = sessionRunning(row);
          const selected = selectedAccountId === acc.id;
          return (
            <article
              key={acc.id}
              className={`auto-trade-account-card${selected ? ' is-selected' : ''}${on ? ' is-running' : ''}`}
            >
              <button
                type="button"
                className="auto-trade-account-select"
                onClick={() => onSelect(acc.id)}
              >
                <div className="auto-trade-account-card-top">
                  <div className="auto-trade-account-card-identity">
                    <strong className="auto-trade-account-name">{brokerAccountTitle(acc)}</strong>
                    <span className="auto-trade-account-login">MT5 · {acc.accountLogin}</span>
                  </div>
                  <span className={`auto-trade-account-dot${on ? ' on' : ''}`} title={on ? 'Running' : 'Stopped'} />
                </div>
                <p className="auto-trade-account-meta">
                  {row ? (
                    <>
                      {on ? null : 'Stopped · last setup: '}
                      {on ? <strong>{strategyName(catalog, row.strategyId)}</strong> : strategyName(catalog, row.strategyId)}
                      {' · '}
                      {row.symbol ?? 'XAUUSD'}
                      {' · '}
                      {timeframeLabel(row.timeframe ?? 5)}
                    </>
                  ) : (
                    <>Not configured — Start uses <strong>GOLD SCALP</strong> · XAUUSD · M5</>
                  )}
                </p>
                {fusionLots[acc.id] ? (
                  <p className="auto-trade-account-signal">Fusion AI Agent auto trade on · {fusionLots[acc.id]} lot</p>
                ) : null}
                {row?.lastSignal && on ? (
                  <p className="auto-trade-account-signal">Signal: {row.lastSignal}</p>
                ) : null}
                {row?.lastError && on ? <p className="auto-trade-account-warn">{row.lastError}</p> : null}
              </button>
              <div className="auto-trade-account-card-actions">
                <button
                  type="button"
                  className="row-connect"
                  title="Edit strategy & risk below"
                  disabled={!!busyAccountId}
                  onClick={() => onSelect(acc.id)}
                >
                  <Settings2 size={13} /> Setup
                </button>
                {on ? (
                  <button
                    type="button"
                    className="submit-button compact-submit auto-trade-stop-btn"
                    disabled={!!busyAccountId}
                    onClick={() => onStop(acc.id)}
                  >
                    {busyAccountId === acc.id ? <LoaderCircle size={14} className="spin" /> : <Square size={14} />}
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    className="submit-button compact-submit"
                    disabled={!!busyAccountId}
                    onClick={() => onStart(acc.id)}
                  >
                    {busyAccountId === acc.id ? <LoaderCircle size={14} className="spin" /> : <Play size={14} />}
                    Start
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}