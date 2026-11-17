'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, WalletCards } from 'lucide-react';
import { OpenPositionsPanel, type OpenPositionsSnapshot, type PositionsGroupBy } from './open-positions-panel';

export function PositionsPage({
  onSummary,
}: {
  onSummary?: (summary: OpenPositionsSnapshot) => void;
}) {
  const [groupBy, setGroupBy] = useState<PositionsGroupBy>('account');

  return (
    <div className="positions-page-layout">
      <div className="positions-page-main">
        <section className="section-panel positions-group-toolbar">
          <span className="eyebrow">VIEW</span>
          <div className="positions-group-toggle" role="tablist" aria-label="Group positions">
            {(
              [
                { id: 'account' as const, label: 'By account' },
                { id: 'strategy' as const, label: 'By strategy' },
                { id: 'flat' as const, label: 'All rows' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={groupBy === opt.id}
                className={groupBy === opt.id ? 'connect-button active-connect' : 'connect-button'}
                onClick={() => setGroupBy(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>
        <OpenPositionsPanel
          pollMs={10_000}
          groupBy={groupBy}
          title="Open positions — all terminals"
          onSummary={(summary) => onSummary?.(summary)}
        />
      </div>
      <section className="section-panel positions-page-aside">
        <span className="eyebrow">TERMINALS</span>
        <h2>Manage execution</h2>
        <p className="zone-copy">
          Positions refresh from connected MT5 accounts via MetaRPC. Disconnect or add brokers from the accounts workspace.
        </p>
        <div className="positions-page-links">
          <Link className="submit-button compact-submit" href="/brokers/accounts">
            <WalletCards size={16} /> Broker accounts
          </Link>
          <Link className="connect-button" href="/auto-trade">
            Auto-trade <ArrowUpRight size={14} />
          </Link>
        </div>
      </section>
    </div>
  );
}