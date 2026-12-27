import type { Metadata } from 'next';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { ColorBarRule } from '@/components/public/MotionPrimitives';

export const metadata: Metadata = {
  title: 'Terms of Service — GDG on Campus Aditya University',
  description: 'Draft terms of service for the GDG on Campus Aditya University community platform.'
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />
      <main className="max-w-3xl mx-auto px-5 sm:px-8 py-16 lg:py-20 space-y-6">
        <div className="rounded-2xl border border-[#FBBC04] bg-[#FEF7E0] dark:bg-[#2a2310] px-4 py-3 text-xs font-medium text-[#704b00] dark:text-[#FBBC04]">
          Draft document pending final legal and university review before public launch.
        </div>
        <ColorBarRule className="w-16" />
        <h1 className="text-4xl font-bold tracking-[-0.03em]">Terms of Service</h1>
        <p className="text-[15px] text-muted leading-relaxed">
          This platform is operated for free educational community activities at Aditya University.
          No event fees, paid plans, or subscriptions are charged.
        </p>
        <section className="rounded-2xl bg-surface border border-line p-6 space-y-2 text-sm text-muted leading-relaxed">
          <h2 className="text-base font-bold text-ink">Acceptable Use</h2>
          <p>
            Participants agree to provide accurate registration details, follow chapter community
            guidelines at events, and avoid abusive automated submissions or unauthorized access
            attempts.
          </p>
        </section>
        <section className="rounded-2xl bg-surface border border-line p-6 space-y-2 text-sm text-muted leading-relaxed">
          <h2 className="text-base font-bold text-ink">Contact</h2>
          <p>
            Questions about these terms may be sent to{' '}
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
