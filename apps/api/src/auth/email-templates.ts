// =============================================================================
// GDG on Campus — Aditya University
// Shared Transactional Email Template System (Single Source of Truth)
// =============================================================================
// Every template produces:
//   - Responsive, mobile-friendly HTML with inline CSS (Gmail/Outlook/Apple Mail)
//   - Clean plain-text fallback
//   - Strict HTML escaping for all dynamic inputs
//   - URL sanitization (allows only http:// and https://)
//   - Header-injection-safe subject lines
//   - Consistent GDG branding header, footer, and support contact details
// =============================================================================

export const EMAIL_TEMPLATE_VERSION = '1';

export type EmailTemplateName =
  | 'registration_confirmation'
  | 'registration_waitlisted'
  | 'waitlist_promoted'
  | 'registration_cancelled'
  | 'event_cancelled'
  | 'event_updated'
  | 'event_reminder'
  | 'admin_registration_notification'
  | 'admin_cancellation_notification'
  | 'contact_acknowledgement'
  | 'contact_notification'
  | 'email_verification'
  | 'password_reset'
  | 'admin_otp'
  | 'security_notification'
  | 'team_invitation'
  | 'notification';

export interface RenderedEmail {
  template: EmailTemplateName;
  subject: string;
  html: string;
  text: string;
  /** When true, worker redacts html_body/text_body after send or dead-letter. */
  sensitive: boolean;
}

export interface EmailBrandContext {
  siteUrl: string;
  supportEmail: string;
}

interface DetailRow {
  label: string;
  value: string;
}

interface BadgeSpec {
  label: string;
  tone: 'blue' | 'green' | 'amber' | 'red' | 'neutral';
}

interface LayoutOptions {
  preheader: string;
  heading: string;
  badge?: BadgeSpec;
  paragraphs: string[];
  details?: DetailRow[];
  callout?: { title: string; body: string; monospace?: boolean; tone?: 'blue' | 'amber' | 'red' };
  changes?: Array<{ field: string; from?: string; to: string }>;
  cta?: { label: string; url: string };
  secondaryLink?: { label: string; url: string };
  footerNote?: string;
  brand: EmailBrandContext;
}

const DEFAULT_SUPPORT_EMAIL = 'gdgaus.support@gmail.com';
const BRAND_NAME = 'GDG on Campus — Aditya University';

const BADGE_COLORS: Record<BadgeSpec['tone'], { bg: string; fg: string; border: string }> = {
  blue: { bg: '#E8F0FE', fg: '#1967D2', border: '#D2E3FC' },
  green: { bg: '#E6F4EA', fg: '#137333', border: '#CEEAD6' },
  amber: { bg: '#FEF7E0', fg: '#B06000', border: '#FEEFC3' },
  red: { bg: '#FCE8E6', fg: '#C5221F', border: '#FAD2CF' },
  neutral: { bg: '#F1F3F4', fg: '#3C4043', border: '#DADCE0' }
};

const CALLOUT_COLORS: Record<'blue' | 'amber' | 'red', { bg: string; border: string; fg: string }> =
  {
    blue: { bg: '#F4F8FE', border: '#4285F4', fg: '#1A3B6E' },
    amber: { bg: '#FFFBF0', border: '#FBBC05', fg: '#5F4300' },
    red: { bg: '#FEF3F2', border: '#EA4335', fg: '#7A1C16' }
  };

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeSubject(subject: string): string {
  return subject
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 200);
}

