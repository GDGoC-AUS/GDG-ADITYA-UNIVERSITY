'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  BookOpen,
  Calendar,
  ChevronDown,
  ExternalLink,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  ShieldCheck,
  TicketCheck,
  Users,
  X
} from 'lucide-react';
import { GlassButton } from '@/components/liquid-glass';
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger
} from '@/components/liquid-glass/glass-dropdown-menu';
import { GdgLogo } from '@/components/public/GdgLogo';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { adminLogout, fetchCurrentAdmin, type SessionUser } from '@/lib/admin-api';

const NAV = [
  {
    href: '/admin/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: ['SUPER_ADMIN', 'ORGANIZER', 'EDITOR']
  },
  {
    href: '/admin/operations',
    label: 'Operations',
    icon: Activity,
    roles: ['SUPER_ADMIN', 'ORGANIZER']
  },
  { href: '/admin/events', label: 'Events', icon: Calendar, roles: ['SUPER_ADMIN', 'ORGANIZER'] },
  {
    href: '/admin/registrations',
    label: 'Registrations',
    icon: TicketCheck,
    roles: ['SUPER_ADMIN', 'ORGANIZER']
  },
  { href: '/admin/team', label: 'Team', icon: Users, roles: ['SUPER_ADMIN', 'EDITOR'] },
  {
    href: '/admin/projects',
    label: 'Projects',
    icon: FolderKanban,
    roles: ['SUPER_ADMIN', 'EDITOR']
  },
  { href: '/admin/articles', label: 'Articles', icon: BookOpen, roles: ['SUPER_ADMIN', 'EDITOR'] },
  {
    href: '/admin/announcements',
    label: 'Announcements',
    icon: Megaphone,
    roles: ['SUPER_ADMIN', 'ORGANIZER', 'EDITOR']
  },
  {
    href: '/admin/settings',
    label: 'Site Settings',
    icon: Settings,
    roles: ['SUPER_ADMIN', 'EDITOR']
  },
  { href: '/admin/users', label: 'Admin Users', icon: ShieldCheck, roles: ['SUPER_ADMIN'] }
];

export function AdminShell({
  title,
  subtitle,
  actions,
  children
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetchCurrentAdmin().then((u) => {
      if (cancelled) return;
      if (!u || !u.role || u.role === 'PARTICIPANT') {
        router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`);
        return;
      }
      setUser(u);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname, router]);

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center">
        <div className="text-sm text-muted">Verifying session…</div>
      </div>
    );
  }

  const visibleNav = NAV.filter((item) => item.roles.includes(user.role));

  const handleLogout = async () => {
    await adminLogout();
    router.replace('/admin/login');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-surface">
      <div className="h-16 px-5 flex items-center gap-2.5 border-b border-line">
        <GdgLogo className="w-7 h-4" />
        <div className="min-w-0">
          <p className="text-sm font-bold text-ink truncate">GDG Admin</p>
          <p className="text-[11px] text-muted truncate">Aditya University</p>
        </div>
      </div>
      <nav aria-label="Admin navigation" className="flex-1 p-3 space-y-1 overflow-y-auto min-h-0">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href !== '/admin/dashboard' && pathname.startsWith(`${item.href}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMenuOpen(false)}
              className={
                active
                  ? 'flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-[#E8F0FE] text-[#174ea6] dark:bg-[#1a2944] dark:text-[#8AB4F8] transition-colors'
                  : 'flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-muted hover:bg-surface-muted hover:text-ink transition-colors'
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="p-3 border-t border-line space-y-2.5">
        <div className="px-3 py-2.5 rounded-xl bg-surface-muted border border-line/60">
          <p className="text-xs font-semibold text-ink truncate">{user.name}</p>
          <p className="text-[11px] text-muted truncate">{user.role.replace('_', ' ')}</p>
        </div>
        <div className="flex items-center justify-between px-1">
          <Link
            href="/"
            className="text-xs font-medium text-[#1967d2] dark:text-[#8AB4F8] hover:underline"
          >
            Public Site
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#c5221f] dark:text-[#F28B82] hover:underline"
          >
            <LogOut className="w-3.5 h-3.5" /> Logout
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 bg-surface border-r border-line shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-surface border-r border-line shadow-2xl h-full">
            {sidebarContent}
          </div>
          <button
            type="button"
            aria-label="Close menu"
            className="flex-1 bg-black/40"
            onClick={() => setMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="min-h-16 gdg-header-rail backdrop-blur-md border-b border-line px-5 sm:px-8 py-3 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <GlassButton
              size="md"
              material="tinted"
              pull={false}
              onClick={() => setMenuOpen((p) => !p)}
              className="lg:hidden w-10 !px-0 bg-surface text-ink dark:bg-surface-elevated border border-line"
              aria-label="Toggle sidebar"
            >
              {menuOpen ? <X /> : <Menu />}
            </GlassButton>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-ink truncate">{title}</h1>
              {subtitle && <p className="text-xs text-muted truncate">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {actions}
            <ThemeToggle size="md" />
            <div className="hidden sm:block">
              <GlassDropdownMenu>
                <GlassDropdownMenuTrigger className="h-10 px-4 text-[13px] bg-surface text-ink dark:bg-surface-elevated dark:text-ink border border-line">
                  <span className="max-w-[120px] truncate">{user.name}</span>
                  <ChevronDown className="size-3.5 opacity-60" />
                </GlassDropdownMenuTrigger>
                <GlassDropdownMenuContent align="end">
                  <GlassDropdownMenuItem onSelect={() => router.push('/')}>
                    <ExternalLink />
                    View Public Site
                  </GlassDropdownMenuItem>
                  <GlassDropdownMenuSeparator />
                  <GlassDropdownMenuItem destructive onSelect={() => void handleLogout()}>
                    <LogOut />
                    Sign Out
                  </GlassDropdownMenuItem>
                </GlassDropdownMenuContent>
              </GlassDropdownMenu>
            </div>
          </div>
        </header>
        <main className="p-5 sm:p-8 max-w-[1280px] w-full mx-auto flex-1">{children}</main>
      </div>
    </div>
  );
}
