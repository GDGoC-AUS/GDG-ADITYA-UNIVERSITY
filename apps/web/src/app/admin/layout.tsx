'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { adminLogout, fetchCurrentAdmin, type SessionUser } from '@/lib/admin-api';
import { GlassToaster } from '@/components/liquid-glass/glass-toast';
import { usePathname, useRouter } from 'next/navigation';
import { AdminCursorGridBg } from '@/components/editorial/AdminCursorGridBg';

const primaryNav = [
  { href: '/admin/dashboard', label: 'Dashboard', dot: '#4285f4' },
  { href: '/admin/events', label: 'Events', dot: '#ea4335' },
  { href: '/admin/events/new', label: 'Create event', dot: '#4285f4' },
  { href: '/admin/registrations', label: 'Registrations', dot: '#34a853' },
  { href: '/admin/operations', label: 'Operations', dot: '#fbbc04' }
];

const contentNav = [
  { href: '/admin/team', label: 'Team' },
  { href: '/admin/articles', label: 'Articles' },
  { href: '/admin/announcements', label: 'Announcements' },
  { href: '/admin/projects', label: 'Projects' },
  { href: '/admin/settings', label: 'Settings' },
  { href: '/admin/users', label: 'Users' }
];

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const pathname = usePathname();
  const isLogin = pathname === '/admin/login';
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (isLogin) {
      setUser(null);
      return;
    }
    let active = true;
    void fetchCurrentAdmin().then((current) => {
      if (!active) return;
      if (!current || current.role === 'PARTICIPANT') {
        setUser(null);
        router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`);
      } else setUser(current);
    });
    return () => {
      active = false;
    };
  }, [isLogin, pathname, router]);
  async function signOut() {
    setSigningOut(true);
    setError('');
    try {
      await adminLogout();
      setUser(null);
      router.replace('/admin/login');
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign out failed. Please retry.');
    } finally {
      setSigningOut(false);
    }
  }

  if (isLogin) return <div className="admin-auth-shell">{children}</div>;

  if (!user)
    return (
      <p role="status" className="p-8">
        Verifying session…
      </p>
    );

  const isActive = (href: string) =>
    pathname === href || (href !== '/admin/events' && pathname.startsWith(`${href}/`));

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="admin-sidebar__accent" aria-hidden="true">
          <span style={{ background: '#4285f4' }} />
          <span style={{ background: '#ea4335' }} />
          <span style={{ background: '#fbbc04' }} />
          <span style={{ background: '#34a853' }} />
        </div>

        <Link href="/admin/events" className="admin-brand">
          <Image src="/gdg-aditya-logo.svg" alt="GDG on Campus" width={44} height={25} />
          <span>
            <strong>GDG operations</strong>
            <small>Aditya University</small>
          </span>
        </Link>

        <nav aria-label="Admin navigation" className="admin-nav">
          <p>Live Operations</p>
          {primaryNav.map((item) => (
            <Link key={item.href} href={item.href} className={isActive(item.href) ? 'active' : ''}>
              <i className="admin-nav__dot" style={{ background: item.dot }} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          ))}
          <p style={{ marginTop: 18 }}>Workspace</p>
          {contentNav.map((item) => (
            <Link key={item.href} href={item.href} className={isActive(item.href) ? 'active' : ''}>
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <div className="admin-sidebar__footer">
          <Link href="/">
            View public site <span aria-hidden="true">↗</span>
          </Link>
          <span className="admin-status-pill">
            <i aria-hidden="true" /> Control center active
          </span>
        </div>
      </aside>

      <div className="admin-content">
        <div className="admin-ambient-grid" aria-hidden="true" />
        <header className="admin-topbar relative overflow-hidden">
          <AdminCursorGridBg />
          <span className="relative z-10 admin-topbar__title">
            <i className="admin-topbar__pulse" aria-hidden="true" />
            Chapter operations console
          </span>
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void signOut()}
            className="relative z-10 admin-topbar__action"
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </header>
        <GlassToaster />
        {error && (
          <p role="alert" className="p-4 text-red-700">
            {error}
          </p>
        )}
        <div key={pathname} className="admin-stage-enter">
          {children}
        </div>
      </div>
    </div>
  );
}
