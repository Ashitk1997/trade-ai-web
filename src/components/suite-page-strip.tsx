'use client';

import type { ReactNode } from 'react';

export function SuitePageStrip({
  title,
  subtitle,
  actions,
  compact,
  oneLine,
}: {
  title: string;
  subtitle: string;
  actions?: ReactNode;
  compact?: boolean;
  oneLine?: boolean;
}) {
  return (
    <header
      className={`suite-page-strip${compact ? ' suite-page-strip-compact' : ''}${oneLine ? ' suite-page-strip-one-line' : ''}`}
    >
      {oneLine ? (
        <h2 className="suite-title-one-line">
          {title}
          <span className="suite-title-sep" aria-hidden>
            ·
          </span>
          <span className="suite-subtitle-inline">{subtitle}</span>
        </h2>
      ) : (
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
      )}
      {actions ? <div className="suite-page-strip-actions">{actions}</div> : null}
    </header>
  );
}