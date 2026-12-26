import { PrismaClient } from '@prisma/client';
import { bootstrapSuperAdmin } from './bootstrap-super-admin';

/**
 * Standalone one-time CLI for bootstrapping the first SUPER_ADMIN account.
 * Reads credentials strictly from environment variables (never CLI args or stdout).
 *
 * Required environment variables:
 *   DATABASE_URL               (or DIRECT_URL)
 *   BOOTSTRAP_ALLOW_EXECUTION  must be "true"
 *   BOOTSTRAP_ADMIN_EMAIL      valid email address
 *   BOOTSTRAP_ADMIN_NAME       full name (2-120 chars)
 *   BOOTSTRAP_ADMIN_PASSWORD   >=12 chars with upper, lower, digit, symbol
 */
async function main(): Promise<void> {
  if (process.argv.length > 2) {
    throw new Error(
      'Do not pass credentials as CLI arguments. Supply BOOTSTRAP_ADMIN_* via environment variables.'
    );
  }

  const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error('DIRECT_URL or DATABASE_URL must be set in environment.');
  }

  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  try {
    const result = await bootstrapSuperAdmin(prisma, {
      email: process.env.BOOTSTRAP_ADMIN_EMAIL || '',
      name: process.env.BOOTSTRAP_ADMIN_NAME || '',
      password: process.env.BOOTSTRAP_ADMIN_PASSWORD || '',
      allowExecution: process.env.BOOTSTRAP_ALLOW_EXECUTION === 'true'
    });

    // Print only safe non-secret identifiers
    console.log(
      JSON.stringify({
        status: 'BOOTSTRAPPED',
        id: result.id,
        email: result.email,
        role: result.role,
        createdAt: result.createdAt.toISOString()
      })
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  const raw = err instanceof Error ? err.message : String(err);
  const safe = raw.replace(/postgres(ql)?:\/\/[^\s"]+/gi, '[REDACTED_URL]');
  console.error(safe);
  process.exit(1);
});
