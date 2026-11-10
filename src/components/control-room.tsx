'use client';

import { useEffect, useMemo, useState } from 'react';
import { LoaderCircle } from 'lucide-react';

type Account = {
  id: string;
  platform: 'MT4' | 'MT5';
  brokerName: string;
  accountLogin: string;
  connectionStatus: string;
  lastCheckedAt?: string;
  lastConnectionError?: string;
  enabled?: boolean;
  tradingMode?: 'PAPER_TRADING' | 'LIVE';
  liveTradingEnabled?: boolean;
  tradingAllowed?: boolean;
  terminalId?: string;
  updatedAt?: string;
};

type Assignment = {
  id: string;
  accountId: string;
  strategyKey: string;
  strategyVersion: number;
  enabled: boolean;
  symbols: string[];
  timeframes: number[];
  tradingMode: 'PAPER_TRADING' | 'LIVE';
  liveTradingEnabled: boolean;
  risk: {
    riskPercent: number;
    maxOpenPositions: number;
    maxDailyTrades: number;
    maxDailyLoss: number;
    maxSymbolExposureLots: number;
    maxSpreadPoints: number;
    requireStopLoss: boolean;
    requireTakeProfit: boolean;
  };
  execution: { magicNumber: number };
  updatedAt?: string;
};

type ExecutionJob = {
  id: string;
  accountId: string;
  strategyId: string;
  strategyVersion: number;
  executionId: string;
  symbol: string;
  direction: 'BUY' | 'SELL';
  state: string;
  brokerOrderStatus: string;
  reconciliationStatus: string;
  volume?: number;
  magicNumber?: number;
  orderSent?: boolean;
  createdAt?: string;
};

type Focus = 'all' | 'terminals' | 'assignments';

const UNCONFIRMED = new Set(['pending', 'sent', 'acknowledged', 'unknown']);

function stamp(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
}

function tone(status: string) {
  if (['CONNECTED', 'filled', 'reconciled', 'NOT_REQUIRED', 'RECONCILED', 'NOT_SENT'].includes(status)) return 'ok';
  if (['DEGRADED', 'CONNECTING', 'unknown', 'pending', 'sent', 'acknowledged', 'PENDING', 'UNKNOWN'].includes(status)) return 'warn';
  if (['DISCONNECTED', 'rejected', 'failed', 'REJECTED'].includes(status)) return 'bad';
  return '';
}