export function sanitizeUrl(rawUrl: string | undefined | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isValidEmailAddress(raw: string | undefined | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  if (/[\r\n\0]/.test(trimmed)) return false;
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(trimmed);
}

function normalizeBrand(brand?: Partial<EmailBrandContext>): EmailBrandContext {
  return {
    siteUrl: sanitizeUrl(brand?.siteUrl) || 'https://gdgaus.vercel.app',
    supportEmail:
      brand?.supportEmail && isValidEmailAddress(brand.supportEmail)
        ? brand.supportEmail.trim()
        : DEFAULT_SUPPORT_EMAIL
  };
}

function formatParagraphHtml(text: string): string {
  return `<p style="margin:0 0 14px;color:#3C4043;font-size:15px;line-height:1.6;">${escapeHtml(
    text
  ).replace(/\n/g, '<br />')}</p>`;
}

function renderEmailLayout(options: LayoutOptions): { html: string; text: string } {
  const brand = normalizeBrand(options.brand);
  const safeSiteUrl = escapeHtml(brand.siteUrl);
  const safeSupportEmail = escapeHtml(brand.supportEmail);
  const ctaUrl = options.cta ? sanitizeUrl(options.cta.url) : null;
  const secondaryUrl = options.secondaryLink ? sanitizeUrl(options.secondaryLink.url) : null;

  const badgeHtml = options.badge
    ? (() => {
        const c = BADGE_COLORS[options.badge.tone];
        return `<div style="margin:0 0 14px;">
          <span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:600;letter-spacing:0.2px;background:${c.bg};color:${c.fg};border:1px solid ${c.border};">${escapeHtml(
            options.badge.label
          )}</span>
        </div>`;
      })()
    : '';

  const detailsHtml =
    options.details && options.details.length > 0
      ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:18px 0;background:#F8F9FA;border:1px solid #E8EAED;border-radius:10px;border-collapse:separate;">
          ${options.details
            .map(
              (row, index) => `<tr>
                <td style="padding:${index === 0 ? '12px' : '8px'} 16px ${
                  index === options.details!.length - 1 ? '12px' : '8px'
                };color:#5F6368;font-size:13px;font-weight:600;vertical-align:top;width:36%;border-top:${
                  index === 0 ? '0' : '1px solid #E8EAED'
                };">${escapeHtml(row.label)}</td>
                <td style="padding:${index === 0 ? '12px' : '8px'} 16px ${
                  index === options.details!.length - 1 ? '12px' : '8px'
                };color:#202124;font-size:14px;vertical-align:top;word-break:break-word;border-top:${
                  index === 0 ? '0' : '1px solid #E8EAED'
                };">${escapeHtml(row.value)}</td>
              </tr>`
            )
            .join('')}
        </table>`
      : '';

  const calloutHtml = options.callout
    ? (() => {
        const c = CALLOUT_COLORS[options.callout.tone || 'blue'];
        const bodyStyle = options.callout.monospace
          ? `font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:26px;font-weight:700;letter-spacing:6px;color:${c.fg};margin:8px 0 0;`
          : `font-size:14px;line-height:1.55;color:${c.fg};margin:6px 0 0;`;
        return `<div style="margin:18px 0;padding:14px 16px;background:${c.bg};border-left:4px solid ${c.border};border-radius:8px;">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:${c.fg};">${escapeHtml(
            options.callout.title
          )}</div>
          <div style="${bodyStyle}">${escapeHtml(options.callout.body).replace(/\n/g, '<br />')}</div>
        </div>`;
      })()
    : '';

  const changesHtml =
    options.changes && options.changes.length > 0
      ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:18px 0;border:1px solid #E8EAED;border-radius:10px;border-collapse:separate;">
          <tr style="background:#F8F9FA;">
            <th align="left" style="padding:10px 14px;font-size:12px;color:#5F6368;font-weight:700;text-transform:uppercase;letter-spacing:0.4px;border-bottom:1px solid #E8EAED;">Detail</th>
            <th align="left" style="padding:10px 14px;font-size:12px;color:#5F6368;font-weight:700;text-transform:uppercase;letter-spacing:0.4px;border-bottom:1px solid #E8EAED;">Previous</th>
            <th align="left" style="padding:10px 14px;font-size:12px;color:#1967D2;font-weight:700;text-transform:uppercase;letter-spacing:0.4px;border-bottom:1px solid #E8EAED;">Updated</th>
          </tr>
          ${options.changes
            .map(
              (change, i) => `<tr>
                <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#202124;border-top:${
                  i === 0 ? '0' : '1px solid #E8EAED'
                };">${escapeHtml(change.field)}</td>
                <td style="padding:10px 14px;font-size:13px;color:#5F6368;border-top:${
                  i === 0 ? '0' : '1px solid #E8EAED'
                };">${escapeHtml(change.from || 'Not set')}</td>
                <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#137333;border-top:${
                  i === 0 ? '0' : '1px solid #E8EAED'
                };">${escapeHtml(change.to)}</td>
              </tr>`
            )
            .join('')}
        </table>`
      : '';

  const ctaHtml =
    options.cta && ctaUrl
      ? `<div style="margin:22px 0 8px;">
          <a href="${escapeHtml(ctaUrl)}" target="_blank" rel="noopener noreferrer"
             style="display:inline-block;padding:12px 22px;background:#1A73E8;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;border-radius:8px;">
            ${escapeHtml(options.cta.label)}
          </a>
        </div>
        <p style="margin:6px 0 14px;font-size:12px;line-height:1.5;color:#5F6368;word-break:break-all;">
          If the button does not work, copy and open this link: <a href="${escapeHtml(ctaUrl)}" style="color:#1A73E8;text-decoration:underline;">${escapeHtml(
            ctaUrl
          )}</a>
        </p>`
      : '';

  const secondaryHtml =
    options.secondaryLink && secondaryUrl
      ? `<p style="margin:12px 0 4px;font-size:13px;line-height:1.5;color:#5F6368;">
          ${escapeHtml(options.secondaryLink.label)}: <a href="${escapeHtml(secondaryUrl)}" style="color:#1A73E8;text-decoration:underline;">${escapeHtml(
            secondaryUrl
          )}</a>
        </p>`
      : '';

  const footerNoteText =
    options.footerNote || 'This is a transactional message from GDG on Campus — Aditya University.';

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="x-apple-disable-message-reformatting" />
    <title>${escapeHtml(options.heading)}</title>
  </head>
  <body style="margin:0;padding:0;background:#F1F3F4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#202124;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(
      options.preheader
    )}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#F1F3F4;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #DADCE0;">
            <tr>
              <td>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td width="25%" style="height:4px;background:#4285F4;font-size:0;line-height:0;">&nbsp;</td>
                    <td width="25%" style="height:4px;background:#EA4335;font-size:0;line-height:0;">&nbsp;</td>
                    <td width="25%" style="height:4px;background:#FBBC05;font-size:0;line-height:0;">&nbsp;</td>
                    <td width="25%" style="height:4px;background:#34A853;font-size:0;line-height:0;">&nbsp;</td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 28px 16px;border-bottom:1px solid #E8EAED;">
                <a href="${safeSiteUrl}" style="text-decoration:none;color:#202124;">
                  <div style="font-size:16px;font-weight:700;letter-spacing:-0.2px;color:#202124;">GDG on Campus</div>
                  <div style="font-size:12px;font-weight:500;color:#5F6368;margin-top:2px;">Aditya University &middot; Developer Community</div>
                </a>
              </td>
            </tr>
            <tr>
              <td style="padding:26px 28px 20px;">
                ${badgeHtml}
                <h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;font-weight:700;color:#202124;">${escapeHtml(
                  options.heading
                )}</h1>
                ${options.paragraphs.map(formatParagraphHtml).join('')}
                ${calloutHtml}
                ${detailsHtml}
                ${changesHtml}
                ${ctaHtml}
                ${secondaryHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px 22px;background:#F8F9FA;border-top:1px solid #E8EAED;">
                <p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#5F6368;">${escapeHtml(
                  footerNoteText
                )}</p>
                <p style="margin:0;font-size:12px;line-height:1.5;color:#5F6368;">
                  Need help? Contact <a href="mailto:${safeSupportEmail}" style="color:#1A73E8;text-decoration:none;">${safeSupportEmail}</a>
                  &middot; <a href="${safeSiteUrl}" style="color:#1A73E8;text-decoration:none;">${safeSiteUrl}</a>
                </p>
                <p style="margin:10px 0 0;font-size:11px;color:#80868B;">&copy; ${new Date().getUTCFullYear()} ${escapeHtml(
                  BRAND_NAME
                )}</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textParts: string[] = [BRAND_NAME, '', options.heading, ''];
  for (const p of options.paragraphs) {
    textParts.push(p, '');
  }
  if (options.callout) {
    textParts.push(`${options.callout.title}:`, options.callout.body, '');
  }
  if (options.details && options.details.length > 0) {
    for (const row of options.details) {
      textParts.push(`${row.label}: ${row.value}`);
    }
    textParts.push('');
  }
  if (options.changes && options.changes.length > 0) {
    textParts.push('Updated details:');
    for (const change of options.changes) {
      textParts.push(`- ${change.field}: ${change.from || 'Not set'} -> ${change.to}`);
    }
    textParts.push('');
  }
  if (options.cta && ctaUrl) {
    textParts.push(`${options.cta.label}: ${ctaUrl}`, '');
  }
  if (options.secondaryLink && secondaryUrl) {
    textParts.push(`${options.secondaryLink.label}: ${secondaryUrl}`, '');
  }
  textParts.push(
    '---',
    footerNoteText,
    `Support: ${brand.supportEmail}`,
    `Website: ${brand.siteUrl}`
  );

  return { html, text: textParts.join('\n') };
}

