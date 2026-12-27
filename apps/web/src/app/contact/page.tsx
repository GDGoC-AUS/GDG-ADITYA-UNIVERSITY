import React from 'react';
import { Mail, MapPin } from 'lucide-react';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { ContactForm } from '@/components/public/ContactForm';
import { getPublicSettings } from '@/lib/public-api';

export const dynamic = 'force-dynamic';

export default async function ContactPage() {
  const { siteProfile } = await getPublicSettings();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <main className="max-w-[1060px] mx-auto px-6 sm:px-8 py-14 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4285F4] dark:text-[#8AB4F8] mb-2">
                Get In Touch
              </p>
              <h1 className="text-4xl font-bold tracking-tight text-ink">Contact us</h1>
              <p className="mt-3 text-muted leading-relaxed">
                Have a question about upcoming events, want to propose a talk, sponsor a workshop,
                or share a student project? Send us a message.
              </p>
            </div>

            <div className="space-y-4 pt-2">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-2xl bg-[#E8F0FE] text-[#1967d2] dark:bg-[#1a2944] dark:text-[#8AB4F8] flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">Email</p>
                  <a
                    href={`mailto:${siteProfile.email}`}
                    className="text-sm font-medium text-[#1967d2] dark:text-[#8AB4F8] hover:underline"
                  >
                    {siteProfile.email}
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-2xl bg-[#E6F4EA] text-[#137333] dark:bg-[#142d1f] dark:text-[#81C995] flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Campus
                  </p>
                  <p className="text-sm font-medium text-ink">{siteProfile.location}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-3xl bg-surface border border-line p-6 sm:p-8 shadow-[0_8px_30px_rgba(15,23,42,0.04)] dark:shadow-none">
            <ContactForm />
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
