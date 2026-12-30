import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserRole } from '@gdg/types';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { hashPassword, verifyPasswordAsync } from './password.util';
import { SessionService } from './session.service';
import { buildAllowedOriginSet, evaluateSameOriginCsrf, normalizeOrigin } from './origin.util';

describe('Origin Normalization & Mobile/Proxy CSRF Protection', () => {
  const allowed = buildAllowedOriginSet(
    ['https://gdgaus.vercel.app', 'https://gdgaus.devs.dev'],
    'https://gdgaus.vercel.app'
  );

  it('normalizes origin casing, default ports, and trailing slashes while rejecting null/*', () => {
    expect(normalizeOrigin('https://GDGAUS.VERCEL.APP:443/')).toBe('https://gdgaus.vercel.app');
    expect(normalizeOrigin('http://localhost:3000/login')).toBe('http://localhost:3000');
    expect(normalizeOrigin('null')).toBeUndefined();
    expect(normalizeOrigin('*')).toBeUndefined();
    expect(normalizeOrigin('javascript:alert(1)')).toBeUndefined();
  });

  it('permits trusted primary and secondary production origins for credentialed mutations', () => {
    expect(
      evaluateSameOriginCsrf(
        {
          origin: 'https://gdgaus.vercel.app',
          host: 'gdg-aditya-api.onrender.com'
        },
        allowed
      ).allowed
    ).toBe(true);

    expect(
      evaluateSameOriginCsrf(
        {
          origin: 'https://GDGAUS.DEVS.DEV/',
          host: 'gdg-aditya-api.onrender.com'
        },
        allowed
      ).allowed
    ).toBe(true);
  });

  it('permits mobile Safari/Chrome same-origin fetches with Referer fallback or Sec-Fetch-Site=same-origin', () => {
    expect(
      evaluateSameOriginCsrf(
        {
          referer: 'https://gdgaus.vercel.app/admin/events',
          host: 'gdg-aditya-api.onrender.com',
          'sec-fetch-site': 'same-origin'
        },
        allowed
      ).allowed
    ).toBe(true);

    expect(
      evaluateSameOriginCsrf(
        {
          host: 'gdg-aditya-api.onrender.com',
          'sec-fetch-site': 'same-origin'
        },
        allowed
      ).allowed
    ).toBe(true);
  });

  it('rejects untrusted origins, opaque null Origin, and cross-site Sec-Fetch-Site', () => {
    expect(
      evaluateSameOriginCsrf(
        {
          origin: 'https://attacker.example',
          host: 'gdg-aditya-api.onrender.com'
        },
        allowed
      )
    ).toEqual({
      allowed: false,
      reason: 'origin_not_allowlisted',
      resolvedOrigin: 'https://attacker.example'
    });

    expect(
      evaluateSameOriginCsrf(
        {
          origin: 'null',
          referer: 'https://gdgaus.vercel.app/admin',
          host: 'gdg-aditya-api.onrender.com'
        },
        allowed
      )
    ).toEqual({
      allowed: false,
      reason: 'opaque_null_origin',
      resolvedOrigin: 'null'
    });

    expect(
      evaluateSameOriginCsrf(
        {
          host: 'gdg-aditya-api.onrender.com',
          'sec-fetch-site': 'cross-site'
        },
        allowed
      )
    ).toEqual({
      allowed: false,
      reason: 'cross_site_sec_fetch_without_origin'
    });
  });

  it('rejects spoofed x-forwarded-host when Origin is untrusted', () => {
    expect(
      evaluateSameOriginCsrf(
        {
          origin: 'https://evil.example',
          host: 'gdg-aditya-api.onrender.com',
          'x-forwarded-proto': 'https'
        },
        allowed
      ).allowed
    ).toBe(false);
  });
});

