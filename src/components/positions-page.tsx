'use client';

import { useState } from 'react';
import { POSITIONS_POLL_MS } from '@/lib/positions-poll';
import { BrokerPendingHistory } from './broker-pending-history';
import { OpenPositionsPanel, type OpenPositionsSnapshot, type PositionsGroupBy } from './open-positions-panel';

export function PositionsPage({
  onSummary,
}: {
  onSummary?: (summary: OpenPositionsSnapshot) => void;
}) {
  const [groupBy, setGroupBy] = useState<PositionsGroupBy>('account');

  return (
    <div className="positions-page-layout positions-page-full">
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
      <section className="section-panel open-positions-page-panel">
        <OpenPositionsPanel
          pollMs={POSITIONS_POLL_MS}
          groupBy={groupBy}
          wideTable
          title="Open positions — all terminals"
          onSummary={(summary) => onSummary?.(summary)}
        />
      </section>
      <BrokerPendingHistory accountIds={[]} showTradeHistory={false} />
    </div>
  );
}