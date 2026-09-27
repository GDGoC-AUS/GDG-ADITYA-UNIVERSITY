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
  hue: number;
};

const INITIAL_POINTER: PointerState = {
  x: 50,
  y: 50,
  rotateX: 0,
  rotateY: 0,
  shadowX: 0,
  shadowY: 14,
  hue: 210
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
      current.hue += (target.hue - current.hue) * ease;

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
    const angle = Math.atan2(normalizedY, normalizedX);
    const hue = ((angle * 180) / Math.PI + 360 + 210) % 360;

    targetRef.current = {
      x,
      y,
      rotateX: normalizedY * -2.2,
      rotateY: normalizedX * 2.2,
      shadowX: normalizedX * 16,
      shadowY: 14 + normalizedY * 10,
      hue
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
      className="relative flex aspect-square w-full max-w-[420px] items-center justify-center touch-none select-none sm:max-w-[460px]"
      aria-hidden="true"
    >
      <div
        className="pointer-events-none absolute inset-[8%] rounded-full blur-3xl"
        style={{
          background: `radial-gradient(circle at ${pointer.x}% ${pointer.y}%, hsla(${pointer.hue}, 90%, 62%, 0.16), transparent 44%)`
        }}
      />

      <div
        className="pointer-events-none absolute inset-[15%] rounded-[40px] bg-black/65 blur-2xl"
        style={{
          transform: `translate3d(${pointer.shadowX}px, ${pointer.shadowY}px, 0) scale(0.86)`
        }}
      />

      <div
        className="relative flex h-[78%] w-[92%] items-center justify-center"
        style={{
          transform: `perspective(900px) rotateX(${pointer.rotateX}deg) rotateY(${pointer.rotateY}deg) translateZ(0)`
        }}
      >
        <img
          src="/gdg-aditya-logo.svg"
          alt=""
          draggable={false}
          className="relative z-10 h-auto w-full object-contain drop-shadow-[0_18px_32px_rgba(0,0,0,0.42)]"
        />

        <div
          className="pointer-events-none absolute inset-0 z-20 bg-white/0"
          style={{
            WebkitMaskImage: "url('/gdg-aditya-logo.svg')",
            maskImage: "url('/gdg-aditya-logo.svg')",
            WebkitMaskRepeat: 'no-repeat',
            maskRepeat: 'no-repeat',
            WebkitMaskPosition: 'center',
            maskPosition: 'center',
            WebkitMaskSize: 'contain',
            maskSize: 'contain',
            background: `radial-gradient(circle at ${pointer.x}% ${pointer.y}%, hsla(${pointer.hue}, 100%, 78%, 0.92) 0%, hsla(${(pointer.hue + 55) % 360}, 100%, 68%, 0.48) 15%, transparent 38%)`,
            mixBlendMode: 'screen',
            opacity: interactive ? 0.9 : 0
          }}
        />

        <div
          className="pointer-events-none absolute inset-0 z-20"
          style={{
            WebkitMaskImage: "url('/gdg-aditya-logo.svg')",
            maskImage: "url('/gdg-aditya-logo.svg')",
            WebkitMaskRepeat: 'no-repeat',
            maskRepeat: 'no-repeat',
            WebkitMaskPosition: 'center',
            maskPosition: 'center',
            WebkitMaskSize: 'contain',
            maskSize: 'contain',
            background: `radial-gradient(circle at ${pointer.x}% ${pointer.y}%, rgba(255,255,255,0.72), transparent 20%)`,
            mixBlendMode: 'overlay',
            opacity: interactive ? 0.55 : 0
          }}
        />
      </div>
    </div>
  );
}
