'use client';

import React, { useMemo, useState } from 'react';
import { Github, Globe, Linkedin, Twitter, Users } from 'lucide-react';
import { GlassTabs } from '@/components/liquid-glass';
import type { IChapterMember } from '@gdg/types';

const GROUP_LABELS: Record<string, string> = {
  ALL: 'All Members',
  FACULTY: 'Faculty Coordinator',
  ORGANIZERS: 'Organizers',
  TECHNICAL: 'Technical Leads',
  DESIGN: 'Design Team',
  EVENTS: 'Events Team',
  COMMUNITY: 'Community & Marketing'
};

const GROUP_ORDER = ['FACULTY', 'ORGANIZERS', 'TECHNICAL', 'DESIGN', 'EVENTS', 'COMMUNITY'];

export function TeamDirectory({ members }: { members: IChapterMember[] }) {
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');

  const availableGroups = useMemo(
    () => GROUP_ORDER.filter((key) => members.some((m) => m.teamGroup === key)),
    [members]
  );

  const tabOptions = useMemo(
    () => [
      { value: 'ALL', label: 'All' },
      ...availableGroups.map((key) => ({
        value: key,
        label:
          key === 'FACULTY'
            ? 'Faculty'
            : key === 'COMMUNITY'
              ? 'Community'
              : (GROUP_LABELS[key] ?? key).replace(' Team', '').replace(' Leads', '')
      }))
    ],
    [availableGroups]
  );

  const visibleGroups = useMemo(() => {
    const keys = selectedGroup === 'ALL' ? availableGroups : [selectedGroup];
    return keys
      .map((key) => ({
        key,
        label: GROUP_LABELS[key] || key,
        members: members.filter((m) => m.teamGroup === key)
      }))
      .filter((g) => g.members.length > 0);
  }, [availableGroups, members, selectedGroup]);

  if (members.length === 0) {
    return (
      <div className="rounded-3xl bg-surface border border-dashed border-line-strong p-14 text-center">
        <Users className="w-10 h-10 text-[#4285F4]/60 mx-auto mb-3" />
        <h2 className="text-lg font-semibold text-ink">Team directory coming soon</h2>
        <p className="text-sm text-muted mt-1">
          Add authorized organizer, lead, and faculty coordinator profiles from{' '}
          <code className="text-xs bg-surface-muted px-1.5 py-0.5 rounded">/admin/team</code>.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {tabOptions.length > 2 && (
        <div className="overflow-x-auto pb-1">
          <GlassTabs
            aria-label="Team group filter"
            size="md"
            value={selectedGroup}
            onValueChange={setSelectedGroup}
            highlightClassName="bg-[#4285F4] text-white"
            className="bg-surface-muted dark:bg-[#1a1f2c]"
            options={tabOptions}
          />
        </div>
      )}

      <div className="space-y-14">
        {visibleGroups.map((group) => (
          <section key={group.key}>
            <h2 className="text-xl font-bold text-ink mb-6">{group.label}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {group.members.map((member) => (
                <article
                  key={member.id}
                  className="rounded-3xl bg-surface border border-line p-6 flex flex-col gap-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] dark:shadow-none hover:border-line-strong transition-colors"
                >
                  <div className="flex items-center gap-4">
                    {member.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={member.photoUrl}
                        alt={member.name}
                        className="w-16 h-16 rounded-full object-cover bg-surface-muted shrink-0 ring-2 ring-[#4285F4]/20"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-full bg-[#E8F0FE] text-[#1967d2] dark:bg-[#1e2d4a] dark:text-[#8AB4F8] font-bold text-xl flex items-center justify-center shrink-0">
                        {member.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="font-bold text-ink truncate">{member.name}</h3>
                      <p className="text-xs font-medium text-[#4285F4] dark:text-[#8AB4F8]">
                        {member.role}
                      </p>
                    </div>
                  </div>
                  {member.bio && (
                    <p className="text-sm text-muted leading-relaxed flex-1">
                      {member.bio}
                    </p>
                  )}
                  <div className="flex items-center gap-3 pt-2 text-muted">
                    {member.githubUrl && (
                      <a
                        href={member.githubUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${member.name} on GitHub`}
                        className="hover:text-ink transition-colors"
                      >
                        <Github className="w-4 h-4" />
                      </a>
                    )}
                    {member.linkedinUrl && (
                      <a
                        href={member.linkedinUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${member.name} on LinkedIn`}
                        className="hover:text-[#4285F4] dark:hover:text-[#8AB4F8] transition-colors"
                      >
                        <Linkedin className="w-4 h-4" />
                      </a>
                    )}
                    {member.twitterUrl && (
                      <a
                        href={member.twitterUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${member.name} on Twitter`}
                        className="hover:text-ink transition-colors"
                      >
                        <Twitter className="w-4 h-4" />
                      </a>
                    )}
                    {member.websiteUrl && (
                      <a
                        href={member.websiteUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${member.name} website`}
                        className="hover:text-[#34A853] transition-colors"
                      >
                        <Globe className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
