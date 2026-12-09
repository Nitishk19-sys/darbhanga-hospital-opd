import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { jsonErrorResponse } from '@/lib/db/errors';
import { computeRazorpaySignature, getRazorpayConfigStatus } from '@/lib/razorpay';

const testCheckoutSchema = z.object({
  razorpay_order_id: z.string().min(6),
});

/**
 * Generates a server-signed simulated Razorpay callback ONLY when live Razorpay credentials
 * are not configured. Never available when live Razorpay keys are active.
 */
export async function POST(request: Request) {
  try {
    const cfg = getRazorpayConfigStatus();
    if (!cfg.isTestSimulatorMode) {
      return NextResponse.json(
        { error: 'Test simulator endpoint is disabled in live Razorpay mode.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { razorpay_order_id } = testCheckoutSchema.parse(body);

    const paymentId = `pay_dbh_${crypto.randomBytes(6).toString('hex')}`;
    const signature = computeRazorpaySignature(razorpay_order_id, paymentId);

    return NextResponse.json({
      razorpay_order_id,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature,
    });
  } catch (err) {
    return jsonErrorResponse(err);
  }
}