// =============================================================================
// 17 Version-Controlled Transactional Templates
// =============================================================================

export function renderRegistrationConfirmationEmail(
  input: {
    name: string;
    eventTitle: string;
    registrationNumber: string;
    eventDate?: string;
    venue?: string;
    eventMode?: string;
    eventUrl?: string;
    cancellationUrl?: string;
  },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const details: DetailRow[] = [
    { label: 'Event', value: input.eventTitle },
    { label: 'Registration #', value: input.registrationNumber },
    { label: 'Status', value: 'Confirmed' }
  ];
  if (input.eventDate) details.push({ label: 'Date & Time', value: input.eventDate });
  if (input.venue) details.push({ label: 'Venue', value: input.venue });
  if (input.eventMode) details.push({ label: 'Mode', value: input.eventMode });

  const { html, text } = renderEmailLayout({
    preheader: `Your registration for ${input.eventTitle} is confirmed (${input.registrationNumber}).`,
    heading: `You're registered for ${input.eventTitle}`,
    badge: { label: 'Confirmed', tone: 'green' },
    paragraphs: [
      `Hello ${input.name},`,
      `Your free registration for "${input.eventTitle}" is confirmed! Keep your registration number handy for check-in.`
    ],
    details,
    cta: input.eventUrl ? { label: 'View event details', url: input.eventUrl } : undefined,
    secondaryLink: input.cancellationUrl
      ? { label: 'Need to cancel your spot?', url: input.cancellationUrl }
      : undefined,
    footerNote:
      'Please keep this confirmation for event check-in. Do not share your personal cancellation link.',
    brand: normalizeBrand(brand)
  });

  return {
    template: 'registration_confirmation',
    subject: sanitizeSubject(
      `Registration confirmed: ${input.eventTitle} (${input.registrationNumber})`
    ),
    html,
    text,
    sensitive: Boolean(input.cancellationUrl)
  };
}

