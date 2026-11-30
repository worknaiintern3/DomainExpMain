import {
  type BillingPlan,
  type BillingSubscriptionItem,
  type RazorpayOrderResponse,
  emitBillingUpdated,
  verifyRazorpayPayment,
} from '@/api/billing';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: any) => void) => void;
    };
  }
}

let razorpayScriptPromise: Promise<void> | null = null;

export function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay checkout requires a browser environment.'));
  }
  if (typeof window.Razorpay === 'function') {
    return Promise.resolve();
  }
  if (razorpayScriptPromise) {
    return razorpayScriptPromise;
  }

  razorpayScriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      razorpayScriptPromise = null;
      reject(new Error('Failed to load Razorpay Checkout script.'));
    };
    document.head.appendChild(script);
  });

  return razorpayScriptPromise;
}

export interface RazorpayCheckoutResult {
  paid: boolean;
  cancelled?: boolean;
  message: string;
  subscription?: BillingSubscriptionItem;
  plan?: BillingPlan;
}

export async function launchWebRazorpayCheckout(
  order: RazorpayOrderResponse,
): Promise<RazorpayCheckoutResult> {
  await loadRazorpayCheckoutScript();
  const RazorpayCtor = window.Razorpay;
  if (!RazorpayCtor) {
    throw new Error('Razorpay Checkout is unavailable in this browser.');
  }

  const cycleLabel =
    order.billingCycle === 'one_time'
      ? 'Lifetime'
      : order.billingCycle === 'yearly'
        ? 'Yearly'
        : 'Monthly';

  return new Promise<RazorpayCheckoutResult>((resolve, reject) => {
    let settled = false;

    const rzp = new RazorpayCtor({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      name: 'DomainExpert',
      description: `${order.planName} Plan (${cycleLabel})`,
      order_id: order.orderId,
      prefill: order.prefill,
      theme: { color: '#2563EB' },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        if (settled) return;
        settled = true;
        try {
          const verified = await verifyRazorpayPayment(response);
          emitBillingUpdated();
          resolve({
            paid: true,
            message: verified.message || `Activated ${order.planName} plan.`,
            subscription: verified.subscription,
            plan: verified.plan,
          });
        } catch (err: any) {
          reject(
            new Error(
              err?.detail || err?.message || 'Razorpay payment verification failed.',
            ),
          );
        }
      },
      modal: {
        ondismiss: () => {
          if (settled) return;
          settled = true;
          resolve({
            paid: false,
            cancelled: true,
            message: 'Payment checkout was cancelled.',
          });
        },
      },
    });

    rzp.on('payment.failed', (failure: any) => {
      if (settled) return;
      settled = true;
      reject(
        new Error(
          failure?.error?.description ||
            failure?.error?.reason ||
            'Razorpay payment failed.',
        ),
      );
    });

    rzp.open();
  });
}

