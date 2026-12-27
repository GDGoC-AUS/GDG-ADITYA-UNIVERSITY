import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventStatus, RegistrationStatus, UserRole } from '@gdg/types';
import {
  renderAdminCancellationNotificationEmail,
  renderAdminOtpEmail,
  renderAdminRegistrationNotificationEmail,
  renderContactAcknowledgementEmail,
  renderContactNotificationEmail,
  renderEmailVerificationEmail,
  renderEventCancelledEmail,
  renderEventReminderEmail,
  renderEventUpdatedEmail,
  renderNotificationEmail,
  renderPasswordResetEmail,
  renderRegistrationCancelledEmail,
  renderRegistrationConfirmationEmail,
  renderRegistrationWaitlistedEmail,
  renderSecurityNotificationEmail,
  renderTeamInvitationEmail,
  renderWaitlistPromotedEmail,
  sanitizeSubject,
  sanitizeUrl
} from './email-templates';
import { EmailWorkerService } from './email-worker.service';
import { EmailWorkerController } from '../dashboard/email-worker.controller';
import { EmailService } from './email.service';
import { EventsService } from '../events/events.service';
import { PublicRegistrationsService } from '../registrations/public-registrations.service';
import { RegistrationsService } from '../registrations/registrations.service';

describe('Email Template System (17 templates)', () => {
  const brand = {
    siteUrl: 'https://gdgaus.vercel.app',
    supportEmail: 'gdgaus.support@gmail.com'
  };

  it('renders all 17 templates with responsive HTML, plain-text fallback, and GDG branding', () => {
    const rendered = [
      renderRegistrationConfirmationEmail(
        {
          name: 'Student',
          eventTitle: 'Cloud Jam',
          registrationNumber: 'CLOUD-123',
          eventDate: 'Jan 10, 2027',
          venue: 'Main Auditorium',
          eventUrl: 'https://gdgaus.vercel.app/events/cloud-jam',
          cancellationUrl: 'https://gdgaus.vercel.app/events/cloud-jam?cancel=CLOUD-123&token=abc'
        },
        brand
      ),
      renderRegistrationWaitlistedEmail(
        { name: 'Student', eventTitle: 'Cloud Jam', registrationNumber: 'CLOUD-124' },
        brand
      ),
      renderWaitlistPromotedEmail(
        { name: 'Student', eventTitle: 'Cloud Jam', registrationNumber: 'CLOUD-124' },
        brand
      ),
      renderRegistrationCancelledEmail(
        { name: 'Student', eventTitle: 'Cloud Jam', registrationNumber: 'CLOUD-123' },
        brand
      ),
      renderEventCancelledEmail(
        { name: 'Student', eventTitle: 'Cloud Jam', reason: 'Weather alert' },
        brand
      ),
      renderEventUpdatedEmail(
        {
          name: 'Student',
          eventTitle: 'Cloud Jam',
          changes: [{ field: 'Venue', from: 'Hall A', to: 'Hall B' }]
        },
        brand
      ),
      renderEventReminderEmail(
        {
          name: 'Student',
          eventTitle: 'Cloud Jam',
          eventDate: 'Jan 10, 2027',
          windowLabel: '24 hours'
        },
        brand
      ),
      renderAdminRegistrationNotificationEmail(
        {
          eventTitle: 'Cloud Jam',
          attendeeName: 'Student',
          attendeeEmail: 'student@adityauniversity.in',
          registrationNumber: 'CLOUD-123',
          status: 'CONFIRMED'
        },
        brand
      ),
      renderAdminCancellationNotificationEmail(
        {
          eventTitle: 'Cloud Jam',
          attendeeName: 'Student',
          attendeeEmail: 'student@adityauniversity.in',
          registrationNumber: 'CLOUD-123',
          promotedWaitlisted: true
        },
        brand
      ),
      renderContactAcknowledgementEmail({ name: 'Student', subject: 'Question' }, brand),
      renderContactNotificationEmail(
        {
          name: 'Student',
          senderEmail: 'student@adityauniversity.in',
          subject: 'Question',
          message: 'Hello organizers!'
        },
        brand
      ),
      renderEmailVerificationEmail(
        { name: 'Student', verificationUrl: 'https://gdgaus.vercel.app/verify?t=xyz' },
        brand
      ),
      renderPasswordResetEmail(
        { name: 'Student', resetUrl: 'https://gdgaus.vercel.app/reset?t=xyz' },
        brand
      ),
      renderAdminOtpEmail({ name: 'Admin', code: '123456', expiryMinutes: 10 }, brand),
      renderSecurityNotificationEmail(
        { eventTitle: 'Failed logins', details: 'Repeated attempts' },
        brand
      ),
      renderTeamInvitationEmail(
        {
          recipientName: 'Member',
          senderName: 'Leader',
          teamName: 'Cloud Crew',
          eventTitle: 'Hackathon'
        },
        brand
      ),
      renderNotificationEmail({ name: 'Student', title: 'Update', message: 'Hello!' }, brand)
    ];

    expect(rendered).toHaveLength(17);
    const names = new Set(rendered.map((r) => r.template));
    expect(names.size).toBe(17);

    for (const email of rendered) {
      expect(email.html).toContain('<!doctype html>');
      expect(email.html).toContain('GDG on Campus');
      expect(email.html).toContain('gdgaus.support@gmail.com');
      expect(email.text.length).toBeGreaterThan(20);
      expect(email.text).toContain('gdgaus.support@gmail.com');
      expect(email.subject.length).toBeGreaterThan(3);
    }

    // Sensitive templates redact stored bodies after dispatch
    expect(rendered[0].sensitive).toBe(true); // confirmation with cancel link
    expect(rendered[11].sensitive).toBe(true); // verification
    expect(rendered[12].sensitive).toBe(true); // password reset
    expect(rendered[13].sensitive).toBe(true); // admin OTP
  });

  it('escapes HTML/XSS payloads, blocks javascript: URLs, and strips CRLF from subjects', () => {
    const email = renderEventCancelledEmail(
      {
        name: '<script>alert(1)</script>',
        eventTitle: 'Test "Event" & <b>Bold</b>',
        reason: '<img src=x onerror=alert(2)>',
        eventsUrl: 'javascript:alert(3)'
      },
      brand
    );

    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(email.html).toContain('&lt;img src=x onerror=alert(2)&gt;');
    expect(email.html).not.toContain('javascript:');
    expect(sanitizeUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeUrl('data:text/html,<script>')).toBeNull();
    expect(sanitizeUrl('https://gdgaus.vercel.app/events')).toBe(
      'https://gdgaus.vercel.app/events'
    );
    expect(sanitizeSubject('Hello\r\nBcc: evil@example.com')).toBe('Hello Bcc: evil@example.com');
  });
});

