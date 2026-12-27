import type { Metadata } from 'next';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';

export const metadata: Metadata = {
  title: 'Privacy Policy — GDG on Campus Aditya University',
  description: 'Draft privacy policy describing data collection, cookies, and deletion requests.'
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />
      <main className="max-w-3xl mx-auto px-6 py-16 space-y-6">
        <div className="rounded-2xl border border-line bg-[#FEF7E0]/60 dark:bg-[#352a14]/60 px-4 py-3 text-xs text-[#9a5700] dark:text-[#FDD663]">
          Draft document pending final legal and university review before public launch.
        </div>
        <h1 className="text-3xl font-bold tracking-tight">Privacy Policy</h1>
        <p className="text-sm text-muted leading-relaxed">
          GDG on Campus — Aditya University collects only the information needed to operate free
          campus developer events, contact inquiries, and organizer administration.
        </p>
        <section className="space-y-2 text-sm text-muted leading-relaxed">
          <h2 className="text-base font-semibold text-ink">Data We Collect</h2>
          <p>
            Event registrations store your full name, email address, department, academic year, and
            attendance status. Contact submissions store your name, email, subject, and message.
            Organizer accounts use HttpOnly session cookies for authentication only.
          </p>
        </section>
        <section className="space-y-2 text-sm text-muted leading-relaxed">
          <h2 className="text-base font-semibold text-ink">Data Access &amp; Deletion</h2>
          <p>
            To request access to or deletion of your registration or contact data, email{' '}
            <a
              href="mailto:gdgaus.support@gmail.com"
              className="text-[#1967d2] dark:text-[#8AB4F8] underline"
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
