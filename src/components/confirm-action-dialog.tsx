'use client';

import type { ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';

export function ConfirmActionDialog({
  open,
  busy,
  eyebrow,
  title,
  subtitle,
  confirmLabel,
  cancelLabel = 'Cancel',
  onCancel,
  onConfirm,
  confirmIcon,
}: {
  open: boolean;
  busy?: boolean;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  confirmLabel: string;
  cancelLabel?: string;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
  confirmIcon?: ReactNode;
}) {
  if (!open) return null;

  return (
    <div
      className="confirm-overlay"
      role="dialog"
      aria-modal="true"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div className="confirm-dialog confirm-dialog-premium" onClick={(e) => e.stopPropagation()}>
        <header className="confirm-dialog-head">
          {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
          <h2 style={{ margin: eyebrow ? '8px 0 0' : 0 }}>{title}</h2>
          {subtitle ? <p className="confirm-dialog-subtitle">{subtitle}</p> : null}
        </header>
        <div className="confirm-dialog-actions">
          <button type="button" className="confirm-btn-secondary" disabled={busy} onClick={onCancel}>
            {cancelLabel}
          </button>
          <button type="button" className="confirm-btn-danger" disabled={busy} onClick={() => void onConfirm()}>
            {busy ? <LoaderCircle size={16} className="spin" /> : confirmIcon}
            <span>{busy ? 'Working…' : confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}