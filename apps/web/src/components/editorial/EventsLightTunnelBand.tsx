'use client';

import React, { useEffect, useState } from 'react';
import LightTunnel from '@/components/react-bits/LightTunnel';

function supportsWebGL(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl') || canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

/**
 * Full-page LightTunnel background for /events.
 * Single WebGL canvas spans hero, filters, event rows, and empty states,
 * fading naturally toward the bottom of the page.
 */
export function EventsLightTunnelBand() {
  const [canRender, setCanRender] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setCanRender(!mq.matches && supportsWebGL());
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  return (
    <div aria-hidden="true" className="events-full-bg">
      <div className="events-beam events-beam--red" />
      <div className="events-beam events-beam--blue" />

      {canRender ? (
        <div className="events-full-bg__canvas">
          <LightTunnel
            cableColor="#232938"
            pulseColor="#EA4335"
            tunnelColor="#4285F4"
            tunnelOpacity={0.44}
            speed={0.55}
            pulseSpeed={0.85}
            glow={0.48}
            brightness={0.9}
            mouseInteraction={true}
            className="w-full h-full"
          />
        </div>
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 65% 55% at 80% 35%, rgba(234,67,53,0.22), transparent 72%), radial-gradient(ellipse 55% 45% at 20% 70%, rgba(66,133,244,0.18), transparent 70%)'
          }}
        />
      )}

      <div className="events-dot-field" />
      <div className="events-full-bg__scrim" />
    </div>
  );
}