describe('EmailWorkerService (24h & 2h reminders) & EmailWorkerController', () => {
  it('enqueues 24h and 2h reminders using the tightest matching window and dedup keys', async () => {
    const now = new Date('2026-12-28T10:00:00.000Z');
    const eventIn20h = {
      id: 'evt-24',
      title: 'Workshop A',
      slug: 'workshop-a',
      mode: 'OFFLINE',
      startDate: new Date(now.getTime() + 20 * 3600_000),
      venueText: 'Hall A',
      venueName: null
    };
    const eventIn1h = {
      id: 'evt-2',
      title: 'Workshop B',
      slug: 'workshop-b',
      mode: 'ONLINE',
      startDate: new Date(now.getTime() + 1 * 3600_000),
      venueText: 'Google Meet',
      venueName: null
    };

    const sql = jest
      .fn()
      .mockResolvedValueOnce([eventIn20h, eventIn1h])
      .mockResolvedValueOnce([
        {
          id: 'reg-24',
          registrationNumber: 'WSA-001',
          email: 'a@adityauniversity.in',
          name: 'Student A',
          createdAt: new Date(now.getTime() - 2 * 3600_000)
        }
      ])
      .mockResolvedValueOnce([
        {
          id: 'reg-2',
          registrationNumber: 'WSB-001',
          email: 'b@adityauniversity.in',
          name: 'Student B',
          createdAt: new Date(now.getTime() - 4 * 3600_000)
        }
      ]);

    const config = {
      get: jest.fn((key: string) => {
        if (key === 'emailReminderWindowsHours') return [24, 2];
        if (key === 'siteUrl') return 'https://gdgaus.vercel.app';
        if (key === 'supportEmail') return 'gdgaus.support@gmail.com';
        return undefined;
      })
    } as unknown as ConfigService;

    const emailService = new EmailService(config);
    const enqueueSpy = jest
      .spyOn(emailService, 'enqueue')
      .mockResolvedValueOnce({ enqueued: true, duplicate: false, logId: 'log-24' })
      .mockResolvedValueOnce({ enqueued: false, duplicate: true });

    const worker = new EmailWorkerService(
      { isConfigured: true, sql } as never,
      emailService,
      config
    );
    const summary = await worker.enqueueDueEventReminders(now);

    expect(summary).toEqual({
      windowsHours: [24, 2],
      eventsChecked: 2,
      enqueued: 1,
      duplicates: 1
    });
    expect(enqueueSpy.mock.calls[0][0].idempotencyKey).toBe('reminder:evt-24:24h:reg-24');
    expect(enqueueSpy.mock.calls[1][0].idempotencyKey).toBe('reminder:evt-2:2h:reg-2');
  });

  it('fails closed when EMAIL_WORKER_SECRET is missing or invalid', async () => {
    const workerService = { run: jest.fn().mockResolvedValue({ ranAt: 'now' }) };
    const unconfigured = new EmailWorkerController(
      { get: jest.fn().mockReturnValue(undefined) } as never,
      workerService as never
    );
    await expect(unconfigured.runWorker('secret', undefined)).rejects.toThrow(
      ServiceUnavailableException
    );

    const configured = new EmailWorkerController(
      { get: jest.fn().mockReturnValue('super-secret-token') } as never,
      workerService as never
    );
    await expect(configured.runWorker('wrong-token', undefined)).rejects.toThrow(
      UnauthorizedException
    );
    await expect(configured.runWorker(undefined, undefined)).rejects.toThrow(UnauthorizedException);

    const ok = await configured.runWorker('super-secret-token', undefined);
    expect(ok).toEqual({ ranAt: 'now' });
    expect(workerService.run).toHaveBeenCalledTimes(1);

    const okBearer = await configured.runWorker(undefined, 'Bearer super-secret-token');
    expect(okBearer).toEqual({ ranAt: 'now' });
  });
});