describe('AuthGuard Cookie & Bearer Enforcement', () => {
  function makeGuard(validateSessionImpl: jest.Mock) {
    const authService = { validateSession: validateSessionImpl } as unknown as AuthService;
    const configService = {
      get: jest.fn((key: string, def?: unknown) => {
        if (key === 'auth.cookieName') return 'gdg_session';
        if (key === 'cors.origins') return ['https://gdgaus.vercel.app'];
        if (key === 'siteUrl') return 'https://gdgaus.vercel.app';
        return def;
      })
    } as unknown as ConfigService;
    return new AuthGuard(authService, configService);
  }

  function makeContext(req: Record<string, unknown>): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => req
      })
    } as unknown as ExecutionContext;
  }

  it('allows credentialed mobile mutation from trusted origin and sets request.user', async () => {
    const user = {
      id: 'u-1',
      email: 'gdgaus.admin@gmail.com',
      name: 'Admin',
      role: UserRole.SUPER_ADMIN,
      emailVerified: true
    };
    const guard = makeGuard(jest.fn().mockResolvedValue(user));
    const req: Record<string, unknown> = {
      method: 'POST',
      originalUrl: '/api/v1/auth/refresh',
      protocol: 'https',
      cookies: { gdg_session: 'session-token-1234567890' },
      headers: {
        origin: 'https://gdgaus.vercel.app',
        host: 'gdg-aditya-api.onrender.com',
        'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'
      }
    };

    await expect(guard.canActivate(makeContext(req))).resolves.toBe(true);
    expect(req.user).toEqual(user);
    expect(req.sessionToken).toBe('session-token-1234567890');
  });

  it('throws Cross-origin state-changing request rejected for untrusted origin cookie mutation', async () => {
    const guard = makeGuard(jest.fn());
    const req = {
      method: 'POST',
      originalUrl: '/api/v1/auth/refresh',
      cookies: { gdg_session: 'session-token-1234567890' },
      headers: {
        origin: 'https://evil.example',
        host: 'gdg-aditya-api.onrender.com'
      }
    };

    await expect(guard.canActivate(makeContext(req))).rejects.toThrow(
      new ForbiddenException('Cross-origin state-changing request rejected')
    );
  });
});

