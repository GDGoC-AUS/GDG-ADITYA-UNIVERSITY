import React from 'react';
import { Code2, ExternalLink, Github } from 'lucide-react';
import { GlassButton } from '@/components/liquid-glass';
import { SiteHeader } from '@/components/public/SiteHeader';
import { SiteFooter } from '@/components/public/SiteFooter';
import { getPublicProjects } from '@/lib/public-api';

export const dynamic = 'force-dynamic';

export default async function ProjectsPage() {
  const projects = await getPublicProjects();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />

      <main className="max-w-[1160px] mx-auto px-6 sm:px-8 py-14 lg:py-20 space-y-12">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#9a5700] dark:text-[#FDD663] mb-2">
            Showcase
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-ink">Student Projects</h1>
          <p className="mt-3 text-muted">
            Open-source apps, developer tools, and hackathon builds created by Aditya University
            community members.
          </p>
        </div>

        {projects.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {projects.map((project) => (
              <article
                key={project.id}
                className="flex flex-col rounded-3xl bg-surface border border-line overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.03)] dark:shadow-none hover:border-line-strong transition-colors"
              >
                <div className="aspect-[16/10] bg-surface-muted overflow-hidden relative">
                  {project.coverImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={project.coverImage}
                      alt={project.name}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#FEF7E0] via-surface-muted to-[#E8F0FE] dark:from-[#262015] dark:via-[#141824] dark:to-[#162033]">
                      <Code2 className="w-10 h-10 text-[#4285F4]/60" />
                    </div>
                  )}
                  {project.isFeatured && (
                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#1a73e8] text-white shadow-xs">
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
                          className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-surface-muted text-ink/85"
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
                        <GlassButton
                          asChild
                          size="sm"
                          material="tinted"
                          icon={<Github />}
                          iconPosition="start"
                          className="bg-surface-muted text-ink border border-line"
                        >
                          <a href={project.githubUrl} target="_blank" rel="noreferrer">
                            Code
                          </a>
                        </GlassButton>
                      )}
                      {project.liveDemoUrl && (
                        <GlassButton
                          asChild
                          size="sm"
                          material="tinted"
                          icon={<ExternalLink />}
                          iconPosition="start"
                          className="bg-[#E8F0FE] text-[#1967d2] dark:bg-[#1a2944] dark:text-[#8AB4F8]"
                        >
                          <a href={project.liveDemoUrl} target="_blank" rel="noreferrer">
                            Demo
                          </a>
                        </GlassButton>
                      )}
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-3xl bg-surface border border-dashed border-line-strong p-14 text-center">
            <Code2 className="w-10 h-10 text-[#4285F4]/60 mx-auto mb-3" />
            <h2 className="text-lg font-semibold text-ink">No projects published yet</h2>
            <p className="text-sm text-muted mt-1">
              Editors can publish student builds from{' '}
              <code className="text-xs bg-surface-muted px-1.5 py-0.5 rounded">/admin/projects</code>.
            </p>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