export function renderRegistrationWaitlistedEmail(
  input: {
    name: string;
    eventTitle: string;
    registrationNumber: string;
    eventDate?: string;
    venue?: string;
    eventUrl?: string;
    cancellationUrl?: string;
  },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const details: DetailRow[] = [
    { label: 'Event', value: input.eventTitle },
    { label: 'Registration #', value: input.registrationNumber },
    { label: 'Status', value: 'Waitlisted' }
  ];
  if (input.eventDate) details.push({ label: 'Date & Time', value: input.eventDate });
  if (input.venue) details.push({ label: 'Venue', value: input.venue });

  const { html, text } = renderEmailLayout({
    preheader: `You are on the waitlist for ${input.eventTitle} (${input.registrationNumber}).`,
    heading: `You're on the waitlist for ${input.eventTitle}`,
    badge: { label: 'Waitlisted', tone: 'amber' },
    paragraphs: [
      `Hello ${input.name},`,
      `The event "${input.eventTitle}" is currently at full capacity, so we have added you to the waitlist. If a seat opens up, we will automatically confirm your spot and email you right away.`
    ],
    details,
    cta: input.eventUrl ? { label: 'View event details', url: input.eventUrl } : undefined,
    secondaryLink: input.cancellationUrl
      ? { label: 'No longer able to attend? Leave the waitlist', url: input.cancellationUrl }
      : undefined,
    footerNote:
      'Waitlist spots are promoted in order of registration. Do not share your personal cancellation link.',
    brand: normalizeBrand(brand)
  });

  return {
    template: 'registration_waitlisted',
    subject: sanitizeSubject(`Waitlisted: ${input.eventTitle} (${input.registrationNumber})`),
    html,
    text,
    sensitive: Boolean(input.cancellationUrl)
  };
}

