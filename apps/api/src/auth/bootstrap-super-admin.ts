import { PrismaClient, UserRole } from '@prisma/client';
import { hashPassword } from './password.util';

export interface BootstrapInput {
  email: string;
  name: string;
  password: string;
  allowExecution: boolean;
}

export interface BootstrapResult {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: Date;
}

const WEAK_SUBSTRINGS = [
  'change-me',
  'changeme',
  'password',
  'admin123',
  'qwerty',
  'letmein',
  '12345678'
];

export function validateBootstrapInput(input: BootstrapInput): {
  normalizedEmail: string;
  trimmedName: string;
} {
  if (!input.allowExecution) {
    throw new Error(
      'Bootstrap refused: BOOTSTRAP_ALLOW_EXECUTION must be explicitly set to "true".'
    );
  }

  const normalizedEmail = (input.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('Bootstrap refused: BOOTSTRAP_ADMIN_EMAIL must be a valid email address.');
  }

  const trimmedName = (input.name || '').trim();
  if (trimmedName.length < 2 || trimmedName.length > 120) {
    throw new Error('Bootstrap refused: BOOTSTRAP_ADMIN_NAME must be between 2 and 120 characters.');
  }

  const pw = input.password || '';
  if (pw.length < 12) {
    throw new Error('Bootstrap refused: BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters.');
  }
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/[0-9]/.test(pw) || !/[^a-zA-Z0-9]/.test(pw)) {
    throw new Error(
      'Bootstrap refused: BOOTSTRAP_ADMIN_PASSWORD must include uppercase, lowercase, digit, and special character.'
    );
  }
  const lower = pw.toLowerCase();
  if (WEAK_SUBSTRINGS.some((sub) => lower.includes(sub))) {
    throw new Error('Bootstrap refused: BOOTSTRAP_ADMIN_PASSWORD contains a disallowed weak pattern.');
  }

  return { normalizedEmail, trimmedName };
}

/**
 * One-time, race-safe SUPER_ADMIN bootstrap executed inside a Prisma transaction.
 * - Uses pg_advisory_xact_lock to serialize concurrent invocations (compatible with
 *   transaction-pooled PostgreSQL / Prisma Postgres).
 * - Refuses if ANY active SUPER_ADMIN already exists.
 * - Refuses if the target email already exists (never escalates or overwrites accounts).
 * - Uses the application's existing scrypt password hashing utility.
 * - Never prints, returns, or audits passwords or hashes.
 */
export async function bootstrapSuperAdmin(
  prisma: PrismaClient,
  input: BootstrapInput
): Promise<BootstrapResult> {
  const { normalizedEmail, trimmedName } = validateBootstrapInput(input);
  const passwordHash = hashPassword(input.password);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('gdg:bootstrap-super-admin'))`;

    const existingSuperAdmin = await tx.user.findFirst({
      where: { role: UserRole.SUPER_ADMIN, archivedAt: null },
      select: { id: true }
    });

    if (existingSuperAdmin) {
      throw new Error(
        'Bootstrap refused: an active SUPER_ADMIN account already exists. Use /admin/users to manage additional accounts.'
      );
    }

    const existingByEmail = await tx.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true }
    });

    if (existingByEmail) {
      throw new Error(
        'Bootstrap refused: a user with BOOTSTRAP_ADMIN_EMAIL already exists. Existing accounts are never overwritten or escalated.'
      );
    }

    const created = await tx.user.create({
      data: {
        email: normalizedEmail,
        name: trimmedName,
        passwordHash,
        role: UserRole.SUPER_ADMIN,
        emailVerified: true,
        college: 'Aditya University'
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true
      }
    });

    await tx.auditLog.create({
      data: {
        userId: created.id,
        action: 'SUPER_ADMIN_BOOTSTRAPPED',
        entityType: 'User',
        entityId: created.id,
        metadata: { source: 'cli-bootstrap', role: UserRole.SUPER_ADMIN }
      }
    });

    return created;
  });
}
