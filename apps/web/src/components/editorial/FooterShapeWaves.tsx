'use client';

import React, { useEffect, useState } from 'react';
import ShapeWaves from '@/components/react-bits/ShapeWaves';

export function FooterShapeWaves() {
  const [canRender, setCanRender] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const hasGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    const update = () => setCanRender(!mq.matches && hasGpu);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  if (!canRender || failed) {
    return (
      <div
        aria-hidden="true"
        className="footer-shapewaves-fallback"
      >
        <span>&lt;/&gt; GDGoC AUS</span>
      </div>
    );
  }

  return (
    <div aria-hidden="true" className="footer-shapewaves-wrap">
      <ShapeWaves
        text="</> GDGoC AUS"
        fontFamily='Geist, "Geist Sans", system-ui, sans-serif'
        fontWeight={500}
        textSize={0.6}
        shapes="mixed"
        cellSize={10}
        dotSize={0.75}
        color="#929292"
        hoverColor="#ffffff"
        backgroundColor="#000000"
        speed={1}
        scale={1}
        contrast={1}
        brightness={0.4}
        flow={0}
        direction={0}
        fade={0.25}
        interactive={true}
        splashRadius={40}
        splashStrength={0.4}
        glow={0.35}
        intro={true}
        introDuration={1.6}
        paused={false}
        onError={() => setFailed(true)}
        className="w-full h-full"
      />
    </div>
  );
}
