import { describe, expect, it } from 'vitest';
import { computeRazorpaySignature, verifyRazorpaySignature } from '@/lib/razorpay';

describe('Razorpay Server HMAC-SHA256 Security', () => {
  const testSecret = 'test_razorpay_secret_key_darbhanga';

  it('accepts valid HMAC-SHA256 signatures', () => {
    const orderId = 'order_dbh_abc123';
    const paymentId = 'pay_dbh_xyz789';
    const signature = computeRazorpaySignature(orderId, paymentId, testSecret);

    expect(
      verifyRazorpaySignature({
        orderId,
        paymentId,
        signature,
        secret: testSecret,
      })
    ).toBe(true);
  });

  it('rejects tampered payment IDs or forged signatures', () => {
    const orderId = 'order_dbh_abc123';
    const paymentId = 'pay_dbh_xyz789';
    const signature = computeRazorpaySignature(orderId, paymentId, testSecret);

    expect(
      verifyRazorpaySignature({
        orderId,
        paymentId: 'pay_dbh_tampered',
        signature,
        secret: testSecret,
      })
    ).toBe(false);

    expect(
      verifyRazorpaySignature({
        orderId,
        paymentId,
        signature: '0'.repeat(64),
        secret: testSecret,
      })
    ).toBe(false);
  });
});
