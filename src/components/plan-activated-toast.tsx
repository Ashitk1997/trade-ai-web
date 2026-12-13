'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';

/** Shown on the dashboard right after a successful plan payment (/?activated=<plan name>). */
export function PlanActivatedToast({ planName }: { planName: string }) {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    // Drop ?activated from the address so a refresh does not show it again.
    window.history.replaceState(null, '', window.location.pathname + window.location.hash);
    const timer = window.setTimeout(() => setOpen(false), 9000);
    return () => window.clearTimeout(timer);
  }, []);

  if (!open) return null;
  return (
    <div className="plan-activated-toast" role="status">
      <CheckCircle2 size={20} />
      <div>
        <b>{planName} is active</b>
        <span>Payment received. Your invoice is in Billing. Happy trading!</span>
      </div>
      <button type="button" onClick={() => setOpen(false)} aria-label="Close">
        <X size={16} />
      </button>
    </div>
  );
}
