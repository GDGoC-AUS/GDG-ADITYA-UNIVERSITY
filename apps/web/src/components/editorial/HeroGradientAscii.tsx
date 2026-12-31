'use client';

import React, { useEffect, useState } from 'react';
import GradientASCII from '@/components/react-bits/GradientASCII';

const GDG_COLORS = ['#4285F4', '#EA4335', '#FBBC04', '#34A853'];

function supportsWebGL2(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

export function HeroGradientAscii() {
  const [canAnimate, setCanAnimate] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setCanAnimate(!mq.matches && supportsWebGL2());
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  return (
    <div aria-hidden="true" className="hero-ascii-bg">
      {/* Subtle layered ambient depth grid (works in static fallback too) */}
      <div className="hero-depth-grid" />
      <div className="hero-ambient-glow" />

      {canAnimate ? (
        <GradientASCII
          colors={GDG_COLORS}
          shape="horizon"
          characters="</>{}[]01GDG#*+=-"
          cellSize={18}
          density={0.68}
          glyphOpacity={0.42}
          glow={0.12}
          gradientOpacity={0.22}
          softness={0.85}
          scale={1.15}
          flow={0.55}
          speed={0.4}
          grain={0.03}
          mouseInteraction={true}
          scrambleRadius={90}
          lightMode={true}
          intro={true}
          className="w-full h-full"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 55% 50% at 15% 25%, rgba(66,133,244,0.14), transparent 70%), radial-gradient(ellipse 45% 45% at 85% 20%, rgba(234,67,53,0.11), transparent 70%), radial-gradient(ellipse 50% 50% at 80% 85%, rgba(52,168,83,0.11), transparent 70%), radial-gradient(ellipse 40% 40% at 25% 80%, rgba(251,188,4,0.12), transparent 70%)'
          }}
        />
      )}
    </div>
  );
}
