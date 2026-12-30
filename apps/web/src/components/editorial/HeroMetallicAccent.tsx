'use client';

import React, { useEffect, useState } from 'react';
import MetallicPaint from '@/components/react-bits/MetallicPaint';

function supportsWebGL2(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

export function HeroMetallicAccent({ word }: { word: string }) {
  const [canRender, setCanRender] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setCanRender(!mq.matches && supportsWebGL2());
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  return (
    <span className="hero-metallic-accent">
      <span className="sr-only">{word}</span>
      {canRender ? (
        <span aria-hidden="true" className="hero-metallic-canvas">
          <MetallicPaint
            text={word}
            fontFamily="Georgia, 'Times New Roman', serif"
            fontWeight={700}
            color="#4285F4"
            backgroundColor="transparent"
            density={1.2}
            softness={0.3}
            dispersion={0.28}
            distortion={0.06}
            speed={0.5}
            scale={0.94}
            mouseTilt={0.3}
            lightMode={true}
            intro={true}
            className="w-full h-full"
          />
        </span>
      ) : (
        <span aria-hidden="true" style={{ color: '#4285F4' }}>
          {word}
        </span>
      )}
    </span>
  );
}
