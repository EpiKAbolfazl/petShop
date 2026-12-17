import type { OtpPurpose } from '../security/auth-hash.ts';

export interface OtpMessage {
  mobile: string;
  code: string;
  purpose: OtpPurpose;
}

export interface SmsProvider {
  sendOtp(message: OtpMessage): Promise<void>;
}

export class FakeSmsProvider implements SmsProvider {
  readonly messages: OtpMessage[] = [];

  async sendOtp(message: OtpMessage): Promise<void> {
    this.messages.push({ ...message });
  }
}
