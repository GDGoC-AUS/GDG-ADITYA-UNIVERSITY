'use client';

import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { GlassButton } from '@/components/liquid-glass';
import { useTheme } from '@/components/providers/ThemeProvider';

export function ThemeToggle({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted ? resolvedTheme === 'dark' : false;
  const label = isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode';
  const widthClass = size === 'sm' ? 'w-8 !px-0' : size === 'lg' ? 'w-12 !px-0' : 'w-10 !px-0';

  return (
    <GlassButton
      size={size}
      material="tinted"
      pull={false}
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={`${widthClass} bg-surface/95 text-ink border border-line/90 shadow-sm dark:bg-surface-elevated/95 dark:text-ink dark:border-line`}
    >
      {/* Keep a single stable element structure so GlassSwap does not blur-fade the icon during theme hydration or clicks */}
      <span className="inline-flex items-center justify-center">
        <Moon className="dark:hidden" />
        <Sun className="hidden dark:block" />
      </span>
    </GlassButton>
  );
}
