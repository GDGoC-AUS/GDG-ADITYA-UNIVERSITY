import { ContactService } from './contact.service';

describe('ContactService', () => {
  it('silently drops spam submissions when honeypot website field is populated', async () => {
    const prisma = { contactMessage: { create: jest.fn() } };
    const emailService = { sendContactNotification: jest.fn() };
    const auditService = { log: jest.fn() };
    const service = new ContactService(prisma as never, emailService as never, auditService as never);

    const res = await service.submit({
      name: 'Bot',
      email: 'bot@spam.example',
      subject: 'Buy links',
      message: 'Spam message payload long enough',
      website: 'https://spam.example'
    });

    expect(res.success).toBe(true);
    expect(prisma.contactMessage.create).not.toHaveBeenCalled();
  });

  it('persists legitimate contact messages', async () => {
    const prisma = {
      contactMessage: {
        create: jest.fn().mockResolvedValue({
          id: 'msg-1',
          name: 'Student',
          email: 'student@adityauniversity.in',
          subject: 'Workshop question',
          message: 'When is the next workshop?'
        })
      }
    };
    const emailService = { sendContactNotification: jest.fn().mockResolvedValue(undefined) };
    const auditService = { log: jest.fn() };
    const service = new ContactService(prisma as never, emailService as never, auditService as never);

    const res = await service.submit({
      name: 'Student',
      email: 'student@adityauniversity.in',
      subject: 'Workshop question',
      message: 'When is the next workshop?'
    });

    expect(res.success).toBe(true);
    expect(prisma.contactMessage.create).toHaveBeenCalledTimes(1);
  });
});
