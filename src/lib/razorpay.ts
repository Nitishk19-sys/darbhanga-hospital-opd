import crypto from 'node:crypto';
import Razorpay from 'razorpay';

export interface RazorpayConfigStatus {
  isLiveConfigured: boolean;
  keyId: string;
  isTestSimulatorMode: boolean;
}

export function getRazorpayKeySecret(): string {
  if (process.env.RAZORPAY_KEY_SECRET) {
    return process.env.RAZORPAY_KEY_SECRET;
  }
  if (process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_BACKEND_MODE === 'supabase') {
    throw new Error('RAZORPAY_KEY_SECRET is required in production mode');
  }
  return process.env.RAZORPAY_TEST_SECRET || 'dbh_local_rzp_hmac_verification_key_846004';
}

export function getRazorpayConfigStatus(): RazorpayConfigStatus {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '';
  const secret = process.env.RAZORPAY_KEY_SECRET || '';
  const isLiveConfigured = Boolean(
    keyId &&
      secret &&
      !keyId.includes('xxxxxxxx') &&
      !keyId.includes('placeholder') &&
      !secret.includes('placeholder')
  );

  return {
    isLiveConfigured,
    keyId: isLiveConfigured ? keyId : 'rzp_test_darbhanga_opd',
    isTestSimulatorMode: !isLiveConfigured,
  };
}

export interface CreateOrderResult {
  orderId: string;
  amountPaise: number;
  currency: 'INR';
  keyId: string;
  isTestSimulatorMode: boolean;
}

export async function createRazorpayOrder(params: {
  amountInr: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<CreateOrderResult> {
  const amountPaise = Math.round(params.amountInr * 100);
  const config = getRazorpayConfigStatus();

  if (config.isLiveConfigured) {
    const instance = new Razorpay({
      key_id: config.keyId,
      key_secret: getRazorpayKeySecret(),
    });
    const order = await instance.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: params.receipt.slice(0, 40),
      notes: params.notes,
    });
    return {
      orderId: order.id,
      amountPaise: Number(order.amount),
      currency: 'INR',
      keyId: config.keyId,
      isTestSimulatorMode: false,
    };
  }

  // Non-production / local sandbox mode: issues a deterministic test order ID
  // while still enforcing full HMAC-SHA256 signature verification on /api/payments/verify
  const suffix = crypto.randomBytes(6).toString('hex');
  return {
    orderId: `order_dbh_${suffix}`,
    amountPaise,
    currency: 'INR',
    keyId: config.keyId,
    isTestSimulatorMode: true,
  };
}

export function computeRazorpaySignature(
  orderId: string,
  paymentId: string,
  secret = getRazorpayKeySecret()
): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

export function verifyRazorpaySignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  secret?: string;
}): boolean {
  if (!params.orderId || !params.paymentId || !params.signature) {
    return false;
  }

  const expectedHex = computeRazorpaySignature(
    params.orderId,
    params.paymentId,
    params.secret || getRazorpayKeySecret()
  );

  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const actualBuf = Buffer.from(params.signature.trim(), 'utf8');

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}
