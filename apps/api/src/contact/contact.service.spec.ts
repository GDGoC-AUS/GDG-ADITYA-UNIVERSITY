import { ContactService } from './contact.service';

function makeMockDb(rows: unknown[] = []) {
  const sql = Object.assign(jest.fn().mockResolvedValue(rows), {
    json: jest.fn((v: unknown) => v)
  });
  return { sql, isConfigured: true };
}

describe('ContactService', () => {
  it('silently drops spam submissions when honeypot website field is populated', async () => {
    const db = makeMockDb();
    const emailService = { sendContactNotification: jest.fn() };
    const auditService = { log: jest.fn() };
    const service = new ContactService(db as never, emailService as never, auditService as never);

    const res = await service.submit({
      name: 'Bot',
      email: 'bot@spam.example',
      subject: 'Buy links',
      message: 'Spam message payload long enough',
      website: 'https://spam.example'
    });

    expect(res.success).toBe(true);
    expect(db.sql).not.toHaveBeenCalled();
  });

  it('persists legitimate contact messages', async () => {
    const db = makeMockDb([
      {
        id: 'msg-1',
        name: 'Student',
        email: 'student@adityauniversity.in',
        subject: 'Workshop question',
        message: 'When is the next workshop?'
      }
    ]);
    const emailService = {
      sendContactNotification: jest.fn().mockResolvedValue(undefined),
      sendContactAcknowledgement: jest.fn().mockResolvedValue(undefined)
    };
    const auditService = { log: jest.fn() };
    const service = new ContactService(db as never, emailService as never, auditService as never);

    const res = await service.submit({
      name: 'Student',
      email: 'student@adityauniversity.in',
      subject: 'Workshop question',
      message: 'When is the next workshop?'
    });

    expect(res.success).toBe(true);
    expect(res.id).toBe('msg-1');
    expect(db.sql).toHaveBeenCalledTimes(1);
  });
});
