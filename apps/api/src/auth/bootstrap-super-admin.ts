import { UserRole } from '@gdg/types';
import type { Sql } from 'postgres';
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
    throw new Error(
      'Bootstrap refused: BOOTSTRAP_ADMIN_NAME must be between 2 and 120 characters.'
    );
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
    throw new Error(
      'Bootstrap refused: BOOTSTRAP_ADMIN_PASSWORD contains a disallowed weak pattern.'
    );
  }

  return { normalizedEmail, trimmedName };
}

/**
 * One-time, race-safe SUPER_ADMIN bootstrap executed inside a Postgres.js transaction.
 * - Uses pg_advisory_xact_lock to serialize concurrent invocations.
 * - Refuses if ANY active SUPER_ADMIN already exists.
 * - Refuses if the target email already exists (never escalates or overwrites accounts).
 * - Uses the application's existing scrypt password hashing utility.
 * - Never prints, returns, or audits passwords or hashes.
 */
export async function bootstrapSuperAdmin(
  sql: Sql,
  input: BootstrapInput
): Promise<BootstrapResult> {
  const { normalizedEmail, trimmedName } = validateBootstrapInput(input);
  const passwordHash = hashPassword(input.password);

  return (await sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(hashtext('gdg:bootstrap-super-admin'))`;

    const existingSuperAdmin = await tx<Array<{ id: string }>>`
      SELECT id FROM users
      WHERE role::text = ${UserRole.SUPER_ADMIN} AND archived_at IS NULL
      LIMIT 1
    `;

    if (existingSuperAdmin.length > 0) {
      throw new Error(
        'Bootstrap refused: an active SUPER_ADMIN account already exists. Use /admin/users to manage additional accounts.'
      );
    }

    const existingByEmail = await tx<Array<{ id: string }>>`
      SELECT id FROM users WHERE email = ${normalizedEmail} LIMIT 1
    `;

    if (existingByEmail.length > 0) {
      throw new Error(
        'Bootstrap refused: a user with BOOTSTRAP_ADMIN_EMAIL already exists. Existing accounts are never overwritten or escalated.'
      );
    }

    const [created] = await tx<
      Array<{ id: string; email: string; name: string; role: string; createdAt: Date }>
    >`
      INSERT INTO users (id, email, name, password_hash, role, email_verified, college, created_at, updated_at)
      VALUES (
        gen_random_uuid(),
        ${normalizedEmail},
        ${trimmedName},
        ${passwordHash},
        ${UserRole.SUPER_ADMIN},
        true,
        'Aditya University',
        NOW(),
        NOW()
      )
      RETURNING id, email, name, role, created_at AS "createdAt"
    `;

    await tx`
      INSERT INTO audit_logs (id, user_id, action, entity_type, entity_id, metadata, occurred_at)
      VALUES (
        gen_random_uuid(),
        ${created.id},
        'SUPER_ADMIN_BOOTSTRAPPED',
        'User',
        ${created.id},
        ${tx.json({ source: 'cli-bootstrap', role: UserRole.SUPER_ADMIN })},
        NOW()
      )
    `;

    return {
      id: created.id,
      email: created.email,
      name: created.name,
      role: created.role as UserRole,
      createdAt: new Date(created.createdAt)
    };
  })) as BootstrapResult;
}
