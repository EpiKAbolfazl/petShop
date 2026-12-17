import { z } from 'zod';
import { ApplicationError } from '../errors/application.error.ts';
import type { OtpMessage, SmsProvider } from './sms-provider.ts';

const responseSchema = z.object({
  return: z.object({ status: z.number(), message: z.string() }),
  entries: z.array(z.object({ messageid: z.number() })).min(1),
});

type FetchLike = typeof fetch;

export class KavenegarSmsProvider implements SmsProvider {
  private readonly apiKey: string;
  private readonly template: string;
  private readonly fetchImplementation: FetchLike;

  constructor(
    apiKey: string,
    template: string,
    fetchImplementation: FetchLike = fetch,
  ) {
    this.apiKey = apiKey;
    this.template = template;
    this.fetchImplementation = fetchImplementation;
  }

  async sendOtp(message: OtpMessage): Promise<void> {
    const body = new URLSearchParams({
      receptor: message.mobile,
      token: message.code,
      template: this.template,
      type: 'sms',
    });
    let response: Response;
    try {
      response = await this.fetchImplementation(
        'https://api.kavenegar.com/v1/' +
          encodeURIComponent(this.apiKey) +
          '/verify/lookup.json',
        {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body,
          signal: AbortSignal.timeout(10_000),
        },
      );
    } catch {
      throw new ApplicationError(
        503,
        'SMS_PROVIDER_UNAVAILABLE',
        'The verification message could not be sent. Please try again.',
      );
    }
    const parsed = responseSchema.safeParse(
      await response.json().catch(() => undefined),
    );
    if (!response.ok || !parsed.success || parsed.data.return.status !== 200) {
      throw new ApplicationError(
        503,
        'SMS_PROVIDER_UNAVAILABLE',
        'The verification message could not be sent. Please try again.',
      );
    }
  }
}
