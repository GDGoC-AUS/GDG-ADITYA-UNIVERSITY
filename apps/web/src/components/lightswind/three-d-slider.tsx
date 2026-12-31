'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface ThreeDSliderItem {
  id: string;
  title: string;
  subtitle?: string;
  image?: string | null;
  href: string;
}

export function ThreeDSlider({ items }: { items: ThreeDSliderItem[] }) {
  const [active, setActive] = useState(0);
  const reduced = useReducedMotion();

  if (!items.length) return null;

  const total = items.length;
  const prev = () => setActive((i) => (i - 1 + total) % total);
  const next = () => setActive((i) => (i + 1) % total);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      prev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      next();
    }
  };

  return (
    <div
      className="three-d-slider"
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured events showcase"
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      <div className="three-d-slider__stage">
        {items.map((item, idx) => {
          let offset = idx - active;
          if (offset > total / 2) offset -= total;
          if (offset < -total / 2) offset += total;
          const abs = Math.abs(offset);
          const isCurrent = offset === 0;

          return (
            <motion.div
              key={item.id}
              className={`three-d-slider__card ${isCurrent ? 'is-active' : ''}`}
              initial={false}
              animate={
                reduced
                  ? { opacity: isCurrent ? 1 : 0.45, scale: isCurrent ? 1 : 0.9, x: offset * 180 }
                  : {
                      x: `${offset * 56}%`,
                      scale: isCurrent ? 1 : Math.max(0.76, 1 - abs * 0.14),
                      rotateY: offset * -22,
                      opacity: abs > 2 ? 0 : Math.max(0.35, 1 - abs * 0.34),
                      zIndex: 10 - abs
                    }
              }
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => (isCurrent ? undefined : setActive(idx))}
              style={{ pointerEvents: abs > 2 ? 'none' : 'auto' }}
            >
              <Link href={item.href} className="three-d-slider__link" draggable={false}>
                <div className="three-d-slider__media">
                  {item.image ? (
                    <img src={item.image} alt={item.title} draggable={false} />
                  ) : (
                    <div className="three-d-slider__placeholder">
                      <img src="/gdg-aditya-logo.svg" alt="GDG on Campus" />
                    </div>
                  )}
                </div>
                <div className="three-d-slider__meta">
                  <h3>{item.title}</h3>
                  {item.subtitle ? <p>{item.subtitle}</p> : null}
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>

      {total > 1 ? (
        <div className="three-d-slider__controls">
          <button type="button" onClick={prev} aria-label="Previous event">
            <ChevronLeft size={18} />
          </button>
          <span className="three-d-slider__count">
            {active + 1} / {total}
          </span>
          <button type="button" onClick={next} aria-label="Next event">
            <ChevronRight size={18} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default ThreeDSlider;
