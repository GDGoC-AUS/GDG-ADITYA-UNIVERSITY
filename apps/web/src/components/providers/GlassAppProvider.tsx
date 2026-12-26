'use client';

import React, { type ReactNode } from 'react';
import { GlassSurfaceProvider } from '@/components/liquid-glass';
import { GlassToaster } from '@/components/liquid-glass/glass-toast';
import { ThemeProvider } from './ThemeProvider';

export function GlassAppProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <GlassSurfaceProvider surface="hybrid">
        {children}
        <GlassToaster side="bottom" align="end" title="Notifications" />
      </GlassSurfaceProvider>
    </ThemeProvider>
  );
}