export function renderWaitlistPromotedEmail(
  input: {
    name: string;
    eventTitle: string;
    registrationNumber: string;
    eventDate?: string;
    venue?: string;
    eventMode?: string;
    eventUrl?: string;
  },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const details: DetailRow[] = [
    { label: 'Event', value: input.eventTitle },
    { label: 'Registration #', value: input.registrationNumber },
    { label: 'Status', value: 'Confirmed (Promoted from Waitlist)' }
  ];
  if (input.eventDate) details.push({ label: 'Date & Time', value: input.eventDate });
  if (input.venue) details.push({ label: 'Venue', value: input.venue });
  if (input.eventMode) details.push({ label: 'Mode', value: input.eventMode });

  const { html, text } = renderEmailLayout({
    preheader: `Good news! A spot opened up for ${input.eventTitle}. Your registration is now confirmed.`,
    heading: `A spot opened up for you!`,
    badge: { label: 'Confirmed', tone: 'green' },
    paragraphs: [
      `Hello ${input.name},`,
      `Great news! A seat became available for "${input.eventTitle}", and your registration has been automatically promoted from the waitlist to Confirmed.`
    ],
    details,
    cta: input.eventUrl ? { label: 'View event details', url: input.eventUrl } : undefined,
    footerNote:
      'If you can no longer attend, please contact us or use your original cancellation link so another student can join.',
    brand: normalizeBrand(brand)
  });

  return {
    template: 'waitlist_promoted',
    subject: sanitizeSubject(
      `Confirmed from waitlist: ${input.eventTitle} (${input.registrationNumber})`
    ),
    html,
    text,
    sensitive: false
  };
}

export function renderRegistrationCancelledEmail(
  input: {
    name: string;
    eventTitle: string;
    registrationNumber: string;
    eventUrl?: string;
  },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const { html, text } = renderEmailLayout({
    preheader: `Your registration (${input.registrationNumber}) for ${input.eventTitle} has been cancelled.`,
    heading: 'Registration cancelled',
    badge: { label: 'Cancelled', tone: 'neutral' },
    paragraphs: [
      `Hello ${input.name},`,
      `Your registration for "${input.eventTitle}" has been cancelled. If this was a mistake, you can register again while spots remain.`
    ],
    details: [
      { label: 'Event', value: input.eventTitle },
      { label: 'Registration #', value: input.registrationNumber },
      { label: 'Status', value: 'Cancelled' }
    ],
    cta: input.eventUrl ? { label: 'Return to event page', url: input.eventUrl } : undefined,
    brand: normalizeBrand(brand)
  });

  return {
    template: 'registration_cancelled',
    subject: sanitizeSubject(
      `Registration cancelled: ${input.eventTitle} (${input.registrationNumber})`
    ),
    html,
    text,
    sensitive: false
  };
}

export function renderEventCancelledEmail(
  input: {
    name: string;
    eventTitle: string;
    eventDate?: string;
    venue?: string;
    reason?: string;
    eventsUrl?: string;
  },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const normalizedBrand = normalizeBrand(brand);
  const details: DetailRow[] = [{ label: 'Event', value: input.eventTitle }];
  if (input.eventDate) details.push({ label: 'Scheduled Date', value: input.eventDate });
  if (input.venue) details.push({ label: 'Venue', value: input.venue });
  details.push({ label: 'Status', value: 'Cancelled' });

  const { html, text } = renderEmailLayout({
    preheader: `Important update: ${input.eventTitle} has been cancelled.`,
    heading: `Event cancelled: ${input.eventTitle}`,
    badge: { label: 'Event Cancelled', tone: 'red' },
    paragraphs: [
      `Hello ${input.name},`,
      `We regret to inform you that "${input.eventTitle}" has been cancelled. No action is needed from you regarding your registration.`
    ],
    callout: input.reason
      ? { title: 'Cancellation note', body: input.reason, tone: 'red' }
      : undefined,
    details,
    cta: {
      label: 'Browse upcoming events',
      url: input.eventsUrl || `${normalizedBrand.siteUrl}/events`
    },
    footerNote: 'We apologize for the inconvenience. Reach out if you have any questions.',
    brand: normalizedBrand
  });

  return {
    template: 'event_cancelled',
    subject: sanitizeSubject(`Event cancelled: ${input.eventTitle}`),
    html,
    text,
    sensitive: false
  };
}

