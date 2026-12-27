import React from 'react';
import { Code2, ExternalLink, Github } from 'lucide-react';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { ColorBarRule, EditorialReveal } from '@/components/public/MotionPrimitives';
import { getPublicProjects } from '@/lib/public-api';

export const dynamic = 'force-dynamic';

export default async function ProjectsPage() {
  const projects = await getPublicProjects();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <section className="gdg-editorial-grid border-b border-line">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12 py-14 lg:py-20">
          <div className="max-w-2xl space-y-4">
            <div className="flex items-center gap-3">
              <ColorBarRule className="w-16" />
              <span className="font-mono text-xs uppercase tracking-[0.14em] text-[#D99B00] dark:text-[#FBBC04] font-semibold">
                Showcase
              </span>
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-[-0.04em] text-ink leading-[1.06]">
              Student Projects
            </h1>
            <p className="text-base sm:text-lg text-muted">
              Open-source apps, developer tools, and hackathon builds created by Aditya University
              community members.
            </p>
          </div>
        </div>
      </section>

      <main className="max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12 py-12 lg:py-16">
        {projects.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {projects.map((project, idx) => (
              <EditorialReveal key={project.id} delay={Math.min(idx * 0.04, 0.24)}>
                <article className="flex flex-col h-full rounded-2xl bg-surface border border-line overflow-hidden hover:border-ink/40 transition-colors">
                  <div className="aspect-[16/10] bg-surface-muted overflow-hidden relative border-b border-line">
                    {project.coverImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={project.coverImage}
                        alt={project.name}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#141517] text-white">
                        <Code2 className="w-10 h-10 text-[#FBBC04]" />
                      </div>
                    )}
                    {project.isFeatured && (
                      <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#FBBC04] text-[#141517]">
                        Featured
                      </span>
                    )}
                  </div>
                  <div className="p-6 flex flex-col flex-1">
                    <h2 className="text-lg font-bold text-ink">{project.name}</h2>
                    <p className="mt-2 text-sm text-muted leading-relaxed flex-1">
                      {project.description}
                    </p>
                    {project.technologies.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {project.technologies.map((tech) => (
                          <span
                            key={tech}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-medium bg-surface-muted text-ink border border-line"
                          >
                            {tech}
                          </span>
                        ))}
                      </div>
                    )}
                    {project.teamMembers.length > 0 && (
                      <p className="mt-3 text-xs text-muted">
                        Built by: {project.teamMembers.join(', ')}
                      </p>
                    )}
                    {(project.githubUrl || project.liveDemoUrl) && (
                      <div className="mt-5 pt-4 border-t border-line flex flex-wrap items-center gap-2">
                        {project.githubUrl && (
                          <a
                            href={project.githubUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-surface-muted text-ink border border-line hover:border-ink/40 text-xs font-semibold transition-colors"
                          >
                            <Github className="w-3.5 h-3.5" /> Code
                          </a>
                        )}
                        {project.liveDemoUrl && (
                          <a
                            href={project.liveDemoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#4285F4] hover:bg-[#1a73e8] text-white text-xs font-semibold transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> Demo
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              </EditorialReveal>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-surface border border-dashed border-line-strong p-14 text-center">
            <Code2 className="w-10 h-10 text-[#4285F4] mx-auto mb-3" />
            <h2 className="text-lg font-semibold text-ink">No projects published yet</h2>
            <p className="text-sm text-muted mt-1">
              Editors can publish student builds from{' '}
              <code className="text-xs bg-surface-muted px-1.5 py-0.5 rounded border border-line">
                /admin/projects
              </code>
              .
            </p>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
