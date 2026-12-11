export interface ISmsProvider {
  sendVerificationCode(phone: string, code: string): Promise<{ mocked: true; previewCode: string }>;
  sendOrderNotification(phone: string, message: string): Promise<{ mocked: true }>;
}

export class MockSmsProvider implements ISmsProvider {
  async sendVerificationCode(phone: string, code: string) {
    console.log(
      JSON.stringify({
        event: 'mock_sms_code_sent',
        phone,
        code,
      }),
    );
    return { mocked: true as const, previewCode: code };
  }

  async sendOrderNotification(phone: string, message: string) {
    console.log(
      JSON.stringify({
        event: 'mock_sms_order_notice',
        phone,
        message,
      }),
    );
    return { mocked: true as const };
  }
}

export const smsProvider: ISmsProvider = new MockSmsProvider();
