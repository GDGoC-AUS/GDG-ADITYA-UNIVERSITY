import type { Metadata } from 'next';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { ColorBarRule } from '@/components/public/MotionPrimitives';

export const metadata: Metadata = {
  title: 'Privacy Policy — GDG on Campus Aditya University',
  description: 'Draft privacy policy describing data collection, cookies, and deletion requests.'
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />
      <main className="max-w-3xl mx-auto px-5 sm:px-8 py-16 lg:py-20 space-y-6">
        <div className="rounded-2xl border border-[#FBBC04] bg-[#FEF7E0] dark:bg-[#2a2310] px-4 py-3 text-xs font-medium text-[#704b00] dark:text-[#FBBC04]">
          Draft document pending final legal and university review before public launch.
        </div>
        <ColorBarRule className="w-16" />
        <h1 className="text-4xl font-bold tracking-[-0.03em]">Privacy Policy</h1>
        <p className="text-[15px] text-muted leading-relaxed">
          GDG on Campus — Aditya University collects only the information needed to operate free
          campus developer events, contact inquiries, and organizer administration.
        </p>
        <section className="rounded-2xl bg-surface border border-line p-6 space-y-2 text-sm text-muted leading-relaxed">
          <h2 className="text-base font-bold text-ink">Data We Collect</h2>
          <p>
            Event registrations store your full name, email address, department, academic year, and
            attendance status. Contact submissions store your name, email, subject, and message.
            Organizer accounts use HttpOnly session cookies for authentication only.
          </p>
        </section>
        <section className="rounded-2xl bg-surface border border-line p-6 space-y-2 text-sm text-muted leading-relaxed">
          <h2 className="text-base font-bold text-ink">Data Access &amp; Deletion</h2>
          <p>
            To request access to or deletion of your registration or contact data, email{' '}
            <a
              href="mailto:gdgaus.support@gmail.com"
              className="font-semibold text-[#4285F4] underline"
            >
              gdgaus.support@gmail.com
            </a>
            .
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
