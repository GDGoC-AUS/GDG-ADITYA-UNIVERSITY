'use client';

import React from 'react';
import {
  GlassAccordion,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionTrigger
} from '@/components/liquid-glass/glass-accordion';

export function FaqAccordion({ faqs }: { faqs: Array<{ question: string; answer: string }> }) {
  if (faqs.length === 0) return null;

  return (
    <div className="gdg-backdrop-mesh rounded-[28px] p-5 sm:p-7 border border-line text-ink">
      <GlassAccordion variant="tiles" defaultValue={[`faq-0`]}>
        {faqs.map((faq, idx) => (
          <GlassAccordionItem key={faq.question} value={`faq-${idx}`}>
            <GlassAccordionTrigger>{faq.question}</GlassAccordionTrigger>
            <GlassAccordionContent>{faq.answer}</GlassAccordionContent>
          </GlassAccordionItem>
        ))}
      </GlassAccordion>
    </div>
  );
}
