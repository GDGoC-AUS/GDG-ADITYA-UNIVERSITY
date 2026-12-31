'use client';

import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

export interface PublicTeamMember {
  id: string;
  name: string;
  role: string;
  teamGroup: string;
  bio: string | null;
  photoUrl: string | null;
  githubUrl: string | null;
  linkedinUrl: string | null;
  twitterUrl: string | null;
  websiteUrl: string | null;
}

const GROUP_META: Record<
  string,
  { label: string; accent: string; style: 'tilt' | 'spotlight' | 'reveal' | 'magic' }
> = {
  TECHNICAL: { label: 'Technical', accent: '#4285F4', style: 'tilt' },
  EVENTS: { label: 'Events', accent: '#EA4335', style: 'spotlight' },
  DESIGN: { label: 'Design', accent: '#FBBC04', style: 'reveal' },
  MARKETING: { label: 'Marketing & Media', accent: '#34A853', style: 'magic' },
  MEDIA: { label: 'Media', accent: '#34A853', style: 'magic' }
};

function MemberCard({
  member,
  accent,
  variant
}: {
  member: PublicTeamMember;
  accent: string;
  variant: 'tilt' | 'spotlight' | 'reveal' | 'magic';
}) {
  const reduced = useReducedMotion();
  const [coords, setCoords] = useState({ x: 50, y: 50 });
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const onMove = (e: React.MouseEvent<HTMLElement>) => {
    if (reduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    setCoords({ x: px, y: py });
    if (variant === 'tilt') {
      setTilt({ rx: ((py - 50) / 50) * -8, ry: ((px - 50) / 50) * 8 });
    }
  };

  const onLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  const socialLinks = [
    member.githubUrl && { label: 'GitHub', href: member.githubUrl },
    member.linkedinUrl && { label: 'LinkedIn', href: member.linkedinUrl },
    member.twitterUrl && { label: 'Twitter', href: member.twitterUrl },
    member.websiteUrl && { label: 'Website', href: member.websiteUrl }
  ].filter(Boolean) as { label: string; href: string }[];

  return (
    <motion.article
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      animate={
        reduced
          ? undefined
          : variant === 'tilt'
            ? { rotateX: tilt.rx, rotateY: tilt.ry }
            : undefined
      }
      whileHover={reduced ? undefined : variant === 'reveal' ? { scale: 1.02 } : { y: -4 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="relative overflow-hidden border border-[rgba(27,28,30,0.14)] bg-white p-6"
      style={{
        borderTop: `3px solid ${accent}`,
        transformStyle: 'preserve-3d',
        boxShadow: '0 10px 28px -18px rgba(16,17,20,0.22)'
      }}
    >
      {variant === 'spotlight' ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 hover:opacity-100"
          style={{
            background: `radial-gradient(240px circle at ${coords.x}% ${coords.y}%, rgba(234,67,53,0.18), transparent 70%)`
          }}
        />
      ) : null}

      {variant === 'magic' ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(220px circle at ${coords.x}% ${coords.y}%, rgba(52,168,83,0.12), transparent 70%)`
          }}
        />
      ) : null}

      <div className="relative z-10 flex items-center gap-4">
        {member.photoUrl ? (
          <img
            src={member.photoUrl}
            alt={member.name}
            className="h-16 w-16 shrink-0 rounded-full border border-[rgba(27,28,30,0.12)] object-cover"
          />
        ) : (
          <div
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-lg font-bold text-white"
            style={{ background: accent }}
            aria-hidden="true"
          >
            {member.name.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="min-w-0">
          <h3 className="truncate text-lg font-bold tracking-tight text-[#101114]">
            {member.name}
          </h3>
          <p
            className="text-xs font-semibold uppercase tracking-[0.08em]"
            style={{ color: accent }}
          >
            {member.role}
          </p>
        </div>
      </div>

      {member.bio ? (
        <p className="relative z-10 mt-4 text-sm leading-6 text-[#55585a]">{member.bio}</p>
      ) : null}

      {socialLinks.length ? (
        <div className="relative z-10 mt-4 flex flex-wrap gap-3 text-xs font-semibold">
          {socialLinks.map((s) => (
            <a
              key={s.label}
              href={s.href}
              target="_blank"
              rel="noreferrer"
              className="underline decoration-[rgba(27,28,30,0.28)] underline-offset-4 hover:text-[#101114]"
              style={{ color: accent }}
            >
              {s.label} ↗
            </a>
          ))}
        </div>
      ) : null}
    </motion.article>
  );
}

export function TeamGroupShowcase({ members }: { members: PublicTeamMember[] }) {
  const grouped = members.reduce<Record<string, PublicTeamMember[]>>((acc, m) => {
    const key = (m.teamGroup || 'COMMUNITY').toUpperCase();
    if (!acc[key]) acc[key] = [];
    acc[key].push(m);
    return acc;
  }, {});

  const groupKeys = Object.keys(grouped);

  if (!groupKeys.length) {
    return (
      <div className="deferred-page__notice" role="status">
        No active team members have been published yet.
      </div>
    );
  }

  return (
    <div className="space-y-12" style={{ perspective: 1100 }}>
      {groupKeys.map((key) => {
        const meta = GROUP_META[key] ?? {
          label: key.charAt(0) + key.slice(1).toLowerCase(),
          accent: '#4285F4',
          style: 'reveal' as const
        };
        const list = grouped[key];

        return (
          <section key={key} aria-labelledby={`team-group-${key}`}>
            <div className="mb-5 flex items-center justify-between border-b border-[rgba(27,28,30,0.14)] pb-3">
              <h2
                id={`team-group-${key}`}
                className="text-2xl font-bold tracking-tight text-[#101114]"
              >
                {meta.label}
              </h2>
              <span
                className="text-xs font-semibold uppercase tracking-[0.1em]"
                style={{ color: meta.accent }}
              >
                {list.length} {list.length === 1 ? 'member' : 'members'}
              </span>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((member) => (
                <MemberCard
                  key={member.id}
                  member={member}
                  accent={meta.accent}
                  variant={meta.style}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
