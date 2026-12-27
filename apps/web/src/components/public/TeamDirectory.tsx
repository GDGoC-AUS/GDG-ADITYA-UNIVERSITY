'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Github,
  Globe,
  LayoutGrid,
  Linkedin,
  Sparkles,
  Twitter,
  Users
} from 'lucide-react';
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

const GROUP_SHORT_LABELS: Record<string, string> = {
  ALL: 'All',
  FACULTY: 'Faculty',
  ORGANIZERS: 'Organizers',
  TECHNICAL: 'Technical',
  DESIGN: 'Design',
  EVENTS: 'Events',
  COMMUNITY: 'Community'
};

const GROUP_ACCENT: Record<string, { bg: string; text: string; border: string; bar: string }> = {
  FACULTY: {
    bg: 'bg-[#141517] dark:bg-[#2A2D34]',
    text: 'text-white',
    border: 'border-[#141517] dark:border-[#41454F]',
    bar: 'bg-[#141517] dark:bg-[#FBBC04]'
  },
  ORGANIZERS: {
    bg: 'bg-[#4285F4]',
    text: 'text-white',
    border: 'border-[#4285F4]',
    bar: 'bg-[#4285F4]'
  },
  TECHNICAL: {
    bg: 'bg-[#EA4335]',
    text: 'text-white',
    border: 'border-[#EA4335]',
    bar: 'bg-[#EA4335]'
  },
  DESIGN: {
    bg: 'bg-[#FBBC04]',
    text: 'text-[#141517]',
    border: 'border-[#D99B00]',
    bar: 'bg-[#FBBC04]'
  },
  EVENTS: {
    bg: 'bg-[#34A853]',
    text: 'text-white',
    border: 'border-[#34A853]',
    bar: 'bg-[#34A853]'
  },
  COMMUNITY: {
    bg: 'bg-[#4285F4]',
    text: 'text-white',
    border: 'border-[#4285F4]',
    bar: 'bg-[#4285F4]'
  }
};

const GROUP_ORDER = ['FACULTY', 'ORGANIZERS', 'TECHNICAL', 'DESIGN', 'EVENTS', 'COMMUNITY'];

