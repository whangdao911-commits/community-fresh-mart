import { generateMockPaymentRef } from '../lib/crypto';
import { nowIso } from '../lib/time';

export interface IPaymentProvider {
  createMockPayment(input: { orderNo: string; amountCents: number }): Promise<{
    paymentRef: string;
    paidAt: string;
  }>;
  createMockRefund(input: { orderNo: string; refundNo: string; amountCents: number }): Promise<{
    refundRef: string;
    refundedAt: string;
  }>;
}

export class MockPaymentProvider implements IPaymentProvider {
  async createMockPayment(input: { orderNo: string; amountCents: number }) {
    const paymentRef = generateMockPaymentRef();
    const paidAt = nowIso();
    console.log(
      JSON.stringify({
        event: 'mock_payment_completed',
        orderNo: input.orderNo,
        amountCents: input.amountCents,
        paymentRef,
      }),
    );
    return { paymentRef, paidAt };
  }

  async createMockRefund(input: { orderNo: string; refundNo: string; amountCents: number }) {
    const refundRef = `MOCKREF-${input.refundNo}`;
    const refundedAt = nowIso();
    console.log(
      JSON.stringify({
        event: 'mock_refund_completed',
        orderNo: input.orderNo,
        refundNo: input.refundNo,
        amountCents: input.amountCents,
        refundRef,
      }),
    );
    return { refundRef, refundedAt };
  }
}

export const paymentProvider: IPaymentProvider = new MockPaymentProvider();
