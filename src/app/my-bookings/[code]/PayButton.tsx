"use client";

import { useRouter } from "next/navigation";
import Script from "next/script";
import { useState } from "react";

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
  }
}

/** Opens Razorpay Checkout for an existing order, then verifies on the server. */
export function PayButton(props: { keyId: string; orderId: string; amount: number; name: string; guest: { name: string; email: string; contact: string } }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function pay() {
    if (!window.Razorpay) return;
    const rzp = new window.Razorpay({
      key: props.keyId,
      order_id: props.orderId,
      amount: props.amount * 100,
      currency: "INR",
      name: props.name,
      prefill: props.guest,
      theme: { color: "#e8731a" },
      handler: async (resp: RazorpayResponse) => {
        const r = await fetch("/api/payments/razorpay/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(resp) });
        if (r.ok) router.refresh();
        else setError("We could not verify the payment. If money was deducted, contact us with your booking code.");
      },
    });
    rzp.open();
  }

  return (
    <>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" onReady={() => setReady(true)} />
      <button type="button" className="btn-primary" disabled={!ready} onClick={pay}>Pay now</button>
      {error && <p className="mt-2 text-sm text-dusk">{error}</p>}
    </>
  );
}
