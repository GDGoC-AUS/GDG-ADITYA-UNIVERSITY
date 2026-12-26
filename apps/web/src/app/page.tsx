import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  Code2,
  Cpu,
  ExternalLink,
  Github,
  Layers,
  MapPin,
  Smartphone,
  Sparkles,
  Users
} from 'lucide-react';
import { GlassButton, GlassCard } from '@/components/liquid-glass';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { PhotoCollage } from '@/components/public/PhotoCollage';
import {
  getPublicArticles,
  getPublicEvents,
  getPublicProjects,
  getPublicSettings
} from '@/lib/public-api';

export const dynamic = 'force-dynamic';

const LEARNING_TRACKS = [
  {
    icon: Code2,
    title: 'Web & Full-Stack',
    color: 'text-[#1967d2] bg-[#E8F0FE] dark:bg-[#1a2944] dark:text-[#8AB4F8]',
    description: 'Modern TypeScript, React, Next.js, Node.js, and scalable API engineering.'
  },
  {
    icon: Cpu,
    title: 'AI & Machine Learning',
    color: 'text-[#c5221f] bg-[#FCE8E6] dark:bg-[#3a1c1c] dark:text-[#F28B82]',
    description: 'Practical generative AI, Gemini workflows, Python ML, and responsible deployment.'
  },
  {
    icon: Layers,
    title: 'Cloud & DevOps',
    color: 'text-[#9a5700] bg-[#FEF7E0] dark:bg-[#352a14] dark:text-[#FDD663]',
    description: 'Containers, Google Cloud Platform, CI/CD pipelines, and reliable infrastructure.'
  },
  {
    icon: Smartphone,
    title: 'Mobile & Design',
    color: 'text-[#137333] bg-[#E6F4EA] dark:bg-[#142d1f] dark:text-[#81C995]',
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
  const [{ siteProfile, collagePhotos }, events, projects, articles] = await Promise.all([
    getPublicSettings(),
    getPublicEvents({ limit: 3 }),
    getPublicProjects(true),
    getPublicArticles(3)
  ]);

  return (
    <div className="min-h-screen bg-canvas text-ink overflow-x-hidden">
      {/* =====================================================================
       * HERO SECTION — Exact recreation of the GDG Davao reference layout
       * Stationary header + bold Google-colored typography on left,
       * two independently downward-scrolling masonry photo columns on right.
       * ===================================================================== */}
      <section className="relative lg:h-[100svh] lg:min-h-[680px] lg:max-h-[960px] bg-canvas overflow-hidden">
        <SiteHeader overlay />

        <div className="max-w-[1440px] mx-auto h-full grid grid-cols-1 lg:grid-cols-12 items-center">
          {/* Left column — stationary typography & primary Liquid Glass CTA */}
          <div className="lg:col-span-6 px-6 sm:px-10 lg:pl-20 xl:pl-28 lg:pr-8 pt-28 pb-10 lg:py-0 z-20">
            <h1 className="font-bold tracking-[-0.03em] leading-[1.09] text-[2.5rem] sm:text-[3.3rem] lg:text-[3.6rem] xl:text-[4.1rem] text-ink">
              <span aria-label="Google" className="inline-block mr-2.5">
                <span className="text-[#4285F4]">G</span>
                <span className="text-[#EA4335]">o</span>
                <span className="text-[#FBBC05]">o</span>
                <span className="text-[#4285F4]">g</span>
                <span className="text-[#34A853]">l</span>
                <span className="text-[#EA4335]">e</span>
              </span>
              <span>Developer</span>
              <br />
              <span>Groups on Campus</span>
              <br />
              <span className="text-[1.95rem] sm:text-[2.45rem] lg:text-[2.65rem] xl:text-[2.95rem] font-bold tracking-[-0.025em] text-ink mt-1 inline-block">
                Aditya University
              </span>
            </h1>

            <p className="mt-6 text-[16px] sm:text-[17px] leading-[1.68] text-muted max-w-[490px]">
              <span className="font-medium text-ink">{siteProfile.tagline}</span>
              <br />
              {siteProfile.description}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <GlassButton
                asChild
                size="lg"
                material="tinted"
                className="bg-[#1a73e8] text-white px-7 shadow-[0_6px_22px_rgba(26,115,232,0.28)]"
              >
                <Link href="/events">Join Our Community</Link>
              </GlassButton>
              <GlassButton
                asChild
                size="lg"
                material="tinted"
                className="bg-surface text-ink dark:bg-surface-elevated border border-line px-6 shadow-xs"
              >
                <Link href="/about">Learn More</Link>
              </GlassButton>
            </div>
          </div>

          {/* Right column — two vertical downward-scrolling masonry columns */}
          <div className="lg:col-span-6 h-[420px] sm:h-[520px] lg:h-full w-full px-4 sm:px-6 lg:px-0 overflow-hidden">
            <PhotoCollage photos={collagePhotos} />
          </div>
        </div>
      </section>

      {/* Community Introduction */}
      <section className="max-w-[1200px] mx-auto px-6 sm:px-8 lg:px-12 py-20 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4285F4] dark:text-[#8AB4F8] mb-3">
              About Our Chapter
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-ink leading-[1.15]">
              Learn, build, and grow with fellow developers on campus.
            </h2>
          </div>
          <div className="lg:col-span-7 space-y-5 text-[16px] text-muted leading-relaxed">
            <p>
              GDG on Campus at Aditya University brings together curious students from every
              department to explore modern engineering, collaborate on real-world software, and
              share knowledge openly through workshops, study jams, and talks.
            </p>
            <p>
              Every event is completely free and open to students — no mandatory accounts or
              paywalls. Show up, learn something practical, meet collaborators, and build projects
              you are proud to share.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <GlassButton
                asChild
                size="md"
                material="tinted"
                icon={<ArrowRight />}
                className="bg-[#E8F0FE] text-[#1967d2] dark:bg-[#1a2944] dark:text-[#8AB4F8]"
              >
                <Link href="/about">Our Mission</Link>
              </GlassButton>
              <GlassButton
                asChild
                size="md"
                material="tinted"
                icon={<Users />}
                iconPosition="start"
                className="bg-surface text-ink dark:bg-surface-elevated border border-line"
              >
                <Link href="/team">Meet Team</Link>
              </GlassButton>
              <GlassButton
                asChild
                size="md"
                material="tinted"
                icon={<Sparkles />}
                iconPosition="start"
                className="bg-surface text-ink dark:bg-surface-elevated border border-line"
              >
                <Link href="/announcements">Updates</Link>
              </GlassButton>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Events */}
      <section className="max-w-[1200px] mx-auto px-6 sm:px-8 lg:px-12 pb-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#EA4335] dark:text-[#F28B82] mb-2">
              Upcoming & Featured
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-ink">Events & Workshops</h2>
          </div>
          <GlassButton
            asChild
            size="md"
            material="tinted"
            icon={<ArrowRight />}
            className="bg-surface text-[#1967d2] dark:bg-surface-elevated dark:text-[#8AB4F8] border border-line"
          >
            <Link href="/events">All Events</Link>
          </GlassButton>
        </div>

        {events.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {events.map((event) => {
              const registered = event._count?.registrations ?? 0;
              const remaining =
                event.capacity && event.capacity > 0
                  ? Math.max(event.capacity - registered, 0)
                  : null;
              return (
                <Link
                  key={event.id}
                  href={`/events/${event.slug}`}
                  className="group relative flex flex-col rounded-3xl bg-surface border border-line overflow-hidden shadow-[0_2px_12px_rgba(15,23,42,0.03)] dark:shadow-none hover:border-line-strong hover:shadow-[0_14px_34px_rgba(15,23,42,0.08)] hover:-translate-y-0.5 transition-all"
                >
                  <div className="aspect-[16/10] bg-surface-muted overflow-hidden relative">
                    {event.coverImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={event.coverImage}
                        alt={event.title}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 bg-gradient-to-br from-[#E8F0FE] via-surface-muted to-[#E6F4EA] dark:from-[#162033] dark:via-[#141824] dark:to-[#13261d]">
                        <div className="flex items-center gap-1.5" aria-hidden="true">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#4285F4]" />
                          <span className="w-2.5 h-2.5 rounded-full bg-[#EA4335]" />
                          <span className="w-2.5 h-2.5 rounded-full bg-[#FBBC04]" />
                          <span className="w-2.5 h-2.5 rounded-full bg-[#34A853]" />
                        </div>
                        <span className="text-xs font-medium text-muted">
                          GDG Aditya University
                        </span>
                      </div>
                    )}
                    <span className="absolute top-3 left-3 px-3 py-1 rounded-full text-[11px] font-semibold bg-surface/95 text-ink border border-line/60 shadow-sm">
                      {event.category?.name || event.eventType}
                    </span>
                  </div>
                  <div className="p-6 flex flex-col flex-1">
                    <div className="flex items-center gap-3 text-xs text-muted mb-2.5">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {formatDate(event.startDate || event.registrationOpenAt)}
                      </span>
                      {(event.venueText || event.venue?.name) && (
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{event.venueText || event.venue?.name}</span>
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-ink group-hover:text-[#4285F4] dark:group-hover:text-[#8AB4F8] transition-colors line-clamp-2">
                      {event.title}
                    </h3>
                    <p className="mt-2 text-sm text-muted line-clamp-2 flex-1">
                      {event.shortDescription || 'Join us for this free campus developer session.'}
                    </p>
                    <div className="mt-5 pt-4 border-t border-line flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#137333] dark:text-[#81C995]">
                        {remaining !== null
                          ? remaining > 0
                            ? `${remaining} spots left`
                            : event.waitlistEnabled
                              ? 'Waitlist open'
                              : 'Full'
                          : 'Free Registration'}
                      </span>
                      <span className="font-semibold text-[#1967d2] dark:text-[#8AB4F8] inline-flex items-center gap-1">
                        Details <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="rounded-3xl bg-surface border border-dashed border-line-strong p-12 text-center">
            <Calendar className="w-10 h-10 text-[#4285F4]/60 mx-auto mb-3" />
            <h3 className="text-lg font-semibold text-ink">New events coming soon</h3>
            <p className="mt-1 text-sm text-muted max-w-md mx-auto">
              Organizers can publish workshops, tech talks, and study jams anytime from the Admin
              Dashboard.
            </p>
          </div>
        )}
      </section>

      {/* Technology & Community Highlights — GlassCards over subtle Google mesh */}
      <section className="gdg-backdrop-mesh border-y border-line py-20">
        <div className="max-w-[1200px] mx-auto px-6 sm:px-8 lg:px-12">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#137333] dark:text-[#81C995] mb-2">
              What We Explore
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-ink">
              Core technology tracks
            </h2>
            <p className="mt-3 text-muted">
              Hands-on learning tracks designed to bridge classroom fundamentals with production
              engineering.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {LEARNING_TRACKS.map((track) => {
              const Icon = track.icon;
              return (
                <GlassCard
                  key={track.title}
                  className="p-6 flex flex-col gap-3 rounded-[28px] text-ink"
                >
                  <span
                    className={`w-10 h-10 rounded-2xl inline-flex items-center justify-center ${track.color}`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  <h3 className="text-base font-bold text-ink">{track.title}</h3>
                  <p className="text-sm text-muted leading-relaxed">{track.description}</p>
                </GlassCard>
              );
            })}
          </div>
        </div>
      </section>

      {/* Featured Projects */}
      <section className="max-w-[1200px] mx-auto px-6 sm:px-8 lg:px-12 pt-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#9a5700] dark:text-[#FDD663] mb-2">
              Built By Students
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-ink">Featured Projects</h2>
          </div>
          <GlassButton
            asChild
            size="md"
            material="tinted"
            icon={<ArrowRight />}
            className="bg-surface text-[#1967d2] dark:bg-surface-elevated dark:text-[#8AB4F8] border border-line"
          >
            <Link href="/projects">Showcase</Link>
          </GlassButton>
        </div>

        {projects.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {projects.slice(0, 3).map((project) => (
              <div
                key={project.id}
                className="flex flex-col rounded-3xl bg-surface border border-line overflow-hidden p-6 shadow-[0_2px_10px_rgba(15,23,42,0.03)] dark:shadow-none"
              >
                <h3 className="text-lg font-bold text-ink">{project.name}</h3>
                <p className="mt-2 text-sm text-muted line-clamp-3 flex-1">
                  {project.description}
                </p>
                {project.technologies.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {project.technologies.slice(0, 4).map((tech) => (
                      <span
                        key={tech}
                        className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-surface-muted text-ink/85"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-5 pt-4 border-t border-line flex items-center gap-4 text-xs font-medium">
                  {project.githubUrl && (
                    <a
                      href={project.githubUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-ink hover:text-[#4285F4] dark:hover:text-[#8AB4F8]"
                    >
                      <Github className="w-3.5 h-3.5" /> Code
                    </a>
                  )}
                  {project.liveDemoUrl && (
                    <a
                      href={project.liveDemoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#1967d2] dark:text-[#8AB4F8] hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Live Demo
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-3xl bg-surface border border-dashed border-line-strong p-10 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h3 className="font-semibold text-ink">Student project showcase</h3>
              <p className="text-sm text-muted mt-1">
                Editors can feature open-source projects, hackathon prototypes, and apps from{' '}
                <code className="text-xs bg-surface-muted px-1.5 py-0.5 rounded">/admin/projects</code>.
              </p>
            </div>
            <GlassButton
              asChild
              size="md"
              material="tinted"
              className="bg-surface-muted text-ink border border-line"
            >
              <Link href="/contact">Submit a Project</Link>
            </GlassButton>
          </div>
        )}
      </section>

      {/* Latest Articles */}
      <section className="max-w-[1200px] mx-auto px-6 sm:px-8 lg:px-12 pt-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4285F4] dark:text-[#8AB4F8] mb-2">
              From The Community
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-ink">Latest Articles</h2>
          </div>
          <GlassButton
            asChild
            size="md"
            material="tinted"
            icon={<ArrowRight />}
            className="bg-surface text-[#1967d2] dark:bg-surface-elevated dark:text-[#8AB4F8] border border-line"
          >
            <Link href="/articles">All Articles</Link>
          </GlassButton>
        </div>

        {articles.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {articles.map((article) => (
              <Link
                key={article.id}
                href={`/articles/${article.slug}`}
                className="group flex flex-col rounded-3xl bg-surface border border-line p-6 hover:border-line-strong hover:shadow-[0_12px_30px_rgba(15,23,42,0.07)] transition-all"
              >
                <span className="text-xs font-semibold text-[#1967d2] dark:text-[#8AB4F8] mb-2">
                  {article.category}
                </span>
                <h3 className="text-lg font-bold text-ink group-hover:text-[#4285F4] dark:group-hover:text-[#8AB4F8] transition-colors line-clamp-2">
                  {article.title}
                </h3>
                <p className="mt-2 text-sm text-muted line-clamp-3 flex-1">
                  {article.excerpt || article.content.slice(0, 140)}
                </p>
                <div className="mt-5 pt-4 border-t border-line flex items-center justify-between text-xs text-muted">
                  <span>{article.authorName || 'GDG Editorial'}</span>
                  <span>{formatDate(String(article.publishedAt || article.createdAt))}</span>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-3xl bg-surface border border-dashed border-line-strong p-10 text-center">
            <p className="text-sm text-muted">
              Technical write-ups, event recaps, and study guides published by our team will appear
              here.
            </p>
          </div>
        )}
      </section>

      {/* Join Community CTA */}
      <section className="max-w-[1200px] mx-auto px-6 sm:px-8 lg:px-12 pt-20">
        <div className="gdg-backdrop-mesh rounded-[36px] p-6 sm:p-12 border border-line">
          <GlassCard className="p-8 sm:p-12 text-center rounded-[28px] text-ink">
            <div className="inline-flex items-center gap-1.5 mb-5" aria-hidden="true">
              <span className="w-2.5 h-2.5 rounded-full bg-[#4285F4]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#EA4335]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#FBBC04]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#34A853]" />
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-ink">
              Ready to build with us?
            </h2>
            <p className="mt-3 text-muted max-w-xl mx-auto">
              Browse upcoming workshops, meet student builders across campus, or reach out with a
              talk proposal or project idea.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <GlassButton
                asChild
                size="lg"
                material="tinted"
                className="bg-[#1a73e8] text-white px-7 shadow-[0_6px_18px_rgba(26,115,232,0.28)]"
              >
                <Link href="/events">Explore Events</Link>
              </GlassButton>
              <GlassButton
                asChild
                size="lg"
                material="tinted"
                className="bg-surface text-ink dark:bg-surface-elevated border border-line px-7"
              >
                <Link href="/contact">Contact Chapter</Link>
              </GlassButton>
            </div>
          </GlassCard>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
