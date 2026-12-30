'use client';

import React, { useEffect, useState } from 'react';
import Waves from '@/components/react-bits/Waves';

/**
 * Full-page React Bits Waves background for /announcements (Updates).
 * Rich GDG blue & green flowing ribbons with restrained yellow/red highlights,
 * extending continuously behind the heading and updates content.
 */
export function AnnouncementsGlitchBand() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  return (
    <div aria-hidden="true" className="updates-waves-bg">
      <div className="updates-waves-bg__glow" />
      <Waves
        lineColor="#4285F4"
        accentColor="#34A853"
        backgroundColor="#0d111a"
        lineStyle="solid"
        spacing={22}
        lineWidth={1.6}
        amplitude={34}
        scale={0.0045}
        twist={0.8}
        speed={reduced ? 0 : 0.72}
        variation={0.65}
        mouseInteraction={!reduced}
        mouseRadius={180}
        mouseStrength={0.65}
        clickRipple={!reduced}
        intro={true}
        fade={0.14}
        opacity={0.92}
        paused={reduced}
        className="w-full h-full"
      />
      <div className="updates-waves-bg__scrim" />
    </div>
  );
}