export function renderEventUpdatedEmail(
  input: {
    name: string;
    eventTitle: string;
    changes: Array<{ field: string; from?: string; to: string }>;
    eventDate?: string;
    venue?: string;
    eventMode?: string;
    eventUrl?: string;
  },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const details: DetailRow[] = [{ label: 'Event', value: input.eventTitle }];
  if (input.eventDate) details.push({ label: 'Date & Time', value: input.eventDate });
  if (input.venue) details.push({ label: 'Venue', value: input.venue });
  if (input.eventMode) details.push({ label: 'Mode', value: input.eventMode });

  const { html, text } = renderEmailLayout({
    preheader: `Important logistics update for ${input.eventTitle}.`,
    heading: `Update for ${input.eventTitle}`,
    badge: { label: 'Event Updated', tone: 'blue' },
    paragraphs: [
      `Hello ${input.name},`,
      `Important details for "${input.eventTitle}" have changed. Please review the updated schedule and logistics below.`
    ],
    changes: input.changes,
    details,
    cta: input.eventUrl ? { label: 'View updated event page', url: input.eventUrl } : undefined,
    brand: normalizeBrand(brand)
  });

  return {
    template: 'event_updated',
    subject: sanitizeSubject(`Event update: ${input.eventTitle}`),
    html,
    text,
    sensitive: false
  };
}

export function renderEventReminderEmail(
  input: {
    name: string;
    eventTitle: string;
    eventDate: string;
    venue?: string;
    eventMode?: string;
    registrationNumber?: string;
    windowLabel?: string;
    eventUrl?: string;
  },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const label = input.windowLabel || 'soon';
  const details: DetailRow[] = [
    { label: 'Event', value: input.eventTitle },
    { label: 'Date & Time', value: input.eventDate }
  ];
  if (input.venue) details.push({ label: 'Venue', value: input.venue });
  if (input.eventMode) details.push({ label: 'Mode', value: input.eventMode });
  if (input.registrationNumber) {
    details.push({ label: 'Registration #', value: input.registrationNumber });
  }

  const { html, text } = renderEmailLayout({
    preheader: `Reminder: ${input.eventTitle} starts in ${label}.`,
    heading: `Reminder: ${input.eventTitle} starts in ${label}`,
    badge: { label: 'Reminder', tone: 'blue' },
    paragraphs: [
      `Hello ${input.name},`,
      `This is a friendly reminder that "${input.eventTitle}" starts in ${label}. Please arrive a few minutes early for smooth check-in.`
    ],
    details,
    cta: input.eventUrl ? { label: 'Open event details', url: input.eventUrl } : undefined,
    brand: normalizeBrand(brand)
  });

  return {
    template: 'event_reminder',
    subject: sanitizeSubject(`Reminder (${label}): ${input.eventTitle}`),
    html,
    text,
    sensitive: false
  };
}

export function renderAdminRegistrationNotificationEmail(
  input: {
    eventTitle: string;
    attendeeName: string;
    attendeeEmail: string;
    registrationNumber: string;
    status: string;
    department?: string;
    academicYear?: string;
  },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const normalizedBrand = normalizeBrand(brand);
  const details: DetailRow[] = [
    { label: 'Event', value: input.eventTitle },
    { label: 'Attendee', value: input.attendeeName },
    { label: 'Email', value: input.attendeeEmail },
    { label: 'Registration #', value: input.registrationNumber },
    { label: 'Status', value: input.status }
  ];
  if (input.department) details.push({ label: 'Department', value: input.department });
  if (input.academicYear) details.push({ label: 'Academic Year', value: input.academicYear });

  const { html, text } = renderEmailLayout({
    preheader: `New ${input.status.toLowerCase()} registration for ${input.eventTitle}.`,
    heading: `New registration: ${input.eventTitle}`,
    badge: {
      label: input.status,
      tone: input.status === 'WAITLISTED' ? 'amber' : 'green'
    },
    paragraphs: ['A new event registration has been recorded in the platform.'],
    details,
    cta: { label: 'Open admin dashboard', url: `${normalizedBrand.siteUrl}/admin/registrations` },
    footerNote: 'Internal organizer notification — GDG on Campus Aditya University.',
    brand: normalizedBrand
  });

  return {
    template: 'admin_registration_notification',
    subject: sanitizeSubject(`[Registration] ${input.eventTitle} — ${input.attendeeName}`),
    html,
    text,
    sensitive: false
  };
}