export function ControlRoom({ focus = 'all' }: { focus?: Focus }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [jobs, setJobs] = useState<ExecutionJob[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const showMatrix = focus === 'all' || focus === 'assignments';
  const showRisk = focus === 'all' || focus === 'assignments';
  const showExecutions = focus === 'all' || focus === 'terminals';
  const showTerminals = focus === 'all' || focus === 'terminals';
  const showAudit = focus === 'all';

  async function load() {
    setError('');
    try {
      const requests: Promise<Response>[] = [];
      if (showMatrix || showRisk || showTerminals || showAudit) requests.push(fetch('/api/brokers/accounts', { cache: 'no-store' }));
      else requests.push(Promise.resolve(new Response('[]')));
      if (showMatrix || showRisk || showAudit) requests.push(fetch('/api/strategies/assignments', { cache: 'no-store' }));
      else requests.push(Promise.resolve(new Response('[]')));
      if (showExecutions || showAudit) requests.push(fetch('/api/executions', { cache: 'no-store' }));
      else requests.push(Promise.resolve(new Response('[]')));
      const [accountResponse, assignmentResponse, executionResponse] = await Promise.all(requests);
      const accountPayload = await accountResponse.json().catch(() => null);
      const assignmentPayload = await assignmentResponse.json().catch(() => null);
      const executionPayload = await executionResponse.json().catch(() => null);
      if (!accountResponse.ok || !assignmentResponse.ok || !executionResponse.ok) {
        const message = accountPayload?.message || assignmentPayload?.message || executionPayload?.message;
        setError(Array.isArray(message) ? message.join(' ') : message || 'Could not load the control room.');
        return;
      }
      setAccounts(Array.isArray(accountPayload) ? accountPayload : []);
      setAssignments(Array.isArray(assignmentPayload) ? assignmentPayload : []);
      setJobs(Array.isArray(executionPayload) ? executionPayload : []);
    } catch {
      setError('Could not reach the trading API.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [focus]);

  const accountLabel = useMemo(() => {
    const labels = new Map<string, string>();
    for (const account of accounts) labels.set(account.id, `${account.platform} ${account.accountLogin}`);
    return labels;
  }, [accounts]);

  const audit = useMemo(() => {
    const rows: Array<{ at: number; label: string; detail: string }> = [];
    for (const account of accounts) {
      rows.push({
        at: new Date(account.updatedAt ?? account.lastCheckedAt ?? 0).getTime() || 0,
        label: stamp(account.updatedAt ?? account.lastCheckedAt),
        detail: `${account.platform} ${account.accountLogin} is ${account.connectionStatus}. Mode ${account.tradingMode === 'LIVE' ? 'live' : 'paper'}.`,
      });
    }
    for (const assignment of assignments) {
      rows.push({
        at: new Date(assignment.updatedAt ?? 0).getTime() || 0,
        label: stamp(assignment.updatedAt),
        detail: `${assignment.strategyKey} v${assignment.strategyVersion} on ${accountLabel.get(assignment.accountId) ?? assignment.accountId} is ${assignment.enabled ? 'enabled' : 'disabled'}. Risk ${assignment.risk.riskPercent}%.`,
      });
    }
    for (const job of jobs) {
      rows.push({
        at: new Date(job.createdAt ?? 0).getTime() || 0,
        label: stamp(job.createdAt),
        detail: `${job.symbol} ${job.direction} ${job.state}. Broker ${job.brokerOrderStatus}. Reconciliation ${job.reconciliationStatus}. No order was sent.`,
      });
    }
    return rows.sort((left, right) => right.at - left.at).slice(0, 30);
  }, [accounts, assignments, jobs, accountLabel]);

  async function reconcile(jobId: string) {
    setBusyId(jobId);
    setError('');
    try {
      const response = await fetch(`/api/executions/${jobId}/reconcile`, { method: 'POST' });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const message = payload?.message;
        setError(Array.isArray(message) ? message.join(' ') : message || 'Could not reconcile that execution.');
        return;
      }
      await load();
    } catch {
      setError('Could not reach the trading API.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="control-room">
      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? <div className="broker-empty"><LoaderCircle size={18} className="spin" /><span>Loading control room...</span></div> : (
        <>
          {showMatrix && (
            <section className="section-panel">
              <div className="panel-heading"><div><span className="eyebrow">ASSIGNMENT MATRIX</span><h2>Strategies on each account</h2></div></div>
              {assignments.length === 0 ? <div className="broker-empty"><strong>No assignments yet</strong><p>Assign a strategy from the Strategies page. Each account keeps its own copy.</p></div> : (
                <div className="control-scroll">
                  <table className="control-table">
                    <thead><tr><th>Account</th><th>Strategy</th><th>Symbols</th><th>Mode</th><th>Enabled</th><th>Magic</th></tr></thead>
                    <tbody>
                      {assignments.map((assignment) => (
                        <tr key={assignment.id}>
                          <td>{accountLabel.get(assignment.accountId) ?? assignment.accountId}</td>
                          <td>{assignment.strategyKey} v{assignment.strategyVersion}</td>
                          <td>{assignment.symbols.join(', ')} · {assignment.timeframes.join(', ')}m</td>
                          <td>{assignment.tradingMode === 'LIVE' ? 'Live' : 'Paper'}</td>
                          <td>{assignment.enabled ? 'Yes' : 'No'}</td>
                          <td>{assignment.execution.magicNumber}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {showRisk && (
            <section className="section-panel">
              <div className="panel-heading"><div><span className="eyebrow">RISK SETTINGS</span><h2>Limits stored on each assignment</h2></div></div>
              <p className="assignment-note">These limits are used by the paper risk check. They do not send an order.</p>
              {assignments.length === 0 ? <div className="broker-empty"><strong>No risk settings yet</strong><p>Risk limits appear here after a strategy is assigned.</p></div> : (
                <div className="control-scroll">
                  <table className="control-table">
                    <thead><tr><th>Assignment</th><th>Risk</th><th>Open</th><th>Daily trades</th><th>Daily loss</th><th>Exposure</th><th>Spread</th><th>SL / TP</th></tr></thead>
                    <tbody>
                      {assignments.map((assignment) => (
                        <tr key={assignment.id}>
                          <td>{assignment.strategyKey} · {accountLabel.get(assignment.accountId) ?? assignment.accountId}</td>
                          <td>{assignment.risk.riskPercent}%</td>
                          <td>{assignment.risk.maxOpenPositions}</td>
                          <td>{assignment.risk.maxDailyTrades}</td>
                          <td>{assignment.risk.maxDailyLoss}</td>
                          <td>{assignment.risk.maxSymbolExposureLots}</td>
                          <td>{assignment.risk.maxSpreadPoints}</td>
                          <td>{assignment.risk.requireStopLoss ? 'SL' : '—'} / {assignment.risk.requireTakeProfit ? 'TP' : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {showExecutions && (
            <section className="section-panel">
              <div className="panel-heading"><div><span className="eyebrow">EXECUTION MONITOR</span><h2>Paper jobs for this workspace</h2></div></div>
              <p className="assignment-note">An unconfirmed attempt can be reconciled from broker positions and history. Reconciliation does not send a new order.</p>
              {jobs.length === 0 ? <div className="broker-empty"><strong>No executions yet</strong><p>Queue a paper fill from Strategies. The job stays on that account.</p></div> : (
                <div className="control-scroll">
                  <table className="control-table">
                    <thead><tr><th>When</th><th>Account</th><th>Order</th><th>State</th><th>Broker</th><th>Reconcile</th><th></th></tr></thead>
                    <tbody>
                      {jobs.map((job) => (
                        <tr key={job.id}>
                          <td>{stamp(job.createdAt)}</td>
                          <td>{accountLabel.get(job.accountId) ?? job.accountId}</td>
                          <td>{job.symbol} {job.direction}{job.volume !== undefined ? ` · ${job.volume}` : ''}</td>
                          <td><span className={`control-status ${tone(job.state)}`}>{job.state}</span></td>
                          <td><span className={`control-status ${tone(job.brokerOrderStatus)}`}>{job.brokerOrderStatus}</span></td>
                          <td><span className={`control-status ${tone(job.reconciliationStatus)}`}>{job.reconciliationStatus}</span></td>
                          <td>
                            {UNCONFIRMED.has(job.state) && (
                              <button className="row-connect" type="button" disabled={busyId === job.id} onClick={() => void reconcile(job.id)}>
                                {busyId === job.id ? 'Checking' : 'Reconcile'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {showTerminals && (
            <section className="section-panel">
              <div className="panel-heading"><div><span className="eyebrow">TERMINAL MONITOR</span><h2>MetaTrader sessions</h2></div></div>
              {accounts.length === 0 ? <div className="broker-empty"><strong>No broker accounts yet</strong><p>Add an account to see its platform, connection, and paper mode.</p></div> : (
                <div className="control-scroll">
                  <table className="control-table">
                    <thead><tr><th>Account</th><th>Status</th><th>Session</th><th>Mode</th><th>Checked</th><th>Note</th></tr></thead>
                    <tbody>
                      {accounts.map((account) => (
                        <tr key={account.id}>
                          <td>{account.platform} {account.accountLogin}<br /><span className="assignment-note">{account.brokerName}</span></td>
                          <td><span className={`control-status ${tone(account.connectionStatus)}`}>{account.connectionStatus}</span></td>
                          <td>{account.terminalId ? 'Open' : 'None'}</td>
                          <td>{account.tradingMode === 'LIVE' ? 'Live' : 'Paper'} · {account.enabled === false ? 'Disabled' : 'Enabled'}</td>
                          <td>{stamp(account.lastCheckedAt)}</td>
                          <td>{account.lastConnectionError || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {showAudit && (
            <section className="section-panel">
              <div className="panel-heading"><div><span className="eyebrow">AUDIT LOG</span><h2>Recent account, assignment, and execution activity</h2></div></div>
              {audit.length === 0 ? <div className="broker-empty"><strong>No activity yet</strong><p>Account changes, assignments, and paper jobs will be listed here.</p></div> : (
                <ul className="control-audit">
                  {audit.map((row, index) => (
                    <li key={`${row.label}-${index}`}><time>{row.label}</time><span>{row.detail}</span></li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
