'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

/**
 * Displays the exact official Google Developer Groups on Campus — Aditya University
 * logo with a genuine transparent alpha-masked PNG background directly on the hero.
 * Zero black card, zero translucent box, zero extra wordmark or decorative text.
 */
export function OfficialHeroLogo() {
  const reduced = useReducedMotion();

  return (
    <motion.div
      className="hero-official-logo"
      initial={reduced ? false : { opacity: 0, scale: 0.96, y: 10 }}
      animate={reduced ? undefined : { opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
    >
      <motion.div
        className="hero-official-logo__stage"
        animate={reduced ? undefined : { y: [0, -5, 0] }}
        transition={
          reduced
            ? undefined
            : { duration: 7.5, repeat: Infinity, ease: 'easeInOut' }
        }
      >
        <img
          src="/gdg-official-logo.png"
          alt="Google Developer Groups on Campus — Aditya University"
          className="hero-official-logo__img"
          draggable={false}
        />
      </motion.div>
    </motion.div>
  );
}
