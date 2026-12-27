import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Code2,
  Cpu,
  ExternalLink,
  Github,
  Layers,
  MapPin,
  Smartphone,
  Users
} from 'lucide-react';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { PhotoCollage } from '@/components/public/PhotoCollage';
import { TextMorph } from '@/components/public/TextMorph';
import { ColorBarRule, EditorialReveal, MarqueeStrip } from '@/components/public/MotionPrimitives';
import {
  getPublicArticles,
  getPublicEvents,
  getPublicProjects,
  getPublicSettings,
  getPublicTeamMembers
} from '@/lib/public-api';

export const dynamic = 'force-dynamic';

const LEARNING_TRACKS = [
  {
    index: '01',
    icon: Code2,
    title: 'Web & Full-Stack',
    bg: 'bg-[#4285F4]',
    fg: 'text-white',
    description: 'Modern TypeScript, React, Next.js, Node.js, and scalable API engineering.'
  },
  {
    index: '02',
    icon: Cpu,
    title: 'AI & Machine Learning',
    bg: 'bg-[#EA4335]',
    fg: 'text-white',
    description: 'Practical generative AI, Gemini workflows, Python ML, and responsible deployment.'
  },
  {
    index: '03',
    icon: Layers,
    title: 'Cloud & DevOps',
    bg: 'bg-[#FBBC04]',
    fg: 'text-[#141517]',
    description: 'Containers, Google Cloud Platform, CI/CD pipelines, and reliable infrastructure.'
  },
  {
    index: '04',
    icon: Smartphone,
    title: 'Mobile & Design',
    bg: 'bg-[#34A853]',
    fg: 'text-white',
    description: 'Android, Flutter, accessibility, and clean product design systems.'
  }
];

function formatDate(iso?: string | null): string {
  if (!iso) return 'Date TBA';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return 'Date TBA';
  }
}

