import {
  hashPassword,
  verifyPassword,
  hashOpaqueToken,
  generateOpaqueToken
} from './password.util';

describe('password.util', () => {
  it('hashes and verifies a valid password with scrypt', () => {
    const hash = hashPassword('StrongP@ssword123!');
    expect(hash.startsWith('scrypt:')).toBe(true);
    expect(verifyPassword('StrongP@ssword123!', hash)).toBe(true);
    expect(verifyPassword('WrongPassword', hash)).toBe(false);
    expect(verifyPassword('StrongP@ssword123!', null)).toBe(false);
  });

  it('produces unique salts for identical passwords', () => {
    const h1 = hashPassword('SamePassword!9');
    const h2 = hashPassword('SamePassword!9');
    expect(h1).not.toBe(h2);
  });

  it('hashes opaque session tokens deterministically with SHA-256', () => {
    const raw = generateOpaqueToken(32);
    expect(raw.length).toBeGreaterThanOrEqual(40);
    const hash1 = hashOpaqueToken(raw);
    const hash2 = hashOpaqueToken(raw);
    expect(hash1).toBe(hash2);
    expect(hash1).not.toBe(raw);
    expect(hash1).toHaveLength(64);
  });
});
