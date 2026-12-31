'use client';

import React, { useEffect, useState } from 'react';
import Threads from '@/components/react-bits/Threads';

/**
 * Full-page React Bits Threads + Blueprint background for /projects.
 * Technical generative flow lines in GDG blue & green with perspective grid depth.
 */
export function ProjectsThreadsBand() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  return (
    <div aria-hidden="true" className="projects-threads-bg">
      <div className="projects-threads-bg__grid" />
      <Threads
        color="#4285F4"
        accentColor="#34A853"
        amplitude={1.15}
        distance={0.22}
        enableMouseInteraction={!reduced}
        lineCount={38}
        thickness={1.4}
        softness={0.38}
        speed={reduced ? 0 : 0.6}
        waves={2.1}
        opacity={0.88}
        paused={reduced}
        className="w-full h-full"
      />
      <div className="projects-threads-bg__scrim" />
    </div>
  );
}
