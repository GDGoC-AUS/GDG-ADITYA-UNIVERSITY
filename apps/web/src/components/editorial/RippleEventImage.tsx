'use client';

import React, { useEffect, useState } from 'react';
import RippleDistortion from '@/components/react-bits/RippleDistortion';

function supportsWebGL(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl') || canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

export function RippleEventImage({
  src,
  alt,
  className = ''
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [canRipple, setCanRipple] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setCanRipple(!mq.matches && supportsWebGL());
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: 'var(--paper-deep)' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        className="w-full h-full object-cover block"
        loading="eager"
      />
      {canRipple && (
        <div className="absolute inset-0 z-10">
          <RippleDistortion
            src={src}
            brushSize={90}
            strength={0.04}
            swirl={0.2}
            rings={2}
            spread={0.35}
            fade={0.94}
            dispersion={0.16}
            glint={0.12}
            grayscale={false}
            trigger="hover"
            quality="medium"
            enabled={true}
            className="w-full h-full"
          />
        </div>
      )}
    </div>
  );
}
