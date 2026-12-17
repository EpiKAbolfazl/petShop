import { z } from 'zod';

const originSchema = z
  .string()
  .url()
  .refine((value) => {
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) && url.origin === value;
    } catch {
      return false;
    }
  }, 'Use an exact HTTP(S) origin without a trailing slash or path.');

const databaseUrlSchema = z.string().refine((value) => {
  try {
    return ['postgres:', 'postgresql:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}, 'Use a PostgreSQL connection URL.');

const databaseEnvironmentShape = {
  DATABASE_URL: databaseUrlSchema,
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  DATABASE_IDLE_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(300000)
    .default(10000),
  DATABASE_CONNECTION_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(100)
    .max(60000)
    .default(5000),
};

const databaseEnvironmentSchema = z.object(databaseEnvironmentShape);

const durationSchema = z
  .string()
  .regex(/^\d+[smhd]$/)
  .transform((value) => {
    const unit = value.at(-1)!;
    const amount = Number(value.slice(0, -1));
    const multipliers = { s: 1, m: 60, h: 3600, d: 86400 } as const;
    return amount * multipliers[unit as keyof typeof multipliers];
  })
  .pipe(
    z
      .number()
      .int()
      .positive()
      .max(60 * 60 * 24 * 90),
  );

const optionalString = (schema: z.ZodString) =>
  z.preprocess(
    (value) => (value === '' ? undefined : value),
    schema.optional(),
  );
const optionalSecretSchema = optionalString(z.string().min(32));

const environmentSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    WEB_ORIGIN: z
      .string()
      .min(1)
      .transform((value) => value.split(',').map((origin) => origin.trim()))
      .pipe(z.array(originSchema).min(1)),
    COOKIE_SECRET: z.string().min(32),
    LOG_LEVEL: z
      .enum(['debug', 'info', 'warn', 'error', 'silent'])
      .default('info'),
    BODY_LIMIT_BYTES: z.coerce
      .number()
      .int()
      .min(1)
      .max(1048576)
      .default(16384),
    SHUTDOWN_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(100)
      .max(60000)
      .default(10000),
    ACCESS_TOKEN_SECRET: optionalSecretSchema,
    ACCESS_TOKEN_TTL: durationSchema.default(15 * 60),
    REFRESH_TOKEN_SECRET: optionalSecretSchema,
    REFRESH_TOKEN_TTL: durationSchema.default(30 * 24 * 60 * 60),
    OTP_HASH_SECRET: optionalSecretSchema,
    OTP_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(300),
    OTP_RESEND_COOLDOWN_SECONDS: z.coerce
      .number()
      .int()
      .min(30)
      .max(600)
      .default(60),
    OTP_DAILY_SEND_LIMIT: z.coerce.number().int().min(1).max(20).default(5),
    OTP_MAX_ATTEMPTS: z.coerce.number().int().min(3).max(10).default(5),
    LOGIN_ATTEMPT_WINDOW_SECONDS: z.coerce
      .number()
      .int()
      .min(60)
      .max(3600)
      .default(900),
    LOGIN_LOCK_SECONDS: z.coerce.number().int().min(60).max(86400).default(900),
    SMS_PROVIDER: z.enum(['fake', 'kavenegar']).default('fake'),
    KAVENEGAR_API_KEY: optionalString(z.string().min(1)),
    KAVENEGAR_TEMPLATE: optionalString(z.string().min(1)),
    FAKE_SMS_CODE: optionalString(z.string().regex(/^\d{6}$/)),
    ...databaseEnvironmentShape,
  })
  .superRefine((value, context) => {
    if (
      value.NODE_ENV === 'production' &&
      value.WEB_ORIGIN.some((origin) => !origin.startsWith('https://'))
    ) {
      context.addIssue({
        code: 'custom',
        path: ['WEB_ORIGIN'],
        message: 'Production origins require HTTPS.',
      });
    }
    if (value.SMS_PROVIDER === 'kavenegar') {
      for (const key of ['KAVENEGAR_API_KEY', 'KAVENEGAR_TEMPLATE'] as const) {
        if (!value[key]) {
          context.addIssue({
            code: 'custom',
            path: [key],
            message: key + ' is required for the Kavenegar provider.',
          });
        }
      }
    }
    if (value.NODE_ENV === 'production') {
      for (const key of [
        'ACCESS_TOKEN_SECRET',
        'REFRESH_TOKEN_SECRET',
        'OTP_HASH_SECRET',
      ] as const) {
        if (!value[key]) {
          context.addIssue({
            code: 'custom',
            path: [key],
            message: key + ' is required in production.',
          });
        }
      }
      if (value.SMS_PROVIDER === 'fake') {
        context.addIssue({
          code: 'custom',
          path: ['SMS_PROVIDER'],
          message: 'The fake SMS provider is unavailable in production.',
        });
      }
    }
  });

export type Environment = z.infer<typeof environmentSchema>;
export type DatabaseEnvironment = z.infer<typeof databaseEnvironmentSchema>;

function formatEnvironmentError(error: z.ZodError): Error {
  const fields = [
    ...new Set(error.issues.map((issue) => issue.path.join('.'))),
  ];
  return new Error('Invalid environment configuration: ' + fields.join(', '));
}

/** Validate database-only commands without requiring unrelated server settings. */
export function parseDatabaseEnvironment(
  source: NodeJS.ProcessEnv,
): DatabaseEnvironment {
  const result = databaseEnvironmentSchema.safeParse(source);
  if (!result.success) throw formatEnvironmentError(result.error);
  return result.data;
}

/** Validate only currently used settings; never include environment values in errors. */
export function parseEnvironment(source: NodeJS.ProcessEnv): Environment {
  const result = environmentSchema.safeParse(source);
  if (!result.success) throw formatEnvironmentError(result.error);
  return result.data;
}
