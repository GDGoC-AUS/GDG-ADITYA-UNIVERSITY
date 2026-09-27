'use client';

import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';

type PointerState = {
  x: number;
  y: number;
  rotateX: number;
  rotateY: number;
  shadowX: number;
  shadowY: number;
};

const INITIAL_POINTER: PointerState = {
  x: 50,
  y: 50,
  rotateX: 0,
  rotateY: 0,
  shadowX: 0,
  shadowY: 14
};

export function InteractiveGdgLogo() {
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<number | null>(null);
  const targetRef = useRef(INITIAL_POINTER);
  const currentRef = useRef(INITIAL_POINTER);
  const [pointer, setPointer] = useState(INITIAL_POINTER);
  const [interactive, setInteractive] = useState(false);

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarsePointer = window.matchMedia('(pointer: coarse)');

    const updateAvailability = () => {
      setInteractive(!reducedMotion.matches && !coarsePointer.matches);
    };

    updateAvailability();
    reducedMotion.addEventListener('change', updateAvailability);
    coarsePointer.addEventListener('change', updateAvailability);

    return () => {
      reducedMotion.removeEventListener('change', updateAvailability);
      coarsePointer.removeEventListener('change', updateAvailability);
    };
  }, []);

  useEffect(() => {
    if (!interactive) return;

    const animate = () => {
      const current = currentRef.current;
      const target = targetRef.current;
      const ease = 0.12;

      current.x += (target.x - current.x) * ease;
      current.y += (target.y - current.y) * ease;
      current.rotateX += (target.rotateX - current.rotateX) * ease;
      current.rotateY += (target.rotateY - current.rotateY) * ease;
      current.shadowX += (target.shadowX - current.shadowX) * ease;
      current.shadowY += (target.shadowY - current.shadowY) * ease;

      setPointer({ ...current });
      frameRef.current = requestAnimationFrame(animate);
    };

    frameRef.current = requestAnimationFrame(animate);

    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [interactive]);

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!interactive || !stageRef.current) return;

    const rect = stageRef.current.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;

    const normalizedX = (x - 50) / 50;
    const normalizedY = (y - 50) / 50;

    targetRef.current = {
      x,
      y,
      rotateX: normalizedY * -2.2,
      rotateY: normalizedX * 2.2,
      shadowX: normalizedX * 16,
      shadowY: 14 + normalizedY * 10
    };
  };

  const resetPointer = () => {
    targetRef.current = INITIAL_POINTER;
  };

  return (
    <div
      ref={stageRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetPointer}
      className="relative flex aspect-square w-full max-w-[420px] items-center justify-center touch-none select-none"
      aria-hidden="true"
    >
      <div
        className="pointer-events-none absolute inset-[12%] rounded-full opacity-70 blur-3xl transition-opacity duration-500"
        style={{
          background: `radial-gradient(circle at ${pointer.x}% ${pointer.y}%, rgba(66,133,244,0.18), transparent 48%)`
        }}
      />

      <div
        className="pointer-events-none absolute inset-[17%] rounded-[36px] bg-black/60 blur-2xl"
        style={{
          transform: `translate3d(${pointer.shadowX}px, ${pointer.shadowY}px, 0) scale(0.88)`
        }}
      />

      <div
        className="relative flex h-[68%] w-[68%] items-center justify-center rounded-[32px] border border-white/[0.07] bg-white/[0.025] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-sm"
        style={{
          transform: `perspective(900px) rotateX(${pointer.rotateX}deg) rotateY(${pointer.rotateY}deg) translateZ(0)`
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 rounded-[32px] opacity-80"
          style={{
            background: `radial-gradient(circle at ${pointer.x}% ${pointer.y}%, rgba(255,255,255,0.12), transparent 38%)`
          }}
        />

        <img
          src="/gdg-logo.svg"
          alt=""
          draggable={false}
          className="relative z-10 h-auto w-[58%] max-w-[190px] object-contain drop-shadow-[0_18px_28px_rgba(0,0,0,0.34)]"
        />
      </div>
    </div>
  );
}
