'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Plus } from 'lucide-react';

export function FaqAccordion({ faqs }: { faqs: Array<{ question: string; answer: string }> }) {
  const prefersReduced = useReducedMotion();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  if (faqs.length === 0) return null;

  return (
    <div className="rounded-3xl bg-surface border border-line overflow-hidden divide-y divide-line">
      {faqs.map((faq, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div key={faq.question}>
            <button
              type="button"
              onClick={() => setOpenIndex((prev) => (prev === idx ? null : idx))}
              aria-expanded={isOpen}
              className="w-full px-6 sm:px-8 py-5 flex items-center justify-between gap-4 text-left hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <span className="flex items-start gap-4 min-w-0">
                <span className="font-mono text-xs font-semibold text-[#4285F4] mt-1 shrink-0 tabular-nums">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="text-[15px] sm:text-base font-semibold text-ink">
                  {faq.question}
                </span>
              </span>
              <span
                className={`h-8 w-8 rounded-lg inline-flex items-center justify-center border border-line shrink-0 transition-transform duration-200 ${
                  isOpen
                    ? 'bg-[#141517] dark:bg-[#4285F4] text-white rotate-45 border-transparent'
                    : 'bg-surface-muted text-ink'
                }`}
              >
                <Plus className="w-4 h-4" />
              </span>
            </button>

            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  initial={prefersReduced ? false : { height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={prefersReduced ? undefined : { height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="px-6 sm:px-8 pb-6 pl-14 sm:pl-[4.25rem] text-sm text-muted leading-relaxed">
                    {faq.answer}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
