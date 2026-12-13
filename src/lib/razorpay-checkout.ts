'use client';

import { gstBuyerBody, type GstBuyer } from './gst';

const CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

/** What POST /api/billing/razorpay/order returns. key_id is public; the secret stays on the API. */
export type RazorpayOrder = {
  order_id: string;
  amount: number;
  currency: string;
  key_id: string;
  planId: string;
  planName: string;
  kind: 'plan' | 'addon';
  amountInr: number;
  tax?: { ratePercent: number; totalTaxInr: number } | null;
  email: string;
};

export type RazorpaySuccess = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

export type RazorpayOutcome =
  | { status: 'paid'; message: string }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string };

type RazorpayInstance = {
  open: () => void;
  on: (event: 'payment.failed', cb: (response: { error?: { description?: string; reason?: string } }) => void) => void;
};
type RazorpayCtor = new (options: Record<string, unknown>) => RazorpayInstance;

let scriptPromise: Promise<RazorpayCtor> | null = null;

function loadCheckoutScript(): Promise<RazorpayCtor> {
  const existing = (window as unknown as { Razorpay?: RazorpayCtor }).Razorpay;
  if (existing) return Promise.resolve(existing);
  if (!scriptPromise) {
    scriptPromise = new Promise<RazorpayCtor>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = CHECKOUT_SRC;
      script.async = true;
      script.onload = () => {
        const ctor = (window as unknown as { Razorpay?: RazorpayCtor }).Razorpay;
        if (ctor) resolve(ctor);
        else reject(new Error('Razorpay checkout did not load.'));
      };
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error('Could not load Razorpay checkout. Check your connection or ad blocker.'));
      };
      document.body.appendChild(script);
    });
  }
  return scriptPromise;
}

async function readMessage(response: Response, fallback: string) {
  const payload = (await response.json().catch(() => ({}))) as { message?: string | string[] };
  const message = Array.isArray(payload.message) ? payload.message.join(', ') : payload.message;
  return message || fallback;
}

/**
 * Creates an order on the API, opens the Razorpay modal and sends the three ids to the API for
 * signature verification. The plan is active only when this resolves with status 'paid'.
 */
export async function payWithRazorpay(planId: string, buyer?: GstBuyer | null): Promise<RazorpayOutcome> {
  const RazorpayCheckout = await loadCheckoutScript();

  const orderRes = await fetch('/api/billing/razorpay/order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ planId, ...gstBuyerBody(buyer) }),
  });
  if (!orderRes.ok) {
    return { status: 'failed', message: await readMessage(orderRes, 'Could not start the payment.') };
  }
  const order = (await orderRes.json()) as RazorpayOrder;

  return new Promise<RazorpayOutcome>((resolve) => {
    let settled = false;
    let lastFailure = '';
    const finish = (outcome: RazorpayOutcome) => {
      if (!settled) {
        settled = true;
        resolve(outcome);
      }
    };

    const checkout = new RazorpayCheckout({
      key: order.key_id,
      amount: order.amount,
      currency: order.currency,
      order_id: order.order_id,
      name: 'Trade Nexus AI',
      description: `${order.planName} (${order.kind === 'addon' ? 'add-on' : 'plan'})${
        order.tax ? ` incl. ${order.tax.ratePercent}% GST` : ''
      }`,
      prefill: order.email.includes('@') ? { email: order.email } : { contact: order.email },
      theme: { color: '#2563eb' },
      handler: async (response: RazorpaySuccess) => {
        try {
          const verifyRes = await fetch('/api/billing/razorpay/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });
          if (!verifyRes.ok) {
            finish({
              status: 'failed',
              message: await readMessage(
                verifyRes,
                `Payment received but verification failed. Keep this payment id for support: ${response.razorpay_payment_id}`,
              ),
            });
            return;
          }
          finish({ status: 'paid', message: `${order.planName} is now active.` });
        } catch {
          finish({
            status: 'failed',
            message: `Payment received but we could not confirm it. Refresh in a minute; payment id: ${response.razorpay_payment_id}`,
          });
        }
      },
      modal: {
        // Fires when the customer closes the modal without paying.
        ondismiss: () => finish(lastFailure ? { status: 'failed', message: lastFailure } : { status: 'cancelled' }),
      },
    });

    checkout.on('payment.failed', (response) => {
      // Razorpay keeps the modal open so the customer can retry; report the reason only if they give up.
      lastFailure = response.error?.description || response.error?.reason || 'Payment failed.';
    });

    checkout.open();
  });
}
