import { buildAllowedOriginSet } from '../auth/origin.util';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  database: {
    url: string | undefined;
    directUrl: string | undefined;
    poolMax: number;
    idleTimeoutSeconds: number;
    connectTimeoutSeconds: number;
    ssl: string | undefined;
    prepare: boolean;
  };
  cors: {
    origins: string[];
  };
  auth: {
    cookieName: string;
    sessionTtlHours: number;
    cookieSecure: boolean;
    requireAdminOtp: boolean;
  };
  supabase: {
    url: string | undefined;
    serviceRoleKey: string | undefined;
    publicBucket: string;
    privateBucket: string;
  };
  s3: {
    endpoint: string | undefined;
    region: string;
    accessKeyId: string | undefined;
    secretAccessKey: string | undefined;
    publicBaseUrl: string | undefined;
    publicBucket: string;
    privateBucket: string;
  };
  imagekit: {
    publicKey: string | undefined;
    privateKey: string | undefined;
    urlEndpoint: string | undefined;
  };
  resendApiKey: string | undefined;
  resendWebhookSecret: string | undefined;
  emailFrom: string | undefined;
  emailReplyTo: string | undefined;
  supportEmail: string | undefined;
  adminEmail: string | undefined;
  adminContactEmail: string | undefined;
  emailWorkerSecret: string | undefined;
  emailReminderWindowsHours: number[];
  emailMaxAttempts: number;
  emailBatchSize: number;
  siteUrl: string;
  enableSwagger: boolean;
}

function parseReminderWindows(raw: string | undefined): number[] {
  const source = (raw || '24,2')
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((num) => Number.isFinite(num) && num > 0 && num <= 720);
  const unique = Array.from(new Set(source));
  return unique.length > 0 ? unique.sort((a, b) => b - a) : [24, 2];
}

export default (): AppConfig => {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const rawCorsOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    : ['http://localhost:3000', 'http://127.0.0.1:3000'];
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const normalizedOrigins = Array.from(buildAllowedOriginSet(rawCorsOrigins, siteUrl));
  return {
    nodeEnv,
    port: parseInt(process.env.PORT || '3001', 10),
    database: {
      url: process.env.DATABASE_URL,
      directUrl: process.env.DIRECT_URL,
      poolMax: parseInt(process.env.DB_POOL_MAX || '10', 10),
      idleTimeoutSeconds: parseInt(
        process.env.DB_IDLE_TIMEOUT_SECONDS || process.env.DB_IDLE_TIMEOUT_SEC || '20',
        10
      ),
      connectTimeoutSeconds: parseInt(
        process.env.DB_CONNECT_TIMEOUT_SECONDS || process.env.DB_CONNECT_TIMEOUT_SEC || '10',
        10
      ),
      ssl: process.env.DB_SSL,
      prepare: process.env.DB_PREPARE !== 'false'
    },
    cors: {
      origins: normalizedOrigins.length > 0 ? normalizedOrigins : rawCorsOrigins
    },
    auth: {
      cookieName: process.env.SESSION_COOKIE_NAME || 'gdg_session',
      sessionTtlHours: parseInt(process.env.SESSION_TTL_HOURS || '24', 10),
      cookieSecure:
        process.env.COOKIE_SECURE !== undefined
          ? process.env.COOKIE_SECURE === 'true'
          : nodeEnv === 'production',
      requireAdminOtp: process.env.REQUIRE_ADMIN_OTP === 'true'
    },
    supabase: {
      url: process.env.SUPABASE_URL,
      serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      publicBucket: process.env.SUPABASE_PUBLIC_BUCKET || 'event-media',
      privateBucket: process.env.SUPABASE_PRIVATE_BUCKET || 'user-private'
    },
    s3: {
      endpoint: process.env.S3_ENDPOINT,
      region: process.env.S3_REGION || 'ap-southeast-2',
      accessKeyId: process.env.S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
      publicBaseUrl: process.env.S3_PUBLIC_BASE_URL,
      publicBucket: process.env.SUPABASE_PUBLIC_BUCKET || 'event-media',
      privateBucket: process.env.SUPABASE_PRIVATE_BUCKET || 'user-private'
    },
    imagekit: {
      publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
      privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
      urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT
    },
    resendApiKey: process.env.RESEND_API_KEY,
    resendWebhookSecret: process.env.RESEND_WEBHOOK_SECRET,
    emailFrom: process.env.EMAIL_FROM,
    emailReplyTo: process.env.EMAIL_REPLY_TO || process.env.SUPPORT_EMAIL,
    supportEmail: process.env.SUPPORT_EMAIL,
    adminEmail: process.env.ADMIN_EMAIL || process.env.ADMIN_CONTACT_EMAIL,
    adminContactEmail: process.env.ADMIN_CONTACT_EMAIL || process.env.ADMIN_EMAIL,
    emailWorkerSecret: process.env.EMAIL_WORKER_SECRET,
    emailReminderWindowsHours: parseReminderWindows(process.env.EMAIL_REMINDER_WINDOWS_HOURS),
    emailMaxAttempts: Math.max(
      1,
      Math.min(parseInt(process.env.EMAIL_MAX_ATTEMPTS || '5', 10), 10)
    ),
    emailBatchSize: Math.max(1, Math.min(parseInt(process.env.EMAIL_BATCH_SIZE || '25', 10), 100)),
    siteUrl,
    enableSwagger:
      process.env.ENABLE_SWAGGER !== undefined
        ? process.env.ENABLE_SWAGGER === 'true'
        : nodeEnv !== 'production'
  };
};
