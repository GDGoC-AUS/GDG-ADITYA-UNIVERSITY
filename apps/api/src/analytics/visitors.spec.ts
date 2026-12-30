import { ConfigService } from '@nestjs/config';
import {
  VISITOR_COOKIE_MAX_AGE_MS,
  VISITOR_COOKIE_NAME,
  VisitorsService,
  hashVisitorToken,
  isAutomatedTraffic,
  parseValidVisitorToken
} from './visitors.service';
import { VisitorsController } from './visitors.controller';

describe('VisitorsService & Bot Filtering', () => {
  it('filters crawlers, CLI clients, prefetch requests, and empty user agents', () => {
    expect(isAutomatedTraffic({ 'user-agent': 'curl/8.7.1' })).toBe(true);
    expect(
      isAutomatedTraffic({ 'user-agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)' })
    ).toBe(true);
    expect(isAutomatedTraffic({ 'user-agent': 'UptimeRobot/2.0' })).toBe(true);
    expect(isAutomatedTraffic({ 'user-agent': '' })).toBe(true);
    expect(
      isAutomatedTraffic({
        'user-agent':
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
        'sec-purpose': 'prefetch'
      })
    ).toBe(true);

    expect(
      isAutomatedTraffic({
        'user-agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      })
    ).toBe(false);
    expect(
      isAutomatedTraffic({
        'user-agent':
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
      })
    ).toBe(false);
  });

  it('counts a first-time browser visitor once and sets a hashed token without storing raw IDs', async () => {
    const sql = jest
      .fn()
      .mockResolvedValueOnce([{ id: 'vis-1' }]) // INSERT ... ON CONFLICT DO NOTHING RETURNING id
      .mockResolvedValueOnce([{ count: 42 }]); // SELECT COUNT(*)

    const service = new VisitorsService({ isConfigured: true, sql } as never);
    const result = await service.trackVisit({
      rawCookieToken: undefined,
      headers: {
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
      }
    });

    expect(result.counted).toBe(true);
    expect(result.totalVisitors).toBe(42);
    expect(result.newCookieToken).toBeDefined();
    expect(parseValidVisitorToken(result.newCookieToken)).toBe(result.newCookieToken);

    const insertedHash = sql.mock.calls[0][1];
    expect(insertedHash).toBe(hashVisitorToken(result.newCookieToken!));
    expect(insertedHash).not.toBe(result.newCookieToken);
  });

  it('does not inflate unique visitor count on repeat visits / page refreshes from the same browser', async () => {
    const existingToken = 'valid_visitor_token_1234567890';
    const sql = jest
      .fn()
      .mockResolvedValueOnce([]) // INSERT ... ON CONFLICT DO NOTHING -> empty (duplicate)
      .mockResolvedValueOnce([]) // throttled UPDATE last_seen_at
      .mockResolvedValueOnce([{ count: 42 }]); // SELECT COUNT(*)

    const service = new VisitorsService({ isConfigured: true, sql } as never);
    const result = await service.trackVisit({
      rawCookieToken: existingToken,
      headers: {
        'user-agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
      }
    });

    expect(result).toEqual({ totalVisitors: 42, counted: false });
    expect(result.newCookieToken).toBeUndefined();
    expect(sql.mock.calls[0][1]).toBe(hashVisitorToken(existingToken));
  });

  it('ignores bots without inserting a row or issuing a cookie', async () => {
    const sql = jest.fn().mockResolvedValueOnce([{ count: 10 }]);
    const service = new VisitorsService({ isConfigured: true, sql } as never);

    const result = await service.trackVisit({
      rawCookieToken: undefined,
      headers: { 'user-agent': 'curl/8.4.0' }
    });

    expect(result).toEqual({ totalVisitors: 10, counted: false, ignored: true });
    expect(sql).toHaveBeenCalledTimes(1); // Only SELECT COUNT, never INSERT
  });

  it('rejects malformed cookie tokens and degrades safely when DB errors occur', async () => {
    expect(parseValidVisitorToken('short')).toBeUndefined();
    expect(parseValidVisitorToken('bad!token$with*chars_123456789')).toBeUndefined();

    const sql = jest.fn().mockRejectedValue(new Error('connection error'));
    const service = new VisitorsService({ isConfigured: true, sql } as never);
    await expect(
      service.trackVisit({
        rawCookieToken: 'valid_visitor_token_1234567890',
        headers: {
          'user-agent':
            'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36'
        }
      })
    ).resolves.toEqual({ totalVisitors: 0, counted: false });
  });
});

describe('VisitorsController', () => {
  it('sets HttpOnly SameSite=Lax cookie on first visit and returns only count publicly', async () => {
    const visitorsService = {
      getTotalVisitors: jest.fn().mockResolvedValue(99),
      trackVisit: jest.fn().mockResolvedValue({
        totalVisitors: 100,
        counted: true,
        newCookieToken: 'generated_visitor_token_1234567'
      })
    } as unknown as VisitorsService;

    const configService = {
      get: jest.fn((key: string, def?: unknown) => (key === 'auth.cookieSecure' ? true : def))
    } as unknown as ConfigService;

    const controller = new VisitorsController(visitorsService, configService);
    const res = { setHeader: jest.fn(), cookie: jest.fn() };

    const trackBody = await controller.track(
      { cookies: {}, headers: { 'user-agent': 'Mozilla/5.0 Safari/604.1' } } as never,
      res as never
    );

    expect(trackBody).toEqual({ totalVisitors: 100, counted: true });
    expect(Object.keys(trackBody)).toEqual(['totalVisitors', 'counted']);
    expect(res.cookie).toHaveBeenCalledWith(
      VISITOR_COOKIE_NAME,
      'generated_visitor_token_1234567',
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'lax',
        secure: true,
        path: '/',
        maxAge: VISITOR_COOKIE_MAX_AGE_MS
      })
    );

    const countBody = await controller.getCount(res as never);
    expect(countBody).toEqual({ totalVisitors: 99 });
  });
});
