'use client';

import { useState } from 'react';
import { CheckCircle2, LoaderCircle, Send, XCircle } from 'lucide-react';
import { indiaApi, type OrderTestResult } from '@/lib/india-auto-trade';
import { ConfirmActionDialog } from './confirm-action-dialog';

/** Sends one real order far below the market and cancels it, to see whether live orders reach the broker. */
export function IndiaOrderTest({ underlyings, brokerName, busy }: { underlyings: string[]; brokerName: string; busy: boolean }) {
  const [underlying, setUnderlying] = useState(underlyings[0] ?? 'NIFTY');
  const [optionType, setOptionType] = useState<'CE' | 'PE'>('CE');
  const [confirm, setConfirm] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<OrderTestResult | null>(null);
  const [error, setError] = useState('');

  async function run() {
    setConfirm(false);
    setRunning(true);
    setResult(null);
    setError('');
    try {
      setResult(await indiaApi<OrderTestResult>('account/test-order', 'POST', { underlying, optionType, confirm: true }));
    } catch (failure) {
      setError(`${failure instanceof Error ? failure.message : 'The test failed.'} If the order may have been sent, check the order book in ${brokerName}.`);
    } finally {
      setRunning(false);
    }
  }

  return (
    <>
      <p className="cs-config-hint">
        Checks whether orders reach {brokerName}. It sends one real buy order for 1 lot, about 15% below the market price so that it should not
        be filled, and cancels it within seconds. {brokerName} needs enough free funds for that lot. Works while the market is open.
      </p>
      <div className="cs-config-grid ia-form">
        <label>
          Index
          <select value={underlying} disabled={running} onChange={(event) => setUnderlying(event.target.value)}>
            {underlyings.map((one) => <option key={one} value={one}>{one}</option>)}
          </select>
        </label>
        <label>
          Option
          <select value={optionType} disabled={running} onChange={(event) => setOptionType(event.target.value as 'CE' | 'PE')}>
            <option value="CE">Call (CE)</option>
            <option value="PE">Put (PE)</option>
          </select>
        </label>
        <button type="button" className="submit-button compact-submit" disabled={busy || running} onClick={() => setConfirm(true)}>
          {running ? <LoaderCircle size={14} className="spin" /> : <Send size={14} />} {running ? 'Testing…' : 'Send test order'}
        </button>
      </div>
      <div aria-live="polite">
        {error ? <p className="ia-error">{error}</p> : null}
        {result ? (
          <>
            <p className={result.ok ? 'ia-test-ok' : 'ia-error'}>
              <strong>{result.ok ? `Orders reach ${brokerName}.` : result.attention ? `Check ${brokerName} now.` : 'The test stopped here:'}</strong>
            </p>
            <ul className="ia-test-steps">
              {result.steps.map((step) => (
                <li key={step.name} className={step.ok ? 'ia-test-ok' : 'ia-test-bad'}>
                  {step.ok ? <CheckCircle2 size={14} aria-label="Passed" /> : <XCircle size={14} aria-label="Failed" />}
                  <span><strong>{step.name}</strong> {step.detail}</span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
      <ConfirmActionDialog
        open={confirm}
        eyebrow="Real order"
        title={`Send a test order to ${brokerName}?`}
        subtitle={`One real buy order: 1 lot ${underlying} ${optionType}, at the money, about 15% below the market price. It is cancelled within seconds. If the price falls that far in that moment, the option is bought and you have to sell it in ${brokerName}.`}
        confirmLabel="Send test order"
        confirmIcon={<Send size={14} />}
        onCancel={() => setConfirm(false)}
        onConfirm={() => void run()}
      />
    </>
  );
}