describe('Transactional Application Event Wiring', () => {
  it('cancelPublic() enqueues cancellation, admin alert, and waitlist promotion in one txn', async () => {
    const tx = jest
      .fn()
      .mockResolvedValueOnce([
        {
          id: 'reg-c',
          eventId: 'evt-1',
          registrationNumber: 'CLOUD-001',
          status: RegistrationStatus.CONFIRMED,
          attendeeName: 'Alice',
          attendeeEmail: 'alice@adityauniversity.in',
          eventTitle: 'Cloud Jam',
          eventSlug: 'cloud-jam',
          eventMode: 'OFFLINE',
          eventStartDate: new Date(),
          eventVenueText: 'Auditorium',
          eventStatus: EventStatus.REGISTRATION_OPEN
        }
      ])
      .mockResolvedValueOnce([]) // update cancelled
      .mockResolvedValueOnce([
        {
          id: 'reg-w',
          registrationNumber: 'CLOUD-002',
          name: 'Bob',
          email: 'bob@adityauniversity.in'
        }
      ])
      .mockResolvedValueOnce([]); // promote waitlisted

    const db = {
      withTransaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx))
    };
    const config = {
      get: jest.fn((k: string) =>
        k === 'siteUrl'
          ? 'https://gdgaus.vercel.app'
          : k === 'adminEmail'
            ? 'gdgaus.admin@gmail.com'
            : undefined
      )
    } as unknown as ConfigService;
    const emailService = new EmailService(config);
    const enqueueSpy = jest
      .spyOn(emailService, 'enqueue')
      .mockResolvedValue({ enqueued: true, duplicate: false });
    const flushSpy = jest.spyOn(emailService, 'triggerOutboxFlush').mockImplementation(() => {});

    const service = new PublicRegistrationsService(
      db as never,
      emailService,
      { log: jest.fn() } as never,
      config
    );
    const result = await service.cancelPublic({
      registrationNumber: 'CLOUD-001',
      token: 'raw-token'
    });

    expect(result.promotedWaitlisted).toBe(true);
    expect(enqueueSpy.mock.calls.map((c) => c[0].template)).toEqual([
      'registration_cancelled',
      'admin_cancellation_notification',
      'waitlist_promoted'
    ]);
    expect(flushSpy).toHaveBeenCalledTimes(1);
  });

  it('RegistrationsService.cancel() promotes waitlisted attendee and queues all 3 emails', async () => {
    const sql = jest.fn().mockResolvedValueOnce([
      {
        id: 'reg-auth-1',
        userId: 'user-1',
        status: RegistrationStatus.CONFIRMED,
        registrationNumber: 'EVT-000001',
        attendeeName: 'Alice',
        attendeeEmail: 'alice@adityauniversity.in',
        eventId: 'evt-1',
        eventTitle: 'DevFest',
        eventSlug: 'devfest',
        eventMode: 'OFFLINE',
        eventStartDate: new Date(),
        eventVenueText: 'Main Hall',
        organizerId: 'org-1',
        eventStatus: EventStatus.PUBLISHED
      }
    ]);
    const tx = jest
      .fn()
      .mockResolvedValueOnce([{ id: 'reg-auth-1', status: RegistrationStatus.CANCELLED }])
      .mockResolvedValueOnce([]) // cancel tickets
      .mockResolvedValueOnce([
        {
          id: 'reg-wait-1',
          registrationNumber: 'EVT-000002',
          name: 'Charlie',
          email: 'charlie@adityauniversity.in'
        }
      ])
      .mockResolvedValueOnce([]); // promote waitlisted

    const db = {
      sql,
      withTransaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx))
    };
    const config = {
      get: jest.fn((k: string) =>
        k === 'siteUrl'
          ? 'https://gdgaus.vercel.app'
          : k === 'adminEmail'
            ? 'gdgaus.admin@gmail.com'
            : undefined
      )
    } as unknown as ConfigService;
    const emailService = new EmailService(config);
    const enqueueSpy = jest
      .spyOn(emailService, 'enqueue')
      .mockResolvedValue({ enqueued: true, duplicate: false });
    jest.spyOn(emailService, 'triggerOutboxFlush').mockImplementation(() => {});

    const service = new RegistrationsService(db as never, emailService);
    const res = await service.cancel('reg-auth-1', 'user-1', UserRole.PARTICIPANT);

    expect(res.status).toBe(RegistrationStatus.CANCELLED);
    expect(enqueueSpy.mock.calls.map((c) => c[0].template)).toEqual([
      'registration_cancelled',
      'admin_cancellation_notification',
      'waitlist_promoted'
    ]);
  });

  it('EventsService.updateStatus(CANCELLED) queues individual student cancellation emails + admin summary', async () => {
    const sql = jest.fn().mockResolvedValueOnce([
      {
        id: 'evt-1',
        title: 'AI Study Jam',
        organizerId: 'org-1',
        status: EventStatus.REGISTRATION_OPEN,
        startDate: new Date(),
        venueText: 'Lab 1'
      }
    ]);
    const tx = Object.assign(
      jest
        .fn()
        .mockResolvedValueOnce([{ id: 'evt-1', status: EventStatus.CANCELLED }])
        .mockResolvedValueOnce([
          { id: 'reg-1', email: 's1@adityauniversity.in', name: 'S1' },
          { id: 'reg-2', email: 's2@adityauniversity.in', name: 'S2' }
        ]),
      { unsafe: jest.fn((s: string) => s) }
    );
    const db = {
      sql,
      withTransaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx))
    };
    const config = {
      get: jest.fn((k: string) =>
        k === 'adminEmail' ? 'gdgaus.admin@gmail.com' : 'https://gdgaus.vercel.app'
      )
    } as unknown as ConfigService;
    const emailService = new EmailService(config);
    const enqueueSpy = jest
      .spyOn(emailService, 'enqueue')
      .mockResolvedValue({ enqueued: true, duplicate: false });
    jest.spyOn(emailService, 'triggerOutboxFlush').mockImplementation(() => {});

    const service = new EventsService(db as never, emailService);
    await service.updateStatus('evt-1', EventStatus.CANCELLED, 'org-1', UserRole.ORGANIZER);

    expect(enqueueSpy).toHaveBeenCalledTimes(3);
    expect(enqueueSpy.mock.calls[0][0].to).toBe('s1@adityauniversity.in');
    expect(enqueueSpy.mock.calls[0][0].idempotencyKey).toBe('event-cancel:evt-1:reg-1');
    expect(enqueueSpy.mock.calls[1][0].to).toBe('s2@adityauniversity.in');
    expect(enqueueSpy.mock.calls[1][0].idempotencyKey).toBe('event-cancel:evt-1:reg-2');
    expect(enqueueSpy.mock.calls[2][0].to).toBe('gdgaus.admin@gmail.com');
    expect(enqueueSpy.mock.calls[2][0].idempotencyKey).toBe('event-cancel-admin:evt-1');
  });

  it('EventsService.update() notifies only on meaningful logistics changes and skips internal edits', async () => {
    const startDate = new Date('2027-01-10T10:00:00.000Z');
    const makeService = (updatedRow: Record<string, unknown>, activeRegs: unknown[] = []) => {
      const sql = jest
        .fn()
        .mockResolvedValueOnce([
          {
            id: 'evt-1',
            title: 'AI Study Jam',
            slug: 'ai-study-jam',
            organizerId: 'org-1',
            status: EventStatus.REGISTRATION_OPEN,
            mode: 'OFFLINE',
            startDate,
            endDate: null,
            venueText: 'Hall A',
            venueId: null,
            archivedAt: null
          }
        ])
        .mockResolvedValue([]);
      const tx = Object.assign(
        jest.fn((strings: TemplateStringsArray) => {
          const q = strings.join(' ').trim();
          if (q.startsWith('UPDATE events')) return Promise.resolve([updatedRow]);
          if (q.includes('FROM registrations r')) return Promise.resolve(activeRegs);
          if (q.includes('FROM venues')) return Promise.resolve([]);
          return q; // column identifier fragment e.g. tx`title`
        }),
        { unsafe: jest.fn((s: string) => s) }
      );
      const db = {
        sql,
        withTransaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx))
      };
      const config = {
        get: jest.fn(() => 'https://gdgaus.vercel.app')
      } as unknown as ConfigService;
      const emailService = new EmailService(config);
      const enqueueSpy = jest
        .spyOn(emailService, 'enqueue')
        .mockResolvedValue({ enqueued: true, duplicate: false });
      jest.spyOn(emailService, 'triggerOutboxFlush').mockImplementation(() => {});
      return { service: new EventsService(db as never, emailService), enqueueSpy };
    };

    // Unrelated internal edit (isFeatured) -> zero emails
    const internal = makeService({
      id: 'evt-1',
      title: 'AI Study Jam',
      slug: 'ai-study-jam',
      organizerId: 'org-1',
      mode: 'OFFLINE',
      startDate,
      endDate: null,
      venueText: 'Hall A',
      venueId: null
    });
    await internal.service.update('evt-1', { isFeatured: true }, 'org-1', UserRole.ORGANIZER);
    expect(internal.enqueueSpy).not.toHaveBeenCalled();

    // Meaningful logistics change (venueText + mode) -> event_updated enqueued
    const logistics = makeService(
      {
        id: 'evt-1',
        title: 'AI Study Jam',
        slug: 'ai-study-jam',
        organizerId: 'org-1',
        mode: 'HYBRID',
        startDate,
        endDate: null,
        venueText: 'Auditorium B',
        venueId: null
      },
      [{ id: 'reg-1', email: 's1@adityauniversity.in', name: 'S1' }]
    );
    await logistics.service.update(
      'evt-1',
      { venueText: 'Auditorium B', mode: 'HYBRID' as never },
      'org-1',
      UserRole.ORGANIZER
    );
    expect(logistics.enqueueSpy).toHaveBeenCalledTimes(1);
    expect(logistics.enqueueSpy.mock.calls[0][0].template).toBe('event_updated');
    expect(logistics.enqueueSpy.mock.calls[0][0].idempotencyKey).toMatch(
      /^event-update:evt-1:[0-9a-f]{12}:reg-1$/
    );
  });
});
