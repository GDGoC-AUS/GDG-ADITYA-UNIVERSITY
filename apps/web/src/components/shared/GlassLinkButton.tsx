'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ExternalLink, Github, Sparkles, Users } from 'lucide-react';
import { GlassButton, type GlassButtonProps } from '@/components/liquid-glass';

export type GlassLinkIconName =
  'arrow-left' | 'arrow-right' | 'external-link' | 'github' | 'sparkles' | 'users';

const ICONS: Record<GlassLinkIconName, React.ReactElement> = {
  'arrow-left': <ArrowLeft />,
  'arrow-right': <ArrowRight />,
  'external-link': <ExternalLink />,
  github: <Github />,
  sparkles: <Sparkles />,
  users: <Users />
};

export interface GlassLinkButtonProps extends Omit<
  GlassButtonProps,
  'asChild' | 'icon' | 'children'
> {
  href: string;
  external?: boolean;
  iconName?: GlassLinkIconName;
  children: React.ReactNode;
}

/**
 * Client wrapper around official Liquid Glass `GlassButton` with `asChild`.
 * Keeps `<Link>` / `<a>` inside the client boundary so Next.js 15.5 Server Components
 * do not pass an RSC lazy element reference into `React.Children.only`.
 */
export function GlassLinkButton({
  href,
  external = false,
  iconName,
  children,
  ...props
}: GlassLinkButtonProps) {
  const icon = iconName ? ICONS[iconName] : undefined;

  return (
    <GlassButton asChild icon={icon} {...props}>
      {external ? (
        <a href={href} target="_blank" rel="noreferrer">
          {children}
        </a>
      ) : (
        <Link href={href}>{children}</Link>
      )}
    </GlassButton>
  );
}
