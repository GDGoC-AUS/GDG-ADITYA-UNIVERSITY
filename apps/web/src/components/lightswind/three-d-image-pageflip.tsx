'use client';

import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface PageflipPage {
  number: string;
  title: string;
  body: string;
  accent: string;
}

export function ThreeDImagePageflip({ pages }: { pages: PageflipPage[] }) {
  const [index, setIndex] = useState(0);
  const reduced = useReducedMotion();

  if (!pages.length) return null;

  const prev = () => setIndex((i) => Math.max(0, i - 1));
  const next = () => setIndex((i) => Math.min(pages.length - 1, i + 1));

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      prev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      next();
    }
  };

  const current = pages[index];

  return (
    <div
      className="pageflip-book"
      role="region"
      aria-label="Chapter principles interactive flipbook"
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      <div className="pageflip-book__viewport">
        <motion.article
          key={current.number}
          className="pageflip-book__page"
          style={{ borderTopColor: current.accent }}
          initial={reduced ? false : { rotateY: -28, opacity: 0.4, scale: 0.97 }}
          animate={reduced ? undefined : { rotateY: 0, opacity: 1, scale: 1 }}
          transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="pageflip-book__cover-brand">
            <img src="/gdg-aditya-logo.svg" alt="" width={38} height={22} />
            <span style={{ color: current.accent }}>Chapter / {current.number}</span>
          </div>
          <h3>{current.title}</h3>
          <p>{current.body}</p>
        </motion.article>
      </div>

      <div className="pageflip-book__controls">
        <button type="button" onClick={prev} disabled={index === 0} aria-label="Previous page">
          <ChevronLeft size={16} /> Prev
        </button>
        <div className="pageflip-book__dots" role="tablist" aria-label="Book pages">
          {pages.map((p, i) => (
            <button
              key={p.number}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Page ${i + 1}: ${p.title}`}
              className={i === index ? 'is-active' : ''}
              style={i === index ? { background: p.accent } : undefined}
              onClick={() => setIndex(i)}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={next}
          disabled={index === pages.length - 1}
          aria-label="Next page"
        >
          Next <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

export default ThreeDImagePageflip;
