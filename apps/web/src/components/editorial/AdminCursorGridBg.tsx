'use client';

import React, { useEffect, useState } from 'react';
import CursorGrid from '@/components/react-bits/CursorGrid';

export function AdminCursorGridBg() {
  const [canRender, setCanRender] = useState(false);

  useEffect(() => {
    const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mqHover = window.matchMedia('(hover: hover)');
    const update = () => setCanRender(!mqReduce.matches && mqHover.matches);
    update();
    mqReduce.addEventListener?.('change', update);
    return () => mqReduce.removeEventListener?.('change', update);
  }, []);

  if (!canRender) return null;

  return (
    <div aria-hidden="true" className="absolute inset-0 pointer-events-none opacity-55">
      <CursorGrid
        cellSize={32}
        color="#4285F4"
        gridColor="#d7d8d2"
        radius={130}
        gridOpacity={0.5}
        fillOpacity={0.08}
        maxOpacity={0.35}
        spotlight={0.18}
        clickPulse={false}
        lightMode={true}
        intro={false}
      />
    </div>
  );
}
