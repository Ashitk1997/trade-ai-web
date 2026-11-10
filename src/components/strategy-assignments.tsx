'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { LoaderCircle, Plus } from 'lucide-react';

type BrokerAccount = {
  id: string;
  platform: 'MT4' | 'MT5';
  brokerName: string;
  accountLogin: string;
};

type LibraryVersion = {
  id: string;
  strategyKey: string;
  version: number;
  name: string;
  description: string;
  status: 'ACTIVE' | 'RETIRED';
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
  risk: { riskPercent: number; maxOpenPositions: number; maxDailyLoss: number };
  execution: { magicNumber: number };
};

type ApiResult<T> = T & { message?: string | string[] };

function errorMessage(message: string | string[] | undefined, fallback: string) {
  return Array.isArray(message) ? message.join(' ') : message ?? fallback;
}

export function StrategyAssignments() {
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [library, setLibrary] = useState<LibraryVersion[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [accountId, setAccountId] = useState('');
  const [strategyKey, setStrategyKey] = useState('GOLD_SCALP');
  const [strategyVersion, setStrategyVersion] = useState(1);
  const [symbols, setSymbols] = useState('XAUUSD');
  const [timeframes, setTimeframes] = useState('5');
  const [riskPercent, setRiskPercent] = useState('1');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [checkId, setCheckId] = useState('');
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');
  const [checkResult, setCheckResult] = useState('');

  const versions = useMemo(
    () => library.filter((item) => item.strategyKey === strategyKey && item.status === 'ACTIVE'),
    [library, strategyKey],
  );
  const strategies = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of library) {
      if (!seen.has(item.strategyKey)) seen.set(item.strategyKey, item.name);
    }
    return [...seen.entries()];
  }, [library]);

  async function load() {
    setError('');
    try {
      const [accountResponse, libraryResponse, assignmentResponse] = await Promise.all([
        fetch('/api/brokers/accounts', { cache: 'no-store' }),
        fetch('/api/strategies/library', { cache: 'no-store' }),
        fetch('/api/strategies/assignments', { cache: 'no-store' }),
      ]);
      const accountBody = await accountResponse.json() as ApiResult<BrokerAccount[]>;
      const libraryBody = await libraryResponse.json() as ApiResult<LibraryVersion[]>;
      const assignmentBody = await assignmentResponse.json() as ApiResult<Assignment[]>;
      if (!accountResponse.ok || !Array.isArray(accountBody)) {
        setError(errorMessage(accountBody.message, 'Could not load broker accounts.'));
        return;
      }
      if (!libraryResponse.ok || !Array.isArray(libraryBody)) {
        setError(errorMessage(libraryBody.message, 'Could not load the strategy library.'));
        return;
      }
      if (!assignmentResponse.ok || !Array.isArray(assignmentBody)) {
        setError(errorMessage(assignmentBody.message, 'Could not load strategy assignments.'));
        return;
      }
      setAccounts(accountBody);
      setLibrary(libraryBody);
      setAssignments(assignmentBody);
      setAccountId((current) => current || accountBody[0]?.id || '');
      const firstKey = libraryBody[0]?.strategyKey ?? 'GOLD_SCALP';
      setStrategyKey((current) => (libraryBody.some((item) => item.strategyKey === current) ? current : firstKey));
    } catch {
      setError('Could not reach the strategy API.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  useEffect(() => {
    const latest = versions.reduce((max, item) => Math.max(max, item.version), 0);
    if (latest > 0 && !versions.some((item) => item.version === strategyVersion)) {
      setStrategyVersion(latest);
    }
  }, [versions, strategyVersion]);

  async function createAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSaving(true);
    const parsedFrames = timeframes.split(',').map((value) => Number(value.trim())).filter((value) => Number.isInteger(value));
    const parsedSymbols = symbols.split(',').map((value) => value.trim()).filter(Boolean);
    const parsedRisk = Number(riskPercent);
    try {
      const response = await fetch('/api/strategies/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId,
          strategyKey,
          strategyVersion,
          enabled: false,
          symbols: parsedSymbols,
          timeframes: parsedFrames,
          tradingMode: 'PAPER_TRADING',
          risk: { riskPercent: parsedRisk },
        }),
      });
      const result = await response.json() as ApiResult<Assignment>;
      if (!response.ok) {
        setError(errorMessage(result.message, 'Could not assign this strategy.'));
        return;
      }
      setAssignments((current) => [result, ...current]);
    } catch {
      setError('Could not reach the strategy API.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleEnabled(assignment: Assignment) {
    setBusyId(assignment.id);
    setError('');
    try {
      const response = await fetch(`/api/strategies/assignments/${assignment.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !assignment.enabled }),
      });
      const result = await response.json() as ApiResult<Assignment>;
      if (!response.ok) {
        setError(errorMessage(result.message, 'Could not update this assignment.'));
        return;
      }
      setAssignments((current) => current.map((item) => (item.id === assignment.id ? result : item)));
    } catch {
      setError('Could not reach the strategy API.');
    } finally {
      setBusyId(null);
    }
  }

  async function checkRisk(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const selectedId = checkId || assignments[0]?.id;
    const assignment = assignments.find((item) => item.id === selectedId);
    if (!assignment) return;
    setSaving(true);
    setCheckResult('');
    setError('');
    try {
      const response = await fetch(`/api/strategies/assignments/${assignment.id}/risk-check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: assignment.symbols[0],
          direction: side,
          stopLoss: Number(stopLoss),
          takeProfit: Number(takeProfit),
          timeframe: assignment.timeframes[0],
        }),
      });
      const result = await response.json() as ApiResult<{ approved?: boolean; volume?: number; reasons?: string[]; orderSent?: boolean }>;
      if (!response.ok) {
        setError(errorMessage(result.message, 'Could not run the paper risk check.'));
        return;
      }
      if (result.approved) {
        setCheckResult(`Paper size ${result.volume} lots. No order was sent.`);
        return;
      }
      setCheckResult(result.reasons?.join(' ') || 'Paper risk check did not approve a size.');
    } catch {
      setError('Could not reach the strategy API.');
    } finally {
      setSaving(false);
    }
  }

  async function queuePaper() {
    const selectedId = checkId || assignments[0]?.id;
    const assignment = assignments.find((item) => item.id === selectedId);
    if (!assignment) return;
    setSaving(true);
    setCheckResult('');
    setError('');
    const stamp = crypto.randomUUID();
    try {
      const response = await fetch(`/api/strategies/assignments/${assignment.id}/executions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: assignment.symbols[0],
          direction: side,
          stopLoss: Number(stopLoss),
          takeProfit: Number(takeProfit),
          timeframe: assignment.timeframes[0],
          executionId: `exec-${stamp}`,
          signalId: `signal-${stamp}`,
        }),
      });
      const result = await response.json() as ApiResult<{
        state?: string;
        volume?: number;
        riskValidation?: { reasons?: string[] };
      }>;
      if (!response.ok) {
        setError(errorMessage(result.message, 'Could not queue the paper execution.'));
        return;
      }
      const reasons = result.riskValidation?.reasons?.join(' ');
      setCheckResult(result.state === 'filled'
        ? `Paper fill ${result.volume} lots recorded for this account. No broker order was sent.`
        : `Paper job ${result.state}. ${reasons || 'No broker order was sent.'}`);
    } catch {
      setError('Could not reach the strategy API.');
    } finally {
      setSaving(false);
    }
  }

  function accountLabel(id: string) {
    const account = accounts.find((item) => item.id === id);
    return account ? `${account.platform} ${account.accountLogin}` : id;
  }

  return (
    <section className="section-panel assignment-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">STRATEGY LIBRARY</span>
          <h2>Account assignments</h2>
        </div>
      </div>
      <p className="assignment-note">Each account keeps its own symbols, timeframe, risk, and magic number. New assignments stay in paper mode and do not start auto-trade.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? <div className="broker-empty"><LoaderCircle size={18} className="spin" /><span>Loading assignments...</span></div> : (
        <>
          <form className="broker-form" onSubmit={createAssignment}>
            <div className="broker-form-grid">
              <label>Account
                <select value={accountId} onChange={(event) => setAccountId(event.target.value)} required>
                  {accounts.length === 0 && <option value="">Add a broker account first</option>}
                  {accounts.map((account) => <option key={account.id} value={account.id}>{account.platform} · {account.accountLogin} · {account.brokerName}</option>)}
                </select>
              </label>
              <label>Strategy
                <select value={strategyKey} onChange={(event) => setStrategyKey(event.target.value)}>
                  {strategies.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                </select>
              </label>
              <label>Version
                <select value={strategyVersion} onChange={(event) => setStrategyVersion(Number(event.target.value))}>
                  {versions.map((item) => <option key={item.id} value={item.version}>v{item.version}</option>)}
                </select>
              </label>
              <label>Symbols<input value={symbols} onChange={(event) => setSymbols(event.target.value)} placeholder="XAUUSD, EURUSD" required /></label>
              <label>Timeframes (minutes)<input value={timeframes} onChange={(event) => setTimeframes(event.target.value)} placeholder="5, 15" required /></label>
              <label>Risk percent<input value={riskPercent} onChange={(event) => setRiskPercent(event.target.value)} inputMode="decimal" required /></label>
            </div>
            <button className="submit-button broker-submit assignment-save" type="submit" disabled={saving || !accountId}>
              {saving ? <LoaderCircle size={15} className="spin" /> : <Plus size={15} />}
              {saving ? 'Assigning...' : 'Assign strategy'}
            </button>
          </form>
          {assignments.length === 0 ? <div className="broker-empty"><strong>No assignments yet</strong><p>Assign one library version to an account. The same strategy can be assigned to other accounts with different settings.</p></div> : (
            <div className="broker-account-list">
              {assignments.map((assignment) => (
                <article className="broker-account-row" key={assignment.id}>
                  <span className="platform-mark">{assignment.strategyVersion}</span>
                  <div className="broker-account-details">
                    <strong>{assignment.strategyKey} · v{assignment.strategyVersion}</strong>
                    <span>{accountLabel(assignment.accountId)} · {assignment.symbols.join(', ')} · {assignment.timeframes.join(', ')}m</span>
                    <small>{assignment.tradingMode === 'LIVE' ? 'Live mode' : 'Paper'} · {assignment.enabled ? 'Enabled' : 'Disabled'} · Risk {assignment.risk.riskPercent}% · Magic {assignment.execution.magicNumber}</small>
                  </div>
                  <button type="button" className="row-connect" onClick={() => void toggleEnabled(assignment)} disabled={busyId === assignment.id}>
                    {assignment.enabled ? 'Disable' : 'Enable'}
                  </button>
                </article>
              ))}
            </div>
          )}
          {assignments.length > 0 && (
            <form className="broker-form assignment-check" onSubmit={checkRisk}>
              <div className="broker-form-grid">
                <label>Paper check
                  <select value={checkId || assignments[0]?.id} onChange={(event) => setCheckId(event.target.value)}>
                    {assignments.map((assignment) => (
                      <option key={assignment.id} value={assignment.id}>{assignment.strategyKey} · {assignment.symbols[0]} · {accountLabel(assignment.accountId)}</option>
                    ))}
                  </select>
                </label>
                <label>Side
                  <select value={side} onChange={(event) => setSide(event.target.value as 'BUY' | 'SELL')}>
                    <option value="BUY">Buy</option>
                    <option value="SELL">Sell</option>
                  </select>
                </label>
                <label>Stop loss<input value={stopLoss} onChange={(event) => setStopLoss(event.target.value)} inputMode="decimal" required /></label>
                <label>Take profit<input value={takeProfit} onChange={(event) => setTakeProfit(event.target.value)} inputMode="decimal" required /></label>
              </div>
              <button className="submit-button broker-submit assignment-save" type="submit" disabled={saving}>Check paper risk</button>
              <button className="submit-button broker-submit assignment-save" type="button" onClick={() => void queuePaper()} disabled={saving}>Queue paper fill</button>
              {checkResult && <p className="assignment-note">{checkResult}</p>}
            </form>
          )}
        </>
      )}
    </section>
  );
}
