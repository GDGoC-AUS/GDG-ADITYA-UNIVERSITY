export interface AppConfig {
  nodeEnv: string;
  port: number;
  database: {
    url: string | undefined;
    directUrl: string | undefined;
  };
  redis: {
    url: string | undefined;
  };
  cors: {
    origins: string[];
  };
  supabase: {
    url: string | undefined;
    anonKey: string | undefined;
    serviceRoleKey: string | undefined;
  };
  resendApiKey: string | undefined;
  emailFrom: string | undefined;
  cashfree: {
    appId: string | undefined;
    secretKey: string | undefined;
    apiVersion: string;
    env: string;
    webhookSecret: string | undefined;
  };
}

export default (): AppConfig => ({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3001', 10),
  database: {
    url: process.env.DATABASE_URL,
    directUrl: process.env.DIRECT_URL
  },
  redis: {
    url: process.env.REDIS_URL
  },
  cors: {
    origins: process.env.CORS_ORIGINS
      ? process.env.CORS_ORIGINS.split(',').map((origin) => origin.trim())
      : ['http://localhost:3000', 'http://127.0.0.1:3000']
  },
  supabase: {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY
  },
  resendApiKey: process.env.RESEND_API_KEY,
  emailFrom: process.env.EMAIL_FROM,
  cashfree: {
    appId: process.env.CASHFREE_APP_ID,
    secretKey: process.env.CASHFREE_SECRET_KEY,
    apiVersion: process.env.CASHFREE_API_VERSION || '2023-08-01',
    env: process.env.CASHFREE_ENV || 'TEST',
    webhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || process.env.CASHFREE_SECRET_KEY
  }
});
