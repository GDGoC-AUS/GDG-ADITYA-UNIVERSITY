'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

export interface TextMorphWord {
  text: string;
  colorClass?: string;
}

const DEFAULT_WORDS: TextMorphWord[] = [
  { text: 'Build', colorClass: 'text-[#4285F4]' },
  { text: 'Learn', colorClass: 'text-[#EA4335]' },
  { text: 'Create', colorClass: 'text-[#D99B00] dark:text-[#FBBC04]' },
  { text: 'Connect', colorClass: 'text-[#34A853]' },
  { text: 'Innovate', colorClass: 'text-[#4285F4]' }
];

interface KeyedChar {
  id: string;
  char: string;
}

/**
 * Assigns stable layout keys to shared characters across words so matching
 * letters glide smoothly into their new horizontal positions during morphing.
 * Original implementation built with Motion + React (not a licensed React Bits Pro copy).
 */
function buildKeyedChars(word: string): KeyedChar[] {
  const counts = new Map<string, number>();
  return Array.from(word).map((rawChar) => {
    const lower = rawChar.toLowerCase();
    const occurrence = (counts.get(lower) ?? 0) + 1;
    counts.set(lower, occurrence);
    return {
      id: `${lower}-${occurrence}`,
      char: rawChar
    };
  });
}

export function TextMorph({
  words = DEFAULT_WORDS,
  intervalMs = 2400,
  className = ''
}: {
  words?: TextMorphWord[];
  intervalMs?: number;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (prefersReduced || words.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % words.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs, prefersReduced, words.length]);

  const current = words[index] ?? words[0];
  const chars = useMemo(() => buildKeyedChars(current.text), [current.text]);

  if (prefersReduced) {
    return (
      <span className={`inline-block ${current.colorClass ?? ''} ${className}`}>
        {current.text}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-baseline relative align-baseline ${current.colorClass ?? ''} ${className}`}
      aria-live="polite"
      aria-atomic="true"
    >
      <span className="sr-only">{current.text}</span>
      <span className="inline-flex items-baseline" aria-hidden="true">
        <AnimatePresence mode="popLayout" initial={false}>
          {chars.map((item) => (
            <motion.span
              key={item.id}
              layoutId={`morph-${item.id}`}
              initial={{ opacity: 0, y: '0.32em' }}
              animate={{ opacity: 1, y: '0em' }}
              exit={{ opacity: 0, y: '-0.28em' }}
              transition={{
                layout: { type: 'spring', stiffness: 360, damping: 32 },
                opacity: { duration: 0.22 },
                y: { duration: 0.26, ease: [0.22, 1, 0.36, 1] }
              }}
              className="inline-block whitespace-pre"
            >
              {item.char}
            </motion.span>
          ))}
        </AnimatePresence>
      </span>
    </span>
  );
}
