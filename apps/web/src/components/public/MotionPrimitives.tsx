'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

export function EditorialReveal({
  children,
  className = '',
  delay = 0,
  y = 20
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function ColorBarRule({ className = '' }: { className?: string }) {
  return (
    <div
      className={`h-1 w-24 grid grid-cols-4 overflow-hidden rounded-full ${className}`}
      aria-hidden="true"
    >
      <div className="bg-[#4285F4]" />
      <div className="bg-[#EA4335]" />
      <div className="bg-[#FBBC04]" />
      <div className="bg-[#34A853]" />
    </div>
  );
}

const MARQUEE_ITEMS = [
  { label: 'Workshops', color: 'bg-[#4285F4]' },
  { label: 'Cloud Study Jams', color: 'bg-[#EA4335]' },
  { label: 'Hackathons', color: 'bg-[#FBBC04]' },
  { label: 'Tech Talks', color: 'bg-[#34A853]' },
  { label: 'Open Source', color: 'bg-[#4285F4]' },
  { label: 'Design Systems', color: 'bg-[#EA4335]' },
  { label: 'AI & ML Labs', color: 'bg-[#FBBC04]' },
  { label: 'Student Projects', color: 'bg-[#34A853]' }
];

export function MarqueeStrip() {
  const renderItems = (prefix: string) =>
    MARQUEE_ITEMS.map((item) => (
      <span
        key={`${prefix}-${item.label}`}
        className="inline-flex items-center gap-3 px-6 text-xs sm:text-[13px] font-mono font-semibold uppercase tracking-[0.16em] text-white whitespace-nowrap"
      >
        <span className={`w-2 h-2 rounded-full ${item.color}`} />
        {item.label}
      </span>
    ));

  return (
    <div
      className="w-full bg-[#141517] border-y border-[#2A2D34] py-4 overflow-hidden select-none"
      aria-label="Community activities"
    >
      <div className="gdg-marquee-track">
        <div className="flex items-center">{renderItems('a')}</div>
        <div className="flex items-center" aria-hidden="true">
          {renderItems('b')}
        </div>
      </div>
    </div>
  );
}
