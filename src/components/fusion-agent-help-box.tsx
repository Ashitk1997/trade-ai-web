'use client';

import type { ReactNode } from 'react';

export function FusionAgentHelpBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <aside className="fusion-help-box section-panel">
      <h3 className="fusion-help-title">{title}</h3>
      <div className="fusion-help-body">{children}</div>
    </aside>
  );
}