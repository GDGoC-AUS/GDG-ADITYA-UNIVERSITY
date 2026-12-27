import React from 'react';
import Link from 'next/link';
import { ArrowRight, Code2, Compass, Layers, Users } from 'lucide-react';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { FaqAccordion } from '@/components/public/FaqAccordion';
import { ColorBarRule, EditorialReveal } from '@/components/public/MotionPrimitives';
import { getPublicSettings } from '@/lib/public-api';

export const dynamic = 'force-dynamic';

const PILLARS = [
  {
    index: '01',
    icon: Compass,
    bg: 'bg-[#4285F4]',
    fg: 'text-white',
    title: 'Chapter Mission',
    body: 'Make modern developer education accessible, practical, and inclusive for every student on campus regardless of prior experience or academic year.'
  },
  {
    index: '02',
    icon: Code2,
    bg: 'bg-[#EA4335]',
    fg: 'text-white',
    title: 'Hands-On Learning',
    body: 'Focus on building working code rather than passive slides — from web and mobile apps to cloud deployments and applied AI workflows.'
  },
  {
    index: '03',
    icon: Users,
    bg: 'bg-[#34A853]',
    fg: 'text-white',
    title: 'Community & Collaboration',
    body: 'Connect developers, designers, writers, and organizers to ship open-source projects, share lessons learned, and mentor newer students.'
  },
  {
    index: '04',
    icon: Layers,
    bg: 'bg-[#FBBC04]',
    fg: 'text-[#141517]',
    title: 'Technologies We Cover',
    body: 'TypeScript, Next.js, Node.js, Android, Flutter, Kotlin, Google Cloud, Firebase, Python, Machine Learning, UI/UX Systems, and DevOps.'
  }
];

export default async function AboutPage() {
  const { faqs, siteProfile } = await getPublicSettings();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      {/* Editorial Header */}
      <section className="gdg-editorial-grid border-b border-line">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12 py-16 lg:py-24">
          <div className="max-w-3xl space-y-5">
            <div className="flex items-center gap-3">
              <ColorBarRule className="w-16" />
              <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
                About Our Chapter
              </span>
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.04em] text-ink leading-[1.06]">
              Google Developer Groups on Campus — {siteProfile.universityName}
            </h1>
            <p className="text-lg text-muted leading-relaxed">
              We are a student-led university chapter dedicated to helping learners bridge the gap
              between theory and practice. Through free hands-on workshops, technical talks, study
              jams, and collaborative builds, students grow practical skills alongside a welcoming
              peer network.
            </p>
          </div>
        </div>
      </section>

      <main className="max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12 py-16 lg:py-20 space-y-20">
        {/* Pillars */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {PILLARS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <EditorialReveal key={item.title} delay={idx * 0.05}>
                <div className="rounded-3xl bg-surface border border-line p-8 space-y-5 h-full flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span
                      className={`w-12 h-12 rounded-2xl inline-flex items-center justify-center ${item.bg} ${item.fg}`}
                    >
                      <Icon className="w-5 h-5" />
                    </span>
                    <span className="font-mono text-xs font-bold text-muted">{item.index}</span>
                  </div>
                  <div className="space-y-2">
                    <h2 className="text-2xl font-bold tracking-tight text-ink">{item.title}</h2>
                    <p className="text-[15px] text-muted leading-relaxed">{item.body}</p>
                  </div>
                </div>
              </EditorialReveal>
            );
          })}
        </section>

        {/* Activities */}
        <EditorialReveal>
          <section className="rounded-3xl bg-[#141517] text-white border border-[#2A2D34] p-8 sm:p-12">
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#FBBC04] mb-3">
              How We Gather
            </p>
            <h2 className="text-3xl font-bold tracking-tight">Community Activities</h2>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-8 pt-8 border-t border-[#2A2D34]">
              <div className="space-y-2">
                <span className="font-mono text-xs text-[#4285F4] font-bold">01</span>
                <h3 className="text-lg font-bold text-white">Technical Workshops</h3>
                <p className="text-sm text-[#B4BAC6] leading-relaxed">
                  Guided coding sessions where participants build a real feature or deploy an app
                  during the session.
                </p>
              </div>
              <div className="space-y-2">
                <span className="font-mono text-xs text-[#EA4335] font-bold">02</span>
                <h3 className="text-lg font-bold text-white">Speaker Sessions &amp; Panels</h3>
                <p className="text-sm text-[#B4BAC6] leading-relaxed">
                  Industry engineers, alumni, and student speakers sharing architecture lessons and
                  career guidance.
                </p>
              </div>
              <div className="space-y-2">
                <span className="font-mono text-xs text-[#34A853] font-bold">03</span>
                <h3 className="text-lg font-bold text-white">Hackathons &amp; Sprints</h3>
                <p className="text-sm text-[#B4BAC6] leading-relaxed">
                  Team-based innovation weekends focused on solving campus and community problems
                  with open-source code.
                </p>
              </div>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-3">
              <Link
                href="/events"
                className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-[#4285F4] hover:bg-[#3372dc] text-white text-sm font-semibold transition-colors"
              >
                Browse Events <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/team"
                className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-[#202227] border border-[#343842] hover:border-white/40 text-white text-sm font-semibold transition-colors"
              >
                Meet Our Team
              </Link>
              <span className="ml-auto text-xs text-[#9BA1AE]">
                Questions?{' '}
                <a
                  href={`mailto:${siteProfile.email}`}
                  className="text-white underline hover:text-[#4285F4]"
                >
                  {siteProfile.email}
                </a>
              </span>
            </div>
          </section>
        </EditorialReveal>

        {/* FAQs */}
        <EditorialReveal>
          <section className="max-w-4xl">
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#34A853] mb-2">FAQ</p>
            <h2 className="text-3xl font-bold tracking-tight text-ink mb-6">
              Frequently Asked Questions
            </h2>
            <FaqAccordion faqs={faqs} />
          </section>
        </EditorialReveal>
      </main>

      <SiteFooter />
    </div>
  );
}