export default async function HomePage() {
  const [{ siteProfile, collagePhotos }, events, projects, articles, teamMembers] =
    await Promise.all([
      getPublicSettings(),
      getPublicEvents({ limit: 3 }),
      getPublicProjects(true),
      getPublicArticles(3),
      getPublicTeamMembers()
    ]);

  return (
    <div className="min-h-screen bg-canvas text-ink overflow-x-clip">
      <SiteHeader />

      {/* =====================================================================
       * EDITORIAL HERO — Asymmetric composition, TextMorph headline, authentic
       * dual-column community collage in crisp solid frames (zero blur/glass).
       * ===================================================================== */}
      <section className="gdg-editorial-grid border-b border-line">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left editorial column */}
          <div className="lg:col-span-6 space-y-7">
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-surface border border-line text-xs font-mono font-semibold text-ink">
              <span className="flex items-center gap-1" aria-hidden="true">
                <span className="w-2 h-2 rounded-full bg-[#4285F4]" />
                <span className="w-2 h-2 rounded-full bg-[#EA4335]" />
                <span className="w-2 h-2 rounded-full bg-[#FBBC04]" />
                <span className="w-2 h-2 rounded-full bg-[#34A853]" />
              </span>
              <span>{siteProfile.universityName}</span>
            </div>

            <h1 className="font-bold tracking-[-0.04em] leading-[1.02] text-[2.75rem] sm:text-[3.75rem] lg:text-[4.2rem] xl:text-[4.75rem] text-ink">
              Where students
              <br />
              <TextMorph className="min-w-[4.5ch]" />
              <br />
              together.
            </h1>

            <p className="text-[16px] sm:text-[18px] leading-[1.65] text-muted max-w-[520px]">
              <span className="font-semibold text-ink">
                Google Developer Groups on Campus — {siteProfile.universityName}.
              </span>{' '}
              {siteProfile.description}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/events"
                className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-[#141517] dark:bg-[#4285F4] hover:opacity-90 text-white text-sm font-semibold transition-opacity"
              >
                Explore Events
                <ArrowUpRight className="w-4 h-4" />
              </Link>
              <Link
                href="/team"
                className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-surface text-ink border border-line hover:border-ink/50 text-sm font-semibold transition-colors"
              >
                Meet the Team
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {/* Live chapter counters from real API data */}
            <div className="pt-6 border-t border-line grid grid-cols-3 gap-4 max-w-md">
              <div>
                <p className="font-mono text-2xl font-bold text-ink tabular-nums">
                  {events.length > 0 ? `${events.length}+` : '0'}
                </p>
                <p className="text-xs text-muted mt-0.5">Featured Events</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-ink tabular-nums">
                  {teamMembers.length}
                </p>
                <p className="text-xs text-muted mt-0.5">Core Team</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-[#34A853] tabular-nums">Free</p>
                <p className="text-xs text-muted mt-0.5">Open Entry</p>
              </div>
            </div>
          </div>

          {/* Right asymmetric visual column */}
          <div className="lg:col-span-6 h-[400px] sm:h-[500px] lg:h-[600px] w-full">
            <PhotoCollage photos={collagePhotos} />
          </div>
        </div>
      </section>

      <MarqueeStrip />

      {/* =====================================================================
       * SECTION 01 — Community Manifesto (Asymmetric Editorial Grid)
       * ===================================================================== */}
      <section className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 py-20 lg:py-28 border-b border-line">
        <EditorialReveal className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          <div className="lg:col-span-5 space-y-5">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs font-bold text-[#4285F4]">01</span>
              <ColorBarRule className="w-16" />
              <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
                About Our Chapter
              </span>
            </div>
            <h2 className="text-3xl sm:text-4xl lg:text-[2.6rem] font-bold tracking-[-0.03em] text-ink leading-[1.1]">
              Learn, ship, and grow with fellow builders on campus.
            </h2>
          </div>

          <div className="lg:col-span-7 space-y-6 text-[16px] sm:text-[17px] text-muted leading-relaxed">
            <p>
              GDG on Campus at Aditya University brings together curious students from every
              department to explore modern engineering, collaborate on real-world software, and
              share knowledge openly through workshops, study jams, and talks.
            </p>
            <p>
              Every session is completely free and open to students — no mandatory accounts or
              paywalls. Show up, learn something practical, meet collaborators, and build projects
              you are proud to share.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <Link
                href="/about"
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-[#4285F4] hover:bg-[#1a73e8] text-white text-sm font-semibold transition-colors"
              >
                Our Mission <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/team"
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-surface text-ink border border-line hover:border-ink/40 text-sm font-semibold transition-colors"
              >
                <Users className="w-4 h-4" /> Team Showcase
              </Link>
              <Link
                href="/announcements"
                className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-surface text-ink border border-line hover:border-ink/40 text-sm font-semibold transition-colors"
              >
                Announcements
              </Link>
            </div>
          </div>
        </EditorialReveal>
      </section>

      {/* =====================================================================
       * SECTION 02 — Featured Events
       * ===================================================================== */}
      <section className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 py-20 lg:py-24">
        <EditorialReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-12">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs font-bold text-[#EA4335]">02</span>
              <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
                Upcoming &amp; Featured
              </span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-ink">
              Events &amp; Workshops
            </h2>
          </div>
          <Link
            href="/events"
            className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-surface text-ink border border-line hover:border-ink/40 text-sm font-semibold self-start sm:self-auto transition-colors"
          >
            All Events <ArrowRight className="w-4 h-4" />
          </Link>
        </EditorialReveal>

        {events.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {events.map((event, idx) => {
              const registered = event._count?.registrations ?? 0;
              const remaining =
                event.capacity && event.capacity > 0
                  ? Math.max(event.capacity - registered, 0)
                  : null;
              const accentBorders = [
                'hover:border-[#4285F4]',
                'hover:border-[#EA4335]',
                'hover:border-[#34A853]'
              ];
              return (
                <EditorialReveal key={event.id} delay={idx * 0.06}>
                  <Link
                    href={`/events/${event.slug}`}
                    className={`group flex flex-col h-full rounded-2xl bg-surface border border-line overflow-hidden transition-all hover:-translate-y-1 ${accentBorders[idx % accentBorders.length]}`}
                  >
                    <div className="aspect-[16/10] bg-surface-muted overflow-hidden relative border-b border-line">
                      {event.coverImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={event.coverImage}
                          alt={event.title}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-[#141517] text-white">
                          <div className="flex items-center gap-1.5" aria-hidden="true">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#4285F4]" />
                            <span className="w-2.5 h-2.5 rounded-full bg-[#EA4335]" />
                            <span className="w-2.5 h-2.5 rounded-full bg-[#FBBC04]" />
                            <span className="w-2.5 h-2.5 rounded-full bg-[#34A853]" />
                          </div>
                          <span className="font-mono text-[11px] uppercase tracking-widest text-[#A1A6B0]">
                            GDG Aditya University
                          </span>
                        </div>
                      )}
                      <span className="absolute top-3 left-3 px-3 py-1 rounded-lg text-[11px] font-semibold bg-[#141517] text-white">
                        {event.category?.name || event.eventType}
                      </span>
                    </div>

                    <div className="p-6 flex flex-col flex-1">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-muted mb-3">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[#4285F4]" />
                          {formatDate(event.startDate || event.registrationOpenAt)}
                        </span>
                        {(event.venueText || event.venue?.name) && (
                          <span className="inline-flex items-center gap-1.5 truncate">
                            <MapPin className="w-3.5 h-3.5 text-[#EA4335] shrink-0" />
                            <span className="truncate">{event.venueText || event.venue?.name}</span>
                          </span>
                        )}
                      </div>

                      <h3 className="text-lg font-bold text-ink group-hover:text-[#4285F4] transition-colors line-clamp-2">
                        {event.title}
                      </h3>
                      <p className="mt-2 text-sm text-muted line-clamp-2 flex-1">
                        {event.shortDescription ||
                          'Join us for this free campus developer session.'}
                      </p>

                      <div className="mt-6 pt-4 border-t border-line flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#137333] dark:text-[#34A853]">
                          {remaining !== null
                            ? remaining > 0
                              ? `${remaining} spots left`
                              : event.waitlistEnabled
                                ? 'Waitlist open'
                                : 'Full'
                            : 'Free Registration'}
                        </span>
                        <span className="font-semibold text-ink inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                          Details <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </Link>
                </EditorialReveal>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl bg-surface border border-dashed border-line-strong p-12 text-center">
            <Calendar className="w-10 h-10 text-[#4285F4] mx-auto mb-3" />
            <h3 className="text-lg font-semibold text-ink">New events coming soon</h3>
            <p className="mt-1 text-sm text-muted max-w-md mx-auto">
              Organizers can publish workshops, tech talks, and study jams anytime from the Admin
              Dashboard.
            </p>
          </div>
        )}
      </section>

      {/* =====================================================================
       * SECTION 03 — Core Technology Tracks (Solid Google Color Blocks)
       * ===================================================================== */}
      <section className="bg-surface border-y border-line py-20 lg:py-24">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12">
          <EditorialReveal className="max-w-2xl mb-12 space-y-3">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs font-bold text-[#34A853]">03</span>
              <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
                What We Explore
              </span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-ink">
              Four core engineering tracks
            </h2>
            <p className="text-muted text-[16px]">
              Hands-on learning tracks designed to bridge classroom fundamentals with production
              software engineering.
            </p>
          </EditorialReveal>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {LEARNING_TRACKS.map((track, idx) => {
              const Icon = track.icon;
              return (
                <EditorialReveal key={track.title} delay={idx * 0.05}>
                  <div
                    className={`h-full rounded-2xl p-7 flex flex-col justify-between gap-8 ${track.bg} ${track.fg}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold opacity-80">{track.index}</span>
                      <span className="h-10 w-10 rounded-xl bg-black/15 inline-flex items-center justify-center">
                        <Icon className="w-5 h-5" />
                      </span>
                    </div>
                    <div className="space-y-2">
                      <h3 className="text-xl font-bold tracking-tight">{track.title}</h3>
                      <p className="text-sm opacity-90 leading-relaxed">{track.description}</p>
                    </div>
                  </div>
                </EditorialReveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
       * SECTION 04 — Featured Student Projects
       * ===================================================================== */}
      <section className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pt-20 lg:pt-24">
        <EditorialReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-12">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs font-bold text-[#D99B00] dark:text-[#FBBC04]">
                04
              </span>
              <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
                Built By Students
              </span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-ink">
              Featured Projects
            </h2>
          </div>
          <Link
            href="/projects"
            className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-surface text-ink border border-line hover:border-ink/40 text-sm font-semibold self-start sm:self-auto transition-colors"
          >
            View Showcase <ArrowRight className="w-4 h-4" />
          </Link>
        </EditorialReveal>

        {projects.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {projects.slice(0, 3).map((project, idx) => (
              <EditorialReveal key={project.id} delay={idx * 0.06}>
                <article className="flex flex-col h-full rounded-2xl bg-surface border border-line p-6 hover:border-ink/40 transition-colors">
                  <h3 className="text-lg font-bold text-ink">{project.name}</h3>
                  <p className="mt-2 text-sm text-muted line-clamp-3 flex-1">
                    {project.description}
                  </p>
                  {project.technologies.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {project.technologies.slice(0, 4).map((tech) => (
                        <span
                          key={tech}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-medium bg-surface-muted text-ink border border-line"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="mt-5 pt-4 border-t border-line flex items-center gap-4 text-xs font-semibold">
                    {project.githubUrl && (
                      <a
                        href={project.githubUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-ink hover:text-[#4285F4] transition-colors"
                      >
                        <Github className="w-3.5 h-3.5" /> Code
                      </a>
                    )}
                    {project.liveDemoUrl && (
                      <a
                        href={project.liveDemoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-[#4285F4] hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Live Demo
                      </a>
                    )}
                  </div>
                </article>
              </EditorialReveal>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-surface border border-dashed border-line-strong p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-ink">Student project showcase</h3>
              <p className="text-sm text-muted mt-1">
                Editors can feature open-source projects, hackathon prototypes, and apps from{' '}
                <code className="text-xs bg-surface-muted px-1.5 py-0.5 rounded border border-line">
                  /admin/projects
                </code>
                .
              </p>
            </div>
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-[#141517] dark:bg-[#4285F4] text-white text-xs font-semibold shrink-0"
            >
              Submit a Project <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </section>

      {/* =====================================================================
       * SECTION 05 — Latest Articles
       * ===================================================================== */}
      <section className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pt-20 lg:pt-24">
        <EditorialReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-12">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs font-bold text-[#4285F4]">05</span>
              <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
                From The Community
              </span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-ink">
              Latest Articles
            </h2>
          </div>
          <Link
            href="/articles"
            className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-surface text-ink border border-line hover:border-ink/40 text-sm font-semibold self-start sm:self-auto transition-colors"
          >
            All Articles <ArrowRight className="w-4 h-4" />
          </Link>
        </EditorialReveal>

        {articles.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {articles.map((article, idx) => (
              <EditorialReveal key={article.id} delay={idx * 0.06}>
                <Link
                  href={`/articles/${article.slug}`}
                  className="group flex flex-col h-full rounded-2xl bg-surface border border-line p-6 hover:border-[#4285F4] hover:-translate-y-0.5 transition-all"
                >
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#4285F4] mb-3">
                    {article.category}
                  </span>
                  <h3 className="text-lg font-bold text-ink group-hover:text-[#4285F4] transition-colors line-clamp-2">
                    {article.title}
                  </h3>
                  <p className="mt-2 text-sm text-muted line-clamp-3 flex-1">
                    {article.excerpt || article.content.slice(0, 140)}
                  </p>
                  <div className="mt-5 pt-4 border-t border-line flex items-center justify-between font-mono text-[11px] text-muted">
                    <span>{article.authorName || 'GDG Editorial'}</span>
                    <span>{formatDate(String(article.publishedAt || article.createdAt))}</span>
                  </div>
                </Link>
              </EditorialReveal>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-surface border border-dashed border-line-strong p-10 text-center">
            <p className="text-sm text-muted">
              Technical write-ups, event recaps, and study guides published by our team will appear
              here.
            </p>
          </div>
        )}
      </section>

      <SiteFooter />
    </div>
  );
}
