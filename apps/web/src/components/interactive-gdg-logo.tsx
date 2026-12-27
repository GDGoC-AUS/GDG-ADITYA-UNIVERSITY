'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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

const EPSILON = 0.05;
const EASE = 0.14;

export function InteractiveGdgLogo() {
  const stageRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);
  const specularRef = useRef<HTMLDivElement>(null);

  const frameRef = useRef<number | null>(null);
  const targetRef = useRef<PointerState>({ ...INITIAL_POINTER });
  const currentRef = useRef<PointerState>({ ...INITIAL_POINTER });
  const [interactive, setInteractive] = useState(false);

  const applyVisualState = useCallback((state: PointerState) => {
    if (glowRef.current) {
      glowRef.current.style.background = `radial-gradient(circle at ${state.x}% ${state.y}%, hsla(${state.hue}, 90%, 62%, 0.16), transparent 44%)`;
    }
    if (shadowRef.current) {
      shadowRef.current.style.transform = `translate3d(${state.shadowX}px, ${state.shadowY}px, 0) scale(0.86)`;
    }
    if (tiltRef.current) {
      tiltRef.current.style.transform = `perspective(900px) rotateX(${state.rotateX}deg) rotateY(${state.rotateY}deg) translateZ(0)`;
    }
    if (sheenRef.current) {
      sheenRef.current.style.background = `radial-gradient(circle at ${state.x}% ${state.y}%, hsla(${state.hue}, 100%, 78%, 0.92) 0%, hsla(${(state.hue + 55) % 360}, 100%, 68%, 0.48) 15%, transparent 38%)`;
    }
    if (specularRef.current) {
      specularRef.current.style.background = `radial-gradient(circle at ${state.x}% ${state.y}%, rgba(255,255,255,0.72), transparent 20%)`;
    }
  }, []);

  const stopAnimation = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }, []);

  const startAnimation = useCallback(() => {
    if (!interactive || frameRef.current !== null) return;

    const step = () => {
      const current = currentRef.current;
      const target = targetRef.current;

      const dx = target.x - current.x;
      const dy = target.y - current.y;
      const drx = target.rotateX - current.rotateX;
      const dry = target.rotateY - current.rotateY;
      const dsx = target.shadowX - current.shadowX;
      const dsy = target.shadowY - current.shadowY;
      const dh = target.hue - current.hue;

      const settled =
        Math.abs(dx) < EPSILON &&
        Math.abs(dy) < EPSILON &&
        Math.abs(drx) < EPSILON &&
        Math.abs(dry) < EPSILON &&
        Math.abs(dsx) < EPSILON &&
        Math.abs(dsy) < EPSILON &&
        Math.abs(dh) < EPSILON;

      if (settled) {
        currentRef.current = { ...target };
        applyVisualState(currentRef.current);
        frameRef.current = null;
        return;
      }

      current.x += dx * EASE;
      current.y += dy * EASE;
      current.rotateX += drx * EASE;
      current.rotateY += dry * EASE;
      current.shadowX += dsx * EASE;
      current.shadowY += dsy * EASE;
      current.hue += dh * EASE;

      applyVisualState(current);
      frameRef.current = requestAnimationFrame(step);
    };

    frameRef.current = requestAnimationFrame(step);
  }, [applyVisualState, interactive]);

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
      stopAnimation();
    };
  }, [stopAnimation]);

  useEffect(() => {
    if (!interactive) {
      stopAnimation();
      targetRef.current = { ...INITIAL_POINTER };
      currentRef.current = { ...INITIAL_POINTER };
      applyVisualState(INITIAL_POINTER);
    }
  }, [applyVisualState, interactive, stopAnimation]);

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!interactive || !stageRef.current) return;

    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const rawX = ((event.clientX - rect.left) / rect.width) * 100;
    const rawY = ((event.clientY - rect.top) / rect.height) * 100;
    const x = Math.min(100, Math.max(0, rawX));
    const y = Math.min(100, Math.max(0, rawY));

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

    startAnimation();
  };

  const resetPointer = () => {
    if (!interactive) return;
    targetRef.current = { ...INITIAL_POINTER };
    startAnimation();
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
        ref={glowRef}
        className="pointer-events-none absolute inset-[8%] rounded-full blur-3xl"
        style={{
          background: `radial-gradient(circle at ${INITIAL_POINTER.x}% ${INITIAL_POINTER.y}%, hsla(${INITIAL_POINTER.hue}, 90%, 62%, 0.16), transparent 44%)`
        }}
      />

      <div
        ref={shadowRef}
        className="pointer-events-none absolute inset-[15%] rounded-[40px] bg-black/65 blur-2xl"
        style={{
          transform: `translate3d(${INITIAL_POINTER.shadowX}px, ${INITIAL_POINTER.shadowY}px, 0) scale(0.86)`
        }}
      />

      <div
        ref={tiltRef}
        className="relative flex h-[78%] w-[92%] items-center justify-center will-change-transform"
        style={{
          transform: `perspective(900px) rotateX(${INITIAL_POINTER.rotateX}deg) rotateY(${INITIAL_POINTER.rotateY}deg) translateZ(0)`
        }}
      >
        <img
          src="/gdg-aditya-logo.svg"
          alt=""
          draggable={false}
          className="relative z-10 h-auto w-full object-contain drop-shadow-[0_18px_32px_rgba(0,0,0,0.42)]"
        />

        <div
          ref={sheenRef}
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
            background: `radial-gradient(circle at ${INITIAL_POINTER.x}% ${INITIAL_POINTER.y}%, hsla(${INITIAL_POINTER.hue}, 100%, 78%, 0.92) 0%, hsla(${(INITIAL_POINTER.hue + 55) % 360}, 100%, 68%, 0.48) 15%, transparent 38%)`,
            mixBlendMode: 'screen',
            opacity: interactive ? 0.9 : 0
          }}
        />

        <div
          ref={specularRef}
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
            background: `radial-gradient(circle at ${INITIAL_POINTER.x}% ${INITIAL_POINTER.y}%, rgba(255,255,255,0.72), transparent 20%)`,
            mixBlendMode: 'overlay',
            opacity: interactive ? 0.55 : 0
          }}
        />
      </div>
    </div>
  );
}