export function renderAdminCancellationNotificationEmail(
  input: {
    eventTitle: string;
    attendeeName: string;
    attendeeEmail: string;
    registrationNumber: string;
    promotedWaitlisted?: boolean;
    cancelledBy?: string;
  },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const normalizedBrand = normalizeBrand(brand);
  const details: DetailRow[] = [
    { label: 'Event', value: input.eventTitle },
    { label: 'Attendee', value: input.attendeeName },
    { label: 'Email', value: input.attendeeEmail },
    { label: 'Registration #', value: input.registrationNumber },
    {
      label: 'Waitlist Promoted',
      value: input.promotedWaitlisted ? 'Yes — next waitlisted student notified' : 'No'
    }
  ];
  if (input.cancelledBy) details.push({ label: 'Cancelled By', value: input.cancelledBy });

  const { html, text } = renderEmailLayout({
    preheader: `Registration cancelled for ${input.eventTitle} (${input.registrationNumber}).`,
    heading: `Registration cancelled: ${input.eventTitle}`,
    badge: { label: 'Cancelled', tone: 'neutral' },
    paragraphs: ['An event registration has been cancelled.'],
    details,
    cta: { label: 'View registrations', url: `${normalizedBrand.siteUrl}/admin/registrations` },
    footerNote: 'Internal organizer notification — GDG on Campus Aditya University.',
    brand: normalizedBrand
  });

  return {
    template: 'admin_cancellation_notification',
    subject: sanitizeSubject(`[Cancellation] ${input.eventTitle} — ${input.attendeeName}`),
    html,
    text,
    sensitive: false
  };
}

export function renderContactAcknowledgementEmail(
  input: { name: string; subject: string },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const normalizedBrand = normalizeBrand(brand);
  const { html, text } = renderEmailLayout({
    preheader: `We received your message about "${input.subject}".`,
    heading: 'We received your message',
    badge: { label: 'Received', tone: 'blue' },
    paragraphs: [
      `Hello ${input.name},`,
      `Thank you for contacting GDG on Campus — Aditya University. We received your message regarding "${input.subject}" and a chapter organizer will respond soon.`
    ],
    details: [{ label: 'Subject', value: input.subject }],
    cta: { label: 'Visit GDG Aditya University', url: normalizedBrand.siteUrl },
    brand: normalizedBrand
  });

  return {
    template: 'contact_acknowledgement',
    subject: sanitizeSubject(`We received your message: ${input.subject}`),
    html,
    text,
    sensitive: false
  };
}

export function renderContactNotificationEmail(
  input: { name: string; senderEmail: string; subject: string; message: string },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const normalizedBrand = normalizeBrand(brand);
  const { html, text } = renderEmailLayout({
    preheader: `New contact message from ${input.name}: ${input.subject}`,
    heading: 'New contact form submission',
    badge: { label: 'Contact Form', tone: 'blue' },
    paragraphs: ['A new message was submitted through the public contact form.'],
    details: [
      { label: 'From', value: `${input.name} <${input.senderEmail}>` },
      { label: 'Subject', value: input.subject }
    ],
    callout: { title: 'Message', body: input.message, tone: 'blue' },
    cta: { label: 'View messages in admin', url: `${normalizedBrand.siteUrl}/admin/contact` },
    footerNote: 'Reply directly to this email to respond to the sender.',
    brand: normalizedBrand
  });

  return {
    template: 'contact_notification',
    subject: sanitizeSubject(`[Contact] ${input.subject}`),
    html,
    text,
    sensitive: false
  };
}

export function renderEmailVerificationEmail(
  input: { name: string; verificationUrl: string },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const { html, text } = renderEmailLayout({
    preheader: 'Verify your email address for GDG on Campus — Aditya University.',
    heading: 'Verify your email address',
    badge: { label: 'Account Security', tone: 'blue' },
    paragraphs: [
      `Hello ${input.name},`,
      'Please confirm your email address using the button below to complete your account verification.'
    ],
    cta: { label: 'Verify email address', url: input.verificationUrl },
    footerNote: 'If you did not initiate this request, you can safely ignore this email.',
    brand: normalizeBrand(brand)
  });

  return {
    template: 'email_verification',
    subject: 'Verify your email — GDG on Campus Aditya University',
    html,
    text,
    sensitive: true
  };
}

