'use client';

import type { ReactNode } from 'react';

export function SuitePageStrip({
  title,
  subtitle,
  actions,
  compact,
}: {
  title: string;
  subtitle: string;
  actions?: ReactNode;
  compact?: boolean;
}) {
  return (
    <header className={`suite-page-strip${compact ? ' suite-page-strip-compact' : ''}`}>
      <div>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      {actions ? <div className="suite-page-strip-actions">{actions}</div> : null}
    </header>
  );
}