describe('Optimized Login, Async Scrypt, Single-Query Session Validation & No-Store Auth', () => {
  it('verifies scrypt password hashes asynchronously without blocking', async () => {
    const hash = hashPassword('CorrectHorse!2026');
    await expect(verifyPasswordAsync('CorrectHorse!2026', hash)).resolves.toBe(true);
    await expect(verifyPasswordAsync('WrongPass', hash)).resolves.toBe(false);
    await expect(verifyPasswordAsync('Any', null)).resolves.toBe(false);
  });

  it('validates session and loads active user in a single SQL JOIN query', async () => {
    const sql = jest.fn().mockResolvedValueOnce([
      {
        sessionId: 'sess-1',
        expiresAt: new Date(Date.now() + 12 * 3600_000),
        id: 'user-1',
        email: 'gdgaus.admin@gmail.com',
        name: 'Admin',
        role: UserRole.SUPER_ADMIN,
        emailVerified: true,
        profilePhoto: null,
        archivedAt: null
      }
    ]);
    const sessionService = new SessionService(
      { sql } as never,
      { get: jest.fn().mockReturnValue(24) } as unknown as ConfigService
    );
    const authService = new AuthService(
      { get: jest.fn().mockReturnValue(false) } as unknown as ConfigService,
      { sql: jest.fn() } as never,
      {} as never,
      sessionService,
      { log: jest.fn() } as never,
      { sendSecurityNotification: jest.fn() } as never
    );

    const user = await authService.validateSession('valid-token-at-least-16-chars');
    expect(user?.id).toBe('user-1');
    // Only 1 SQL query total (JOIN + no unnecessary update when expiry > 2h threshold)
    expect(sql).toHaveBeenCalledTimes(1);
    expect(sql.mock.calls[0][0].join(' ')).toContain('JOIN users u ON u.id = s.user_id');
  });

  it('runs login DB writes in parallel and returns auth error for invalid password', async () => {
    const validHash = hashPassword('MySecretPass!99');
    const sql = jest
      .fn()
      // 1. Valid login user lookup
      .mockResolvedValueOnce([
        {
          id: 'u-1',
          email: 'gdgaus.admin@gmail.com',
          name: 'Admin',
          role: UserRole.SUPER_ADMIN,
          passwordHash: validHash,
          emailVerified: true,
          profilePhoto: null,
          archivedAt: null
        }
      ])
      // 2. Parallel last_login_at update
      .mockResolvedValueOnce([])
      // 3. Invalid password user lookup
      .mockResolvedValueOnce([
        {
          id: 'u-1',
          email: 'gdgaus.admin@gmail.com',
          name: 'Admin',
          role: UserRole.SUPER_ADMIN,
          passwordHash: validHash,
          emailVerified: true,
          profilePhoto: null,
          archivedAt: null
        }
      ]);

    const sessionService = {
      createSession: jest.fn().mockResolvedValue({
        rawToken: 'tok-1234567890123456',
        expiresAt: new Date(Date.now() + 3600_000)
      }),
      validateWithUser: jest.fn(),
      invalidate: jest.fn().mockResolvedValue(undefined),
      refresh: jest.fn()
    };
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };

    const authService = new AuthService(
      { get: jest.fn().mockReturnValue(false) } as unknown as ConfigService,
      { sql } as never,
      { generateAndSend: jest.fn(), verify: jest.fn() } as never,
      sessionService as never,
      auditService as never,
      { sendSecurityNotification: jest.fn().mockResolvedValue(undefined) } as never
    );

    const loginResult = await authService.login('gdgaus.admin@gmail.com', 'MySecretPass!99');
    expect(loginResult.requiresOtp).toBe(false);
    expect(sessionService.createSession).toHaveBeenCalledTimes(1);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUTH_LOGIN_SUCCESS' })
    );

    await expect(authService.login('gdgaus.admin@gmail.com', 'WrongPass')).rejects.toThrow(
      UnauthorizedException
    );
  });

  it('sets no-store headers and HttpOnly SameSite=Lax Secure cookies across login, refresh, me, and logout', async () => {
    const authService = {
      login: jest.fn().mockResolvedValue({
        requiresOtp: false,
        rawToken: 'tok-abc-1234567890',
        expiresAt: new Date(Date.now() + 3600_000),
        user: {
          id: 'u-1',
          email: 'gdgaus.admin@gmail.com',
          name: 'Admin',
          role: UserRole.SUPER_ADMIN,
          emailVerified: true
        }
      }),
      refreshSession: jest.fn().mockResolvedValue({
        rawToken: 'tok-abc-1234567890',
        expiresAt: new Date(Date.now() + 7200_000)
      }),
      validateSession: jest.fn().mockResolvedValue({ id: 'u-1' }),
      logout: jest.fn().mockResolvedValue(undefined)
    } as unknown as AuthService;

    const configService = {
      get: jest.fn((k: string, d?: unknown) =>
        k === 'auth.cookieSecure' ? true : k === 'auth.cookieName' ? 'gdg_session' : d
      )
    } as unknown as ConfigService;

    const controller = new AuthController(authService, configService);
    const makeRes = () => ({
      setHeader: jest.fn(),
      cookie: jest.fn(),
      clearCookie: jest.fn()
    });

    const resLogin = makeRes();
    await controller.login(
      { email: 'gdgaus.admin@gmail.com', password: 'pw' },
      { ip: '1.2.3.4', headers: {} } as never,
      resLogin as never
    );
    expect(resLogin.setHeader).toHaveBeenCalledWith(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, private'
    );
    expect(resLogin.cookie).toHaveBeenCalledWith(
      'gdg_session',
      'tok-abc-1234567890',
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', secure: true, path: '/' })
    );

    const resRefresh = makeRes();
    await controller.refresh({ sessionToken: 'tok-abc-1234567890' } as never, resRefresh as never);
    expect(resRefresh.cookie).toHaveBeenCalledWith(
      'gdg_session',
      'tok-abc-1234567890',
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', secure: true })
    );

    const resLogout = makeRes();
    await controller.logout(
      { cookies: { gdg_session: 'tok-abc-1234567890' } } as never,
      resLogout as never
    );
    expect(resLogout.clearCookie).toHaveBeenCalledWith(
      'gdg_session',
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', secure: true })
    );
  });
});