export function renderPasswordResetEmail(
  input: { name: string; resetUrl: string; expiryMinutes?: number },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const expiry = input.expiryMinutes ?? 30;
  const { html, text } = renderEmailLayout({
    preheader: `Reset your password within ${expiry} minutes.`,
    heading: 'Reset your password',
    badge: { label: 'Password Reset', tone: 'amber' },
    paragraphs: [
      `Hello ${input.name},`,
      `We received a request to reset your password. Use the button below within ${expiry} minutes to choose a new password.`
    ],
    cta: { label: 'Reset password', url: input.resetUrl },
    footerNote:
      'If you did not request a password reset, no changes were made and you can safely ignore this email.',
    brand: normalizeBrand(brand)
  });

  return {
    template: 'password_reset',
    subject: 'Password reset — GDG on Campus Aditya University',
    html,
    text,
    sensitive: true
  };
}

export function renderAdminOtpEmail(
  input: { name: string; code: string; expiryMinutes: number },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const { html, text } = renderEmailLayout({
    preheader: `Your one-time verification code expires in ${input.expiryMinutes} minutes.`,
    heading: 'Your verification code',
    badge: { label: 'One-Time Code', tone: 'blue' },
    paragraphs: [
      `Hello ${input.name},`,
      `Use the verification code below to finish signing in. This code expires in ${input.expiryMinutes} minutes.`
    ],
    callout: {
      title: 'Verification Code',
      body: input.code,
      monospace: true,
      tone: 'blue'
    },
    footerNote:
      'Never share this code with anyone. If you did not try to sign in, secure your account immediately.',
    brand: normalizeBrand(brand)
  });

  return {
    template: 'admin_otp',
    subject: 'GDG on Campus Aditya University - Verification Code',
    html,
    text,
    sensitive: true
  };
}

export function renderSecurityNotificationEmail(
  input: { eventTitle: string; details: string; timestampIso?: string },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const ts = input.timestampIso || new Date().toISOString();
  const { html, text } = renderEmailLayout({
    preheader: `Security alert: ${input.eventTitle}`,
    heading: input.eventTitle,
    badge: { label: 'Security Alert', tone: 'red' },
    paragraphs: [
      'A security-relevant event occurred on the GDG on Campus — Aditya University platform.'
    ],
    callout: { title: 'Event details', body: input.details, tone: 'red' },
    details: [{ label: 'Timestamp (UTC)', value: ts }],
    footerNote: 'Security alerts cannot be disabled. Internal administrator notification.',
    brand: normalizeBrand(brand)
  });

  return {
    template: 'security_notification',
    subject: sanitizeSubject(`[Security] ${input.eventTitle}`),
    html,
    text,
    sensitive: false
  };
}

export function renderTeamInvitationEmail(
  input: {
    recipientName: string;
    senderName: string;
    teamName: string;
    eventTitle: string;
    message?: string;
    invitationUrl?: string;
  },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const normalizedBrand = normalizeBrand(brand);
  const details: DetailRow[] = [
    { label: 'Team', value: input.teamName },
    { label: 'Event', value: input.eventTitle },
    { label: 'Invited By', value: input.senderName }
  ];

  const { html, text } = renderEmailLayout({
    preheader: `${input.senderName} invited you to join team ${input.teamName}.`,
    heading: `You're invited to join ${input.teamName}`,
    badge: { label: 'Team Invitation', tone: 'blue' },
    paragraphs: [
      `Hello ${input.recipientName},`,
      `${input.senderName} has invited you to join team "${input.teamName}" for "${input.eventTitle}".`
    ],
    callout: input.message
      ? { title: `Message from ${input.senderName}`, body: input.message, tone: 'blue' }
      : undefined,
    details,
    cta: {
      label: 'Review invitation',
      url: input.invitationUrl || `${normalizedBrand.siteUrl}/events`
    },
    brand: normalizedBrand
  });

  return {
    template: 'team_invitation',
    subject: sanitizeSubject(`You're invited to join ${input.teamName}`),
    html,
    text,
    sensitive: false
  };
}

export function renderNotificationEmail(
  input: { name: string; title: string; message: string; actionUrl?: string },
  brand?: Partial<EmailBrandContext>
): RenderedEmail {
  const { html, text } = renderEmailLayout({
    preheader: input.title,
    heading: input.title,
    paragraphs: [`Hello ${input.name},`, input.message],
    cta: input.actionUrl ? { label: 'Open details', url: input.actionUrl } : undefined,
    brand: normalizeBrand(brand)
  });

  return {
    template: 'notification',
    subject: sanitizeSubject(input.title),
    html,
    text,
    sensitive: false
  };
}
