import React from 'react';
import { Mail, MapPin } from 'lucide-react';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { ContactForm } from '@/components/public/ContactForm';
import { ColorBarRule } from '@/components/public/MotionPrimitives';
import { getPublicSettings } from '@/lib/public-api';

export const dynamic = 'force-dynamic';

export default async function ContactPage() {
  const { siteProfile } = await getPublicSettings();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <section className="gdg-editorial-grid border-b border-line">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 py-14 lg:py-20">
          <div className="max-w-2xl space-y-4">
            <div className="flex items-center gap-3">
              <ColorBarRule className="w-16" />
              <span className="font-mono text-xs uppercase tracking-[0.14em] text-[#4285F4] font-semibold">
                Get In Touch
              </span>
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-[-0.04em] text-ink leading-[1.06]">
              Contact our chapter
            </h1>
            <p className="text-base sm:text-lg text-muted">
              Have a question about upcoming events, want to propose a talk, sponsor a workshop, or
              share a student project? Send us a message.
            </p>
          </div>
        </div>
      </section>

      <main className="max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 py-12 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl bg-surface border border-line p-6 flex items-start gap-4">
              <span className="w-11 h-11 rounded-xl bg-[#4285F4] text-white flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Email
                </p>
                <a
                  href={`mailto:${siteProfile.email}`}
                  className="text-sm font-semibold text-ink hover:text-[#4285F4] break-all transition-colors"
                >
                  {siteProfile.email}
                </a>
                <p className="text-xs text-muted mt-1">
                  Replies typically within 1–2 business days.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-surface border border-line p-6 flex items-start gap-4">
              <span className="w-11 h-11 rounded-xl bg-[#34A853] text-white flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" />
              </span>
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Campus
                </p>
                <p className="text-sm font-semibold text-ink">{siteProfile.location}</p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#141517] text-white border border-[#2A2D34] p-6 space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#FBBC04]">
                Open Collaboration
              </p>
              <p className="text-sm text-[#C4C9D4] leading-relaxed">
                Student speakers, open-source maintainers, design mentors, and university clubs are
                always welcome to collaborate with us.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-3xl bg-surface border-2 border-line p-6 sm:p-8">
            <h2 className="text-xl font-bold text-ink mb-6">Send a message</h2>
            <ContactForm />
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
