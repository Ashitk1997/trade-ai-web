'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CreditCard, Loader2, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { NexusAnimatedLogo } from './nexus-animated-logo';
import { payWithRazorpay } from '@/lib/razorpay-checkout';
import { GST_STATES, gstBuyerProblem, loadGstBuyer, saveGstBuyer, type GstBuyer, type PublicGst } from '@/lib/gst';
import styles from './checkout-flow.module.css';

type Plan = {
  id: string;
  kind?: 'plan' | 'addon';
  name: string;
  priceMonthlyInr: number;
  periodType?: 'market_days' | 'calendar_month';
  marketDaysInPeriod?: number;
  features: string[];
};

type PaymentMode = { activeGateway?: string; mode?: string; gst?: PublicGst };

type Phase =
  | { kind: 'loading' }
  | { kind: 'gst' }
  | { kind: 'paying' }
  | { kind: 'manual' }
  | { kind: 'done' }
  | { kind: 'cancelled' }
  | { kind: 'error'; message: string };

const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/**
 * Website checkout: loads the plan, opens Razorpay at once (or asks for the GST state first when GST
 * is on), and sends the customer to the dashboard when the API has verified the payment.
 */
export function CheckoutFlow({ planId }: { planId: string }) {
  const router = useRouter();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [mode, setMode] = useState<PaymentMode | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [gstBuyer, setGstBuyer] = useState<GstBuyer>({ stateCode: '', gstin: '' });
  const started = useRef(false);

  const pay = useCallback(
    async (target: Plan, payment: PaymentMode, buyer: GstBuyer | null) => {
      setPhase({ kind: 'paying' });
      try {
        const outcome = await payWithRazorpay(target.id, payment.gst?.enabled ? buyer : null);
        if (outcome.status === 'paid') {
          setPhase({ kind: 'done' });
          router.replace(`/?activated=${encodeURIComponent(target.name)}`);
          router.refresh();
          return;
        }
        setPhase(outcome.status === 'cancelled' ? { kind: 'cancelled' } : { kind: 'error', message: outcome.message });
      } catch (error) {
        setPhase({ kind: 'error', message: error instanceof Error ? error.message : 'Payment could not start.' });
      }
    },
    [router],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      try {
        const [modeRes, plansRes, addonsRes] = await Promise.all([
          fetch('/api/billing/payment-mode', { cache: 'no-store' }),
          fetch('/api/billing/plans', { cache: 'no-store' }),
          fetch('/api/billing/addons', { cache: 'no-store' }),
        ]);
        const payment = (modeRes.ok ? await modeRes.json() : {}) as PaymentMode;
        const rows = [
          ...((plansRes.ok ? await plansRes.json() : []) as Plan[]),
          ...((addonsRes.ok ? await addonsRes.json() : []) as Plan[]),
        ];
        const target = rows.find((p) => p.id === planId);
        setMode(payment);
        if (!target || !(target.priceMonthlyInr > 0)) {
          setPhase({ kind: 'error', message: 'This plan is not available right now. Please pick another plan.' });
          return;
        }
        setPlan(target);
        const gateway = payment.activeGateway ?? payment.mode ?? 'manual';
        if (gateway !== 'razorpay') {
          setPhase({ kind: 'manual' });
          return;
        }
        const buyer = loadGstBuyer();
        setGstBuyer(buyer);
        if (payment.gst?.enabled && gstBuyerProblem(buyer)) {
          setPhase({ kind: 'gst' });
          return;
        }
        await pay(target, payment, buyer);
      } catch {
        setPhase({ kind: 'error', message: 'Could not load the plan. Check your connection and try again.' });
      }
    })();
  }, [planId, pay]);

  const retry = () => {
    if (!plan || !mode) return;
    if (mode.gst?.enabled && gstBuyerProblem(gstBuyer)) {
      setPhase({ kind: 'gst' });
      return;
    }
    void pay(plan, mode, gstBuyer);
  };

  const gstProblem = mode?.gst?.enabled ? gstBuyerProblem(gstBuyer) : '';

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <Link href="/" className={styles.brand}>
          <NexusAnimatedLogo size={30} />
          <span>
            TRADE <b>NEXUS AI</b>
          </span>
        </Link>

        {plan ? (
          <div className={styles.summary}>
            <span className={styles.kicker}>{plan.kind === 'addon' ? 'ADD-ON' : 'YOUR PLAN'}</span>
            <h1>{plan.name}</h1>
            <p className={styles.price}>
              {rupees(plan.priceMonthlyInr)}
              <span>
                {' '}
                / {plan.periodType === 'market_days' ? `${plan.marketDaysInPeriod || 10} market days` : 'month'}
                {mode?.gst?.enabled ? ` + ${mode.gst.ratePercent}% GST` : ''}
              </span>
            </p>
          </div>
        ) : null}

        {phase.kind === 'loading' || phase.kind === 'paying' || phase.kind === 'done' ? (
          <div className={styles.status}>
            <Loader2 className={styles.spin} size={26} />
            <p>
              {phase.kind === 'loading'
                ? 'Preparing secure checkout…'
                : phase.kind === 'paying'
                  ? 'Complete the payment in the Razorpay window.'
                  : 'Payment verified. Opening your dashboard…'}
            </p>
          </div>
        ) : null}

        {phase.kind === 'gst' ? (
          <div className={styles.form}>
            <p className={styles.note}>Select your state to calculate GST. Add your GSTIN for a business invoice.</p>
            <label>
              Your state
              <select value={gstBuyer.stateCode} onChange={(e) => setGstBuyer({ ...gstBuyer, stateCode: e.target.value })}>
                <option value="">Select state</option>
                {GST_STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              GSTIN (optional)
              <input
                value={gstBuyer.gstin}
                maxLength={15}
                onChange={(e) => setGstBuyer({ ...gstBuyer, gstin: e.target.value.toUpperCase() })}
              />
            </label>
            {gstProblem ? <p className={styles.error}>{gstProblem}</p> : null}
            <button
              type="button"
              className={styles.primary}
              disabled={Boolean(gstProblem)}
              onClick={() => {
                saveGstBuyer(gstBuyer);
                if (plan && mode) void pay(plan, mode, gstBuyer);
              }}
            >
              <CreditCard size={17} /> Continue to payment
            </button>
          </div>
        ) : null}

        {phase.kind === 'cancelled' || phase.kind === 'error' ? (
          <div className={styles.status}>
            <XCircle size={28} className={styles.bad} />
            <p>{phase.kind === 'cancelled' ? 'Payment cancelled. No money was taken and your plan was not changed.' : phase.message}</p>
            <div className={styles.actions}>
              {plan ? (
                <button type="button" className={styles.primary} onClick={retry}>
                  <RefreshCw size={16} /> Try again
                </button>
              ) : null}
              <Link href="/#pricing" className={styles.ghost}>
                <ArrowLeft size={16} /> Back to plans
              </Link>
              <Link href="/" className={styles.link}>
                Continue to dashboard
              </Link>
            </div>
          </div>
        ) : null}

        {phase.kind === 'manual' ? (
          <div className={styles.status}>
            <p>Payments are currently taken by UPI with owner approval. Open Billing to see the QR for this plan.</p>
            <div className={styles.actions}>
              <Link href="/billing" className={styles.primary}>
                <CreditCard size={16} /> Pay in Billing
              </Link>
              <Link href="/" className={styles.link}>
                Continue to dashboard
              </Link>
            </div>
          </div>
        ) : null}

        <p className={styles.secure}>
          <ShieldCheck size={14} /> Secured by Razorpay · UPI, cards and netbanking · Plan activates after verification
        </p>
      </div>
    </main>
  );
}
