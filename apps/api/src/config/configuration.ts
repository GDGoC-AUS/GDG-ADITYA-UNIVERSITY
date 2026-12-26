export interface AppConfig {
  nodeEnv: string;
  port: number;
  database: {
    url: string | undefined;
    directUrl: string | undefined;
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
  };
  imagekit: {
    publicKey: string | undefined;
    privateKey: string | undefined;
    urlEndpoint: string | undefined;
  };
  resendApiKey: string | undefined;
  emailFrom: string | undefined;
  adminContactEmail: string | undefined;
  siteUrl: string;
  enableSwagger: boolean;
}

export default (): AppConfig => {
  const nodeEnv = process.env.NODE_ENV || 'development';
  return {
    nodeEnv,
    port: parseInt(process.env.PORT || '3001', 10),
    database: {
      url: process.env.DATABASE_URL,
      directUrl: process.env.DIRECT_URL
    },
    cors: {
      origins: process.env.CORS_ORIGINS
        ? process.env.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean)
        : ['http://localhost:3000', 'http://127.0.0.1:3000']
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
      url: process.env.NEXT_PUBLIC_SUPABASE_URL,
      serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY
    },
    imagekit: {
      publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
      privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
      urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT
    },
    resendApiKey: process.env.RESEND_API_KEY,
    emailFrom: process.env.EMAIL_FROM,
    adminContactEmail: process.env.ADMIN_CONTACT_EMAIL,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
    enableSwagger:
      process.env.ENABLE_SWAGGER !== undefined
        ? process.env.ENABLE_SWAGGER === 'true'
        : nodeEnv !== 'production'
  };
};
