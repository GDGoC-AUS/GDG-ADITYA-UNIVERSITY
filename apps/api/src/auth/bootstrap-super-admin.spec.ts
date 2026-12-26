import { UserRole } from '@prisma/client';
import { bootstrapSuperAdmin, validateBootstrapInput } from './bootstrap-super-admin';
import { verifyPassword } from './password.util';

const STRONG_PW = 'Gdg#Campus!2026_Secure';

function makeMockPrisma(overrides?: {
  existingSuperAdmin?: { id: string } | null;
  existingByEmail?: { id: string } | null;
}) {
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(0),
    user: {
      findFirst: jest.fn().mockResolvedValue(overrides?.existingSuperAdmin ?? null),
      findUnique: jest.fn().mockResolvedValue(overrides?.existingByEmail ?? null),
      create: jest.fn().mockImplementation(async ({ data }) => ({
        id: 'super-admin-1',
        email: data.email,
        name: data.name,
        role: data.role,
        createdAt: new Date('2026-12-26T00:00:00.000Z')
      }))
    },
    auditLog: {
      create: jest.fn().mockResolvedValue({ id: 'audit-1' })
    }
  };
  const prisma = {
    $transaction: jest.fn().mockImplementation(async (fn) => fn(tx))
  };
  return { prisma, tx };
}

describe('bootstrapSuperAdmin', () => {
  it('refuses to run without explicit BOOTSTRAP_ALLOW_EXECUTION=true', () => {
    expect(() =>
      validateBootstrapInput({
        email: 'lead@adityauniversity.in',
        name: 'Chapter Lead',
        password: STRONG_PW,
        allowExecution: false
      })
    ).toThrow(/BOOTSTRAP_ALLOW_EXECUTION/);
  });

  it('rejects weak, short, or placeholder passwords and invalid emails', () => {
    expect(() =>
      validateBootstrapInput({
        email: 'not-an-email',
        name: 'Chapter Lead',
        password: STRONG_PW,
        allowExecution: true
      })
    ).toThrow(/valid email/);

    expect(() =>
      validateBootstrapInput({
        email: 'lead@adityauniversity.in',
        name: 'Chapter Lead',
        password: 'Short1!',
        allowExecution: true
      })
    ).toThrow(/at least 12/);

    expect(() =>
      validateBootstrapInput({
        email: 'lead@adityauniversity.in',
        name: 'Chapter Lead',
        password: 'Change-Me!2026',
        allowExecution: true
      })
    ).toThrow(/weak pattern/);

    expect(() =>
      validateBootstrapInput({
        email: 'lead@adityauniversity.in',
        name: 'Chapter Lead',
        password: 'alllowercasepassword123',
        allowExecution: true
      })
    ).toThrow(/uppercase/);
  });

  it('creates first SUPER_ADMIN with scrypt hash, normalized email, and audit log (no password leaked)', async () => {
    const { prisma, tx } = makeMockPrisma();
    const res = await bootstrapSuperAdmin(prisma as never, {
      email: '  Lead@AdityaUniversity.IN ',
      name: 'GDG Lead',
      password: STRONG_PW,
      allowExecution: true
    });

    expect(tx.$executeRaw).toHaveBeenCalledTimes(1); // advisory lock
    expect(res.role).toBe(UserRole.SUPER_ADMIN);
    expect(res.email).toBe('lead@adityauniversity.in');
    expect(res).not.toHaveProperty('passwordHash');

    const createData = tx.user.create.mock.calls[0][0].data;
    expect(createData.role).toBe(UserRole.SUPER_ADMIN);
    expect(createData.emailVerified).toBe(true);
    expect(createData.passwordHash.startsWith('scrypt:')).toBe(true);
    expect(verifyPassword(STRONG_PW, createData.passwordHash)).toBe(true);

    const auditData = tx.auditLog.create.mock.calls[0][0].data;
    expect(auditData.action).toBe('SUPER_ADMIN_BOOTSTRAPPED');
    expect(JSON.stringify(auditData)).not.toContain(STRONG_PW);
    expect(JSON.stringify(auditData)).not.toContain(createData.passwordHash);
  });

  it('refuses repeated bootstrap when an active SUPER_ADMIN already exists', async () => {
    const { prisma, tx } = makeMockPrisma({ existingSuperAdmin: { id: 'existing-sa' } });
    await expect(
      bootstrapSuperAdmin(prisma as never, {
        email: 'second@adityauniversity.in',
        name: 'Second Admin',
        password: STRONG_PW,
        allowExecution: true
      })
    ).rejects.toThrow(/already exists/);
    expect(tx.user.create).not.toHaveBeenCalled();
  });

  it('refuses to overwrite or escalate an existing email account', async () => {
    const { prisma, tx } = makeMockPrisma({ existingByEmail: { id: 'participant-1' } });
    await expect(
      bootstrapSuperAdmin(prisma as never, {
        email: 'existing@adityauniversity.in',
        name: 'Existing User',
        password: STRONG_PW,
        allowExecution: true
      })
    ).rejects.toThrow(/never overwritten or escalated/);
    expect(tx.user.create).not.toHaveBeenCalled();
  });
});
