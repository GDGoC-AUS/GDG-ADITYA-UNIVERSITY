import { BadRequestException } from '@nestjs/common';
import { UserRole } from '@gdg/types';
import { EventsService } from './events.service';

describe('EventsService timeframe classification and date validation', () => {
  const makeDb = (rows: Record<string, unknown>[] = [], count = 0) => {
    const queries: Array<{ text: string; values: unknown[] }> = [];
    const sql = jest.fn((strings: TemplateStringsArray, ...values: unknown[]) => {
      const text = strings.join('?');
      queries.push({ text, values });
      if (text.includes('COUNT(*)')) {
        return Promise.resolve([{ count }]);
      }
      return Promise.resolve(rows);
    });
    (sql as unknown as { unsafe: (s: string) => string }).unsafe = (s: string) => s;
    return { sql, queries };
  };

  it('filters past events using COMPLETED status or COALESCE(end_date, start_date) < NOW()', async () => {
    const db = makeDb(
      [{ id: 'e1', title: 'Past Talk', venue__name: null, venue__address: null, regCount: 0 }],
      1
    );
    const service = new EventsService(db as never);

    const res = await service.search({ timeframe: 'past', limit: 10 });
    expect(res.events).toHaveLength(1);
    const searchQuery = db.queries.find((q) => q.text.includes('LEFT JOIN venues v'))!;
    expect(searchQuery.text).toContain('COALESCE(e.end_date, e.start_date) < NOW()');
    expect(searchQuery.values.flat()).toContain('COMPLETED');
  });

  it('filters upcoming events by COALESCE(end_date, start_date) >= NOW() or NULL, excluding COMPLETED', async () => {
    const db = makeDb([], 0);
    const service = new EventsService(db as never);

    await service.search({ timeframe: 'upcoming', limit: 10 });
    const searchQuery = db.queries.find((q) => q.text.includes('LEFT JOIN venues v'))!;
    expect(searchQuery.text).toContain('COALESCE(e.end_date, e.start_date) >= NOW()');
    const statusesArg = searchQuery.values[1] as string[];
    expect(statusesArg).not.toContain('COMPLETED');
  });

  it('rejects event update when endDate is earlier than startDate', async () => {
    const db = {
      sql: jest.fn().mockResolvedValueOnce([{ id: 'e1', organizerId: 'u1', status: 'DRAFT' }])
    };
    const service = new EventsService(db as never);

    await expect(
      service.update(
        'e1',
        {
          startDate: new Date('2026-12-30T10:00:00Z'),
          endDate: new Date('2026-12-29T10:00:00Z')
        },
        'u1',
        UserRole.SUPER_ADMIN
      )
    ).rejects.toThrow(BadRequestException);
  });
});
