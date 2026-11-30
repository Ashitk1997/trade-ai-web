'use client';

import { useCallback, useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { ManualTrade } from './manual-trade';
import { PlanUsageBanner } from './plan-usage-banner';

type BrokerAccount = {
  id: string;
  platform: 'MT4' | 'MT5';
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  connectionStatus: 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'DEGRADED' | 'UNKNOWN';
  balance?: number;
  equity?: number;
  freeMargin?: number;
  currency?: string;
};

export function MultiTradePage() {
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const response = await fetch('/api/brokers/accounts', { cache: 'no-store' });
      const payload = (await response.json()) as BrokerAccount[] & { message?: string | string[] };
      if (!response.ok) {
        const msg = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message;
        setError(msg ?? 'Could not load accounts.');
        return;
      }
      setAccounts(Array.isArray(payload) ? payload : []);
    } catch {
      setError('Could not reach the broker API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 20_000);
    return () => clearInterval(timer);
  }, [load]);

  return (
    <>
      <PlanUsageBanner />
      {loading ? (
        <div className="broker-empty">
          <LoaderCircle size={18} className="spin" />
          <span>Loading accounts…</span>
        </div>
      ) : error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : (
        <ManualTrade
          accounts={accounts}
          showOpenPositions
          onRefreshAccounts={() => void load()}
          accountsRefreshing={loading}
        />
      )}
    </>
  );
}