function getAccent(group: string) {
  return (
    GROUP_ACCENT[group] ?? {
      bg: 'bg-[#4285F4]',
      text: 'text-white',
      border: 'border-[#4285F4]',
      bar: 'bg-[#4285F4]'
    }
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function MemberSocials({ member, size = 'md' }: { member: IChapterMember; size?: 'sm' | 'md' }) {
  const iconCls = size === 'sm' ? 'w-4 h-4' : 'w-4 h-4';
  const btnCls =
    size === 'sm'
      ? 'h-9 w-9 inline-flex items-center justify-center rounded-lg bg-surface-muted border border-line text-muted hover:text-ink hover:border-ink/40 transition-colors'
      : 'h-10 w-10 inline-flex items-center justify-center rounded-xl bg-surface-muted border border-line text-ink hover:border-[#4285F4] hover:text-[#4285F4] transition-colors';

  const hasAny = member.githubUrl || member.linkedinUrl || member.twitterUrl || member.websiteUrl;
  if (!hasAny) return null;

  return (
    <div className="flex items-center gap-2">
      {member.githubUrl && (
        <a
          href={member.githubUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`${member.name} on GitHub`}
          className={btnCls}
        >
          <Github className={iconCls} />
        </a>
      )}
      {member.linkedinUrl && (
        <a
          href={member.linkedinUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`${member.name} on LinkedIn`}
          className={btnCls}
        >
          <Linkedin className={iconCls} />
        </a>
      )}
      {member.twitterUrl && (
        <a
          href={member.twitterUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`${member.name} on Twitter`}
          className={btnCls}
        >
          <Twitter className={iconCls} />
        </a>
      )}
      {member.websiteUrl && (
        <a
          href={member.websiteUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`${member.name} website`}
          className={btnCls}
        >
          <Globe className={iconCls} />
        </a>
      )}
    </div>
  );
}

/**
 * Original Arc List-inspired interactive team showcase built with Motion, React, and Tailwind.
 * Uses real repository/database GDG team members — NOT a licensed React Bits Pro copy.
 * 100% solid surfaces, zero glassmorphism.
 */
export function TeamDirectory({ members }: { members: IChapterMember[] }) {
  const prefersReduced = useReducedMotion();
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'arc' | 'grid'>('arc');
  const [activeIndex, setActiveIndex] = useState(0);

  const availableGroups = useMemo(
    () => GROUP_ORDER.filter((key) => members.some((m) => m.teamGroup === key)),
    [members]
  );

  const tabOptions = useMemo(
    () => [
      { value: 'ALL', label: GROUP_SHORT_LABELS.ALL },
      ...availableGroups.map((key) => ({
        value: key,
        label: GROUP_SHORT_LABELS[key] ?? GROUP_LABELS[key] ?? key
      }))
    ],
    [availableGroups]
  );

  const filteredMembers = useMemo(() => {
    if (selectedGroup === 'ALL') {
      return [...members].sort((a, b) => {
        const ga = GROUP_ORDER.indexOf(a.teamGroup);
        const gb = GROUP_ORDER.indexOf(b.teamGroup);
        if (ga !== gb) return ga - gb;
        return a.sortOrder - b.sortOrder;
      });
    }
    return members.filter((m) => m.teamGroup === selectedGroup);
  }, [members, selectedGroup]);

  useEffect(() => {
    setActiveIndex(0);
  }, [selectedGroup]);

  const safeActiveIndex = Math.min(activeIndex, Math.max(0, filteredMembers.length - 1));
  const activeMember = filteredMembers[safeActiveIndex];

  const goPrev = useCallback(() => {
    setActiveIndex((prev) =>
      filteredMembers.length > 0 ? (prev - 1 + filteredMembers.length) % filteredMembers.length : 0
    );
  }, [filteredMembers.length]);

  const goNext = useCallback(() => {
    setActiveIndex((prev) =>
      filteredMembers.length > 0 ? (prev + 1) % filteredMembers.length : 0
    );
  }, [filteredMembers.length]);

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
        <Users className="w-10 h-10 text-[#4285F4] mx-auto mb-3" />
        <h2 className="text-lg font-semibold text-ink">Team directory coming soon</h2>
        <p className="text-sm text-muted mt-1 max-w-md mx-auto">
          Add authorized organizer, lead, and faculty coordinator profiles from{' '}
          <code className="text-xs bg-surface-muted px-1.5 py-0.5 rounded border border-line">
            /admin/team
          </code>
          .
        </p>
      </div>
    );
  }

  // Show up to 7 cards centered around activeIndex on the curved arc (desktop/tablet)
  const arcSlots = [-3, -2, -1, 0, 1, 2, 3];

  return (
    <div className="space-y-8">
      {/* Controls bar: Group filters + Arc / Grid toggle */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-line">
        {tabOptions.length > 1 ? (
          <div
            role="tablist"
            aria-label="Filter team by group"
            className="flex items-center gap-1.5 overflow-x-auto pb-1"
          >
            {tabOptions.map((tab) => {
              const selected = selectedGroup === tab.value;
              return (
                <button
                  key={tab.value}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => setSelectedGroup(tab.value)}
                  className={
                    selected
                      ? 'relative px-4 py-2 rounded-xl text-xs font-semibold text-white shrink-0 cursor-pointer'
                      : 'relative px-4 py-2 rounded-xl text-xs font-semibold text-muted hover:text-ink bg-surface border border-line hover:border-ink/40 shrink-0 transition-colors cursor-pointer'
                  }
                >
                  {selected && (
                    <motion.span
                      layoutId="team-group-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-[#141517] dark:bg-[#4285F4] -z-10"
                    />
                  )}
                  {tab.label}
                </button>
              );
            })}
          </div>
        ) : (
          <div />
        )}

        <div className="inline-flex items-center self-start p-1 rounded-xl bg-surface-muted border border-line shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('arc')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              viewMode === 'arc'
                ? 'bg-surface text-ink border border-line'
                : 'text-muted hover:text-ink'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" /> Arc View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              viewMode === 'grid'
                ? 'bg-surface text-ink border border-line'
                : 'text-muted hover:text-ink'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Grid View
          </button>
        </div>
      </div>

      {/* Interactive Arc List Showcase */}
      {viewMode === 'arc' && activeMember && (
        <div
          className="space-y-8"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') goPrev();
            if (e.key === 'ArrowRight') goNext();
          }}
          aria-label="Interactive team member arc showcase. Use left and right arrow keys to navigate."
        >
          {/* Curved Arc Stage (desktop/tablet) */}
          <div className="hidden md:block relative rounded-3xl bg-surface border border-line pt-12 pb-10 px-6 overflow-hidden">
            {/* Subtle structural baseline arc decoration */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 -translate-x-1/2 -bottom-[520px] w-[1100px] h-[640px] rounded-[100%] border-t-2 border-dashed border-line"
            />

            <div className="relative h-[250px] flex items-center justify-center">
              {arcSlots.map((offset) => {
                if (filteredMembers.length === 1 && offset !== 0) return null;
                if (filteredMembers.length <= 3 && Math.abs(offset) > 1) return null;
                if (filteredMembers.length <= 5 && Math.abs(offset) > 2) return null;

                const memberIdx =
                  (safeActiveIndex + offset + filteredMembers.length * 10) % filteredMembers.length;
                const member = filteredMembers[memberIdx];
                const isCenter = offset === 0;
                const accent = getAccent(member.teamGroup);

                const xPx = offset * 138;
                const yPx = Math.abs(offset) * Math.abs(offset) * 14;
                const rotateDeg = offset * 5.5;
                const scale = isCenter ? 1.12 : Math.max(0.76, 1 - Math.abs(offset) * 0.08);
                const zIndex = 20 - Math.abs(offset);
                const opacity = Math.abs(offset) === 3 ? 0.52 : Math.abs(offset) === 2 ? 0.78 : 1;

                return (
                  <motion.button
                    key={`${offset}-${member.id}`}
                    type="button"
                    onClick={() => setActiveIndex(memberIdx)}
                    initial={false}
                    animate={{
                      x: xPx,
                      y: yPx,
                      rotate: prefersReduced ? 0 : rotateDeg,
                      scale,
                      opacity
                    }}
                    transition={
                      prefersReduced
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 320, damping: 28 }
                    }
                    style={{ zIndex }}
                    aria-label={`Select ${member.name}, ${member.role}`}
                    aria-pressed={isCenter}
                    className={`absolute flex flex-col items-center w-[132px] p-3 rounded-2xl bg-surface border-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4285F4] transition-colors ${
                      isCenter ? `${accent.border}` : 'border-line hover:border-ink/40'
                    }`}
                  >
                    <div className="relative w-[84px] h-[84px] rounded-2xl overflow-hidden bg-surface-muted border border-line">
                      {member.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={member.photoUrl}
                          alt={member.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div
                          className={`w-full h-full flex items-center justify-center font-bold text-xl ${accent.bg} ${accent.text}`}
                        >
                          {getInitials(member.name)}
                        </div>
                      )}
                    </div>
                    <p className="mt-2.5 text-xs font-bold text-ink truncate w-full text-center">
                      {member.name}
                    </p>
                    <p className="text-[10px] font-medium text-muted truncate w-full text-center mt-0.5">
                      {member.role}
                    </p>
                    {isCenter && <span className={`mt-2 h-1 w-8 rounded-full ${accent.bar}`} />}
                  </motion.button>
                );
              })}
            </div>

            {/* Arc navigation arrows + counter */}
            <div className="mt-4 flex items-center justify-between gap-4 relative z-30">
              <span className="font-mono text-xs text-muted tabular-nums">
                {String(safeActiveIndex + 1).padStart(2, '0')} /{' '}
                {String(filteredMembers.length).padStart(2, '0')}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous team member"
                  className="h-10 w-10 inline-flex items-center justify-center rounded-xl bg-surface-muted border border-line text-ink hover:border-ink/40 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next team member"
                  className="h-10 w-10 inline-flex items-center justify-center rounded-xl bg-[#141517] dark:bg-[#4285F4] text-white hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Mobile Horizontal Snap Selector */}
          <div className="md:hidden space-y-3">
            <div className="flex items-center gap-3 overflow-x-auto pb-2 snap-x snap-mandatory">
              {filteredMembers.map((member, idx) => {
                const isSelected = idx === safeActiveIndex;
                const accent = getAccent(member.teamGroup);
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`snap-center shrink-0 w-[112px] p-2.5 rounded-2xl bg-surface border-2 transition-colors flex flex-col items-center cursor-pointer ${
                      isSelected ? accent.border : 'border-line'
                    }`}
                  >
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-surface-muted border border-line">
                      {member.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={member.photoUrl}
                          alt={member.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div
                          className={`w-full h-full flex items-center justify-center font-bold text-base ${accent.bg} ${accent.text}`}
                        >
                          {getInitials(member.name)}
                        </div>
                      )}
                    </div>
                    <span className="mt-2 text-[11px] font-bold text-ink truncate w-full text-center">
                      {member.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Spotlight Detail Panel for Active Member */}
          <AnimatePresence mode="wait">
            <motion.article
              key={activeMember.id}
              initial={prefersReduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="rounded-3xl bg-surface border border-line overflow-hidden grid grid-cols-1 md:grid-cols-12"
            >
              <div className="md:col-span-4 bg-surface-muted border-b md:border-b-0 md:border-r border-line aspect-square md:aspect-auto md:min-h-[280px] relative">
                {activeMember.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeMember.photoUrl}
                    alt={activeMember.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className={`w-full h-full flex items-center justify-center font-bold text-5xl ${getAccent(activeMember.teamGroup).bg} ${getAccent(activeMember.teamGroup).text}`}
                  >
                    {getInitials(activeMember.name)}
                  </div>
                )}
              </div>

              <div className="md:col-span-8 p-7 sm:p-10 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold ${getAccent(activeMember.teamGroup).bg} ${getAccent(activeMember.teamGroup).text}`}
                    >
                      {GROUP_LABELS[activeMember.teamGroup] || activeMember.teamGroup}
                    </span>
                    <span className="font-mono text-xs text-muted">
                      Member #{String(safeActiveIndex + 1).padStart(2, '0')}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
                      {activeMember.name}
                    </h2>
                    <p className="mt-1 text-base font-semibold text-[#4285F4]">
                      {activeMember.role}
                    </p>
                  </div>

                  <p className="text-[15px] text-muted leading-relaxed max-w-2xl">
                    {activeMember.bio ||
                      `Part of the GDG on Campus Aditya University ${GROUP_LABELS[activeMember.teamGroup] || activeMember.teamGroup} supporting student-led engineering events and community projects.`}
                  </p>
                </div>

                <div className="pt-5 border-t border-line flex flex-wrap items-center justify-between gap-4">
                  <MemberSocials member={activeMember} />
                  <div className="flex items-center gap-2 md:hidden">
                    <button
                      type="button"
                      onClick={goPrev}
                      aria-label="Previous member"
                      className="h-9 w-9 inline-flex items-center justify-center rounded-lg bg-surface-muted border border-line text-ink"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={goNext}
                      aria-label="Next member"
                      className="h-9 w-9 inline-flex items-center justify-center rounded-lg bg-[#141517] dark:bg-[#4285F4] text-white"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.article>
          </AnimatePresence>

          {/* Compact Roster Strip so entire team is scannable at a glance */}
          <div className="pt-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted mb-4">
              Full Roster ({filteredMembers.length})
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {filteredMembers.map((member, idx) => {
                const isSelected = idx === safeActiveIndex;
                const accent = getAccent(member.teamGroup);
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`flex items-center gap-3 p-3 rounded-2xl bg-surface border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? `${accent.border} bg-surface-muted`
                        : 'border-line hover:border-ink/40'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl overflow-hidden bg-surface-muted border border-line shrink-0">
                      {member.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={member.photoUrl}
                          alt={member.name}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div
                          className={`w-full h-full flex items-center justify-center font-bold text-xs ${accent.bg} ${accent.text}`}
                        >
                          {getInitials(member.name)}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-ink truncate">{member.name}</p>
                      <p className="text-[11px] text-muted truncate">{member.role}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Structured Grid View */}
      {viewMode === 'grid' && (
        <div className="space-y-14">
          {visibleGroups.map((group) => {
            const accent = getAccent(group.key);
            return (
              <section key={group.key}>
                <div className="flex items-center gap-3 mb-6">
                  <span className={`w-3 h-3 rounded-full ${accent.bar}`} />
                  <h2 className="text-2xl font-bold tracking-tight text-ink">{group.label}</h2>
                  <span className="font-mono text-xs text-muted">({group.members.length})</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {group.members.map((member) => (
                    <article
                      key={member.id}
                      className="rounded-2xl bg-surface border border-line p-6 flex flex-col gap-4 hover:border-ink/40 transition-colors"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-2xl overflow-hidden bg-surface-muted border border-line shrink-0">
                          {member.photoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={member.photoUrl}
                              alt={member.name}
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <div
                              className={`w-full h-full flex items-center justify-center font-bold text-xl ${accent.bg} ${accent.text}`}
                            >
                              {getInitials(member.name)}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-bold text-ink truncate">{member.name}</h3>
                          <p className="text-xs font-semibold text-[#4285F4] mt-0.5">
                            {member.role}
                          </p>
                        </div>
                      </div>
                      {member.bio && (
                        <p className="text-sm text-muted leading-relaxed flex-1">{member.bio}</p>
                      )}
                      <div className="pt-2 border-t border-line">
                        <MemberSocials member={member} size="sm" />
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
