import React from 'react';
import { Code2, Compass, Layers, Users } from 'lucide-react';
import { GlassLinkButton } from '@/components/shared/GlassLinkButton';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { FaqAccordion } from '@/components/public/FaqAccordion';
import { getPublicSettings } from '@/lib/public-api';

export const dynamic = 'force-dynamic';

export default async function AboutPage() {
  const { faqs, siteProfile } = await getPublicSettings();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <main className="max-w-[1040px] mx-auto px-6 sm:px-8 py-16 lg:py-20 space-y-20">
        {/* Intro */}
        <section className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4285F4] dark:text-[#8AB4F8] mb-3">
            About Us
          </p>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-ink leading-[1.1]">
            Google Developer Groups on Campus — Aditya University
          </h1>
          <p className="mt-6 text-lg text-muted leading-relaxed">
            We are a student-led university chapter dedicated to helping learners bridge the gap
            between theory and practice. Through free hands-on workshops, technical talks, study
            jams, and collaborative builds, students grow practical skills alongside a welcoming
            peer network.
          </p>
        </section>

        {/* Mission & Pillars */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[
            {
              icon: Compass,
              color: 'bg-[#E8F0FE] text-[#1967d2] dark:bg-[#1a2944] dark:text-[#8AB4F8]',
              title: 'Chapter Mission',
              body: 'Make modern developer education accessible, practical, and inclusive for every student on campus regardless of prior experience or academic year.'
            },
            {
              icon: Code2,
              color: 'bg-[#FCE8E6] text-[#c5221f] dark:bg-[#3a1c1c] dark:text-[#F28B82]',
              title: 'Hands-On Learning',
              body: 'Focus on building working code rather than passive slides — from web and mobile apps to cloud deployments and applied AI workflows.'
            },
            {
              icon: Users,
              color: 'bg-[#E6F4EA] text-[#137333] dark:bg-[#142d1f] dark:text-[#81C995]',
              title: 'Community & Collaboration',
              body: 'Connect developers, designers, writers, and organizers to ship open-source projects, share lessons learned, and mentor newer students.'
            },
            {
              icon: Layers,
              color: 'bg-[#FEF7E0] text-[#9a5700] dark:bg-[#352a14] dark:text-[#FDD663]',
              title: 'Technologies We Cover',
              body: 'TypeScript, Next.js, Node.js, Android, Flutter, Kotlin, Google Cloud, Firebase, Python, Machine Learning, UI/UX Systems, and DevOps.'
            }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-3xl bg-surface border border-line p-7 space-y-3 shadow-[0_2px_12px_rgba(15,23,42,0.03)] dark:shadow-none"
              >
                <span
                  className={`w-10 h-10 rounded-2xl inline-flex items-center justify-center ${item.color}`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <h2 className="text-xl font-bold text-ink">{item.title}</h2>
                <p className="text-sm text-muted leading-relaxed">{item.body}</p>
              </div>
            );
          })}
        </section>

        {/* Activities */}
        <section className="rounded-3xl bg-surface border border-line p-8 sm:p-10 shadow-[0_2px_12px_rgba(15,23,42,0.03)] dark:shadow-none">
          <h2 className="text-2xl font-bold text-ink">Community Activities</h2>
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm text-muted">
            <div>
              <h3 className="font-semibold text-ink mb-1.5">Technical Workshops</h3>
              <p className="leading-relaxed">
                Guided coding sessions where participants build a real feature or deploy an app
                during the session.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-ink mb-1.5">Speaker Sessions & Panels</h3>
              <p className="leading-relaxed">
                Industry engineers, alumni, and student speakers sharing architecture lessons and
                career guidance.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-ink mb-1.5">Hackathons & Project Sprints</h3>
              <p className="leading-relaxed">
                Team-based innovation weekends focused on solving campus and community problems with
                open-source code.
              </p>
            </div>
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <GlassLinkButton
              href="/events"
              size="md"
              material="tinted"
              className="bg-[#1a73e8] text-white"
            >
              Browse Events
            </GlassLinkButton>
            <GlassLinkButton
              href="/team"
              size="md"
              material="tinted"
              className="bg-surface-muted text-ink border border-line"
            >
              Meet Our Team
            </GlassLinkButton>
          </div>
          <p className="mt-6 text-xs text-muted">
            Questions or feedback? Reach us at{' '}
            <a
              href={`mailto:${siteProfile.email}`}
              className="font-medium text-[#1967d2] dark:text-[#8AB4F8] hover:underline"
            >
              {siteProfile.email}
            </a>
            .
          </p>
        </section>

        {/* FAQs */}
        <section>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#137333] dark:text-[#81C995] mb-2">
            FAQ
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-ink mb-6">
            Frequently Asked Questions
          </h2>
          <FaqAccordion faqs={faqs} />
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
