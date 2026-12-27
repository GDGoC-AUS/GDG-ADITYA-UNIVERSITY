import { UserRole } from '@gdg/types';
import { bootstrapSuperAdmin, validateBootstrapInput } from './bootstrap-super-admin';
import { verifyPassword } from './password.util';

const STRONG_PW = 'Gdg#Campus!2026_Secure';

function makeMockSql(overrides?: {
  existingSuperAdmin?: { id: string } | null;
  existingByEmail?: { id: string } | null;
}) {
  const tx = Object.assign(jest.fn(), {
    json: jest.fn((v: unknown) => v)
  });

  tx.mockResolvedValueOnce([]); // pg_advisory_xact_lock
  tx.mockResolvedValueOnce(overrides?.existingSuperAdmin ? [overrides.existingSuperAdmin] : []);
  tx.mockResolvedValueOnce(overrides?.existingByEmail ? [overrides.existingByEmail] : []);
  tx.mockImplementationOnce(async (_strings: TemplateStringsArray, ...vals: unknown[]) => [
    {
      id: 'super-admin-1',
      email: vals[0],
      name: vals[1],
      role: vals[3],
      createdAt: new Date('2026-12-26T00:00:00.000Z')
    }
  ]);
  tx.mockResolvedValueOnce([]); // audit log

  const sql = {
    begin: jest
      .fn()
      .mockImplementation(async (fn: (txClient: unknown) => Promise<unknown>) => fn(tx))
  };
  return { sql, tx };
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
    const { sql, tx } = makeMockSql();
    const res = await bootstrapSuperAdmin(sql as never, {
      email: '  Lead@AdityaUniversity.IN ',
      name: 'GDG Lead',
      password: STRONG_PW,
      allowExecution: true
    });

    expect(tx).toHaveBeenCalledTimes(5);
    expect(res.role).toBe(UserRole.SUPER_ADMIN);
    expect(res.email).toBe('lead@adityauniversity.in');
    expect(res).not.toHaveProperty('passwordHash');

    const insertArgs = tx.mock.calls[3].slice(1);
    const passwordHash = insertArgs[2] as string;
    expect(passwordHash.startsWith('scrypt:')).toBe(true);
    expect(verifyPassword(STRONG_PW, passwordHash)).toBe(true);

    const auditArgs = tx.mock.calls[4].slice(1);
    expect(JSON.stringify(auditArgs)).not.toContain(STRONG_PW);
    expect(JSON.stringify(auditArgs)).not.toContain(passwordHash);
  });

  it('refuses repeated bootstrap when an active SUPER_ADMIN already exists', async () => {
    const { sql, tx } = makeMockSql({ existingSuperAdmin: { id: 'existing-sa' } });
    await expect(
      bootstrapSuperAdmin(sql as never, {
        email: 'second@adityauniversity.in',
        name: 'Second Admin',
        password: STRONG_PW,
        allowExecution: true
      })
    ).rejects.toThrow(/already exists/);
    expect(tx).toHaveBeenCalledTimes(2);
  });

  it('refuses to overwrite or escalate an existing email account', async () => {
    const { sql, tx } = makeMockSql({ existingByEmail: { id: 'participant-1' } });
    await expect(
      bootstrapSuperAdmin(sql as never, {
        email: 'existing@adityauniversity.in',
        name: 'Existing User',
        password: STRONG_PW,
        allowExecution: true
      })
    ).rejects.toThrow(/never overwritten or escalated/);
    expect(tx).toHaveBeenCalledTimes(3);
  });
});
