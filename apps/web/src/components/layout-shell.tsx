'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Github, Instagram, Linkedin, Youtube, LogOut, Shield, User, Menu, X } from 'lucide-react';
import { logout, getSessionToken } from '@/lib/api';

interface FooterLink {
  label: string;
  href: string;
}

interface FooterGroup {
  title: string;
  links: FooterLink[];
}

const socialLinks = [
  { label: 'GitHub', icon: Github, href: 'https://github.com' },
  { label: 'LinkedIn', icon: Linkedin, href: 'https://linkedin.com' },
  { label: 'Instagram', icon: Instagram, href: 'https://instagram.com' },
  { label: 'YouTube', icon: Youtube, href: 'https://youtube.com' }
];

export function LayoutShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuthPage = pathname === '/login' || pathname === '/verify-otp' || pathname === '/admin/login';
  const [currentUser, setCurrentUser] = useState<{ name?: string; role?: string; email?: string } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const token = getSessionToken();
    if (token) {
      try {
        const storedUser = localStorage.getItem('user');
        if (storedUser) {
          setCurrentUser(JSON.parse(storedUser));
        }
      } catch {
        // Ignore json parse error
      }
    } else {
      setCurrentUser(null);
    }
  }, [pathname]);

  if (isAuthPage) {
    return <>{children}</>;
  }

  const isManagementUser = currentUser?.role === 'ADMIN' || currentUser?.role === 'ORGANIZER';
  const isAdmin = currentUser?.role === 'ADMIN';

  const footerGroups: FooterGroup[] = [
    {
      title: 'Explore',
      links: [
        { label: 'All Events', href: '/events' },
        { label: 'Hackathons', href: '/hackathons' },
        { label: 'Gallery', href: '/gallery' }
      ]
    },
    {
      title: 'Community',
      links: [
        { label: 'About GDG', href: '/events' },
        { label: 'Aditya University', href: 'https://adityauniversity.in' }
      ]
    },
    {
      title: 'Account & Portal',
      links: [
        { label: 'Dashboard', href: '/dashboard' },
        { label: 'My Registrations', href: '/dashboard/registrations' },
        { label: 'Certificates', href: '/dashboard/certificates' },
        ...(isManagementUser ? [{ label: 'Event Management', href: '/admin/events' }] : []),
        ...(isAdmin ? [{ label: 'Admins', href: '/admin/admins' }] : []),
        ...(isAdmin ? [{ label: 'Organizers', href: '/admin/organizers' }] : []),
        ...(isAdmin ? [{ label: 'System Health', href: '/system/health' }] : [])
      ]
    }
  ];

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-gray-800 bg-gray-950/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center space-x-3">
            <div className="flex items-center space-x-1" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-[#4285F4]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#EA4335]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#FBBC04]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#34A853]" />
            </div>
            <span className="font-bold tracking-tight text-white sm:text-lg">
              GDG on Campus <span className="font-normal text-gray-400">| Aditya University</span>
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center space-x-6 text-sm font-medium">
            <Link
              href="/events"
              className={`transition hover:text-white ${
                pathname === '/events' ? 'text-white' : 'text-gray-400'
              }`}
            >
              Events
            </Link>
            <Link
              href="/hackathons"
              className={`transition hover:text-white ${
                pathname === '/hackathons' ? 'text-white' : 'text-gray-400'
              }`}
            >
              Hackathons
            </Link>
            <Link
              href="/gallery"
              className={`transition hover:text-white ${
                pathname === '/gallery' ? 'text-white' : 'text-gray-400'
              }`}
            >
              Gallery
            </Link>

            {isManagementUser ? (
              <>
                <Link
                  href="/admin/events"
                  className={`transition hover:text-white ${
                    pathname.startsWith('/admin/events') ? 'text-blue-400 font-semibold' : 'text-gray-400'
                  }`}
                >
                  Manage Events
                </Link>
                {isAdmin && (
                  <>
                    <Link
                      href="/admin/admins"
                      className={`transition hover:text-white ${
                        pathname === '/admin/admins' ? 'text-blue-400 font-semibold' : 'text-gray-400'
                      }`}
                    >
                      Admins
                    </Link>
                    <Link
                      href="/admin/organizers"
                      className={`transition hover:text-white ${
                        pathname === '/admin/organizers' ? 'text-blue-400 font-semibold' : 'text-gray-400'
                      }`}
                    >
                      Organizers
                    </Link>
                    <Link
                      href="/system/health"
                      className={`transition hover:text-white ${
                        pathname === '/system/health' ? 'text-blue-400 font-semibold' : 'text-gray-400'
                      }`}
                    >
                      Health
                    </Link>
                  </>
                )}
              </>
            ) : currentUser ? (
              <>
                <Link
                  href="/dashboard"
                  className={`transition hover:text-white ${
                    pathname === '/dashboard' ? 'text-white' : 'text-gray-400'
                  }`}
                >
                  Dashboard
                </Link>
                <Link
                  href="/dashboard/certificates"
                  className={`transition hover:text-white ${
                    pathname === '/dashboard/certificates' ? 'text-white' : 'text-gray-400'
                  }`}
                >
                  Certificates
                </Link>
              </>
            ) : null}
          </nav>

          {/* Desktop Right Account Area */}
          <div className="hidden md:flex items-center space-x-3">
            {currentUser ? (
              <div className="flex items-center space-x-3">
                <div className="flex items-center space-x-2 rounded-full border border-gray-800 bg-gray-900 px-3 py-1 text-xs text-gray-300">
                  {currentUser.role === 'ADMIN' ? (
                    <Shield className="h-3.5 w-3.5 text-red-400" />
                  ) : currentUser.role === 'ORGANIZER' ? (
                    <Shield className="h-3.5 w-3.5 text-blue-400" />
                  ) : (
                    <User className="h-3.5 w-3.5 text-emerald-400" />
                  )}
                  <span className="font-medium text-white max-w-[120px] truncate">{currentUser.name || 'User'}</span>
                  <span className="text-[10px] text-gray-500 uppercase font-mono">({currentUser.role})</span>
                </div>
                <button
                  type="button"
                  onClick={() => void logout(isManagementUser)}
                  title="Sign out"
                  className="flex items-center gap-1.5 rounded-xl border border-gray-800 bg-gray-900/80 px-3 py-1.5 text-xs font-medium text-gray-400 hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300 transition"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Logout</span>
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition"
              >
                Sign In
              </Link>
            )}
          </div>

          {/* Mobile menu toggle */}
          <div className="flex md:hidden items-center gap-2">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 text-gray-400 hover:text-white"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>

        {/* Mobile menu dropdown */}
        {mobileMenuOpen && (
          <div className="md:hidden border-b border-gray-800 bg-gray-950 p-4 space-y-3">
            <Link
              href="/events"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm text-gray-300 hover:text-white py-1.5"
            >
              Events
            </Link>
            <Link
              href="/hackathons"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm text-gray-300 hover:text-white py-1.5"
            >
              Hackathons
            </Link>
            <Link
              href="/gallery"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm text-gray-300 hover:text-white py-1.5"
            >
              Gallery
            </Link>

            {isManagementUser ? (
              <>
                <Link
                  href="/admin/events"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block text-sm text-blue-400 font-semibold py-1.5"
                >
                  Manage Events
                </Link>
                {isAdmin && (
                  <>
                    <Link
                      href="/admin/admins"
                      onClick={() => setMobileMenuOpen(false)}
                      className="block text-sm text-blue-400 font-semibold py-1.5"
                    >
                      Admin Accounts
                    </Link>
                    <Link
                      href="/admin/organizers"
                      onClick={() => setMobileMenuOpen(false)}
                      className="block text-sm text-blue-400 font-semibold py-1.5"
                    >
                      Organizers
                    </Link>
                    <Link
                      href="/system/health"
                      onClick={() => setMobileMenuOpen(false)}
                      className="block text-sm text-blue-400 font-semibold py-1.5"
                    >
                      Health Diagnostic
                    </Link>
                  </>
                )}
              </>
            ) : currentUser ? (
              <>
                <Link
                  href="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block text-sm text-gray-300 hover:text-white py-1.5"
                >
                  Dashboard
                </Link>
                <Link
                  href="/dashboard/certificates"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block text-sm text-gray-300 hover:text-white py-1.5"
                >
                  Certificates
                </Link>
              </>
            ) : null}

            <div className="pt-3 border-t border-gray-800 flex items-center justify-between">
              {currentUser ? (
                <>
                  <span className="text-xs text-gray-400">
                    {currentUser.name} ({currentUser.role})
                  </span>
                  <button
                    onClick={() => void logout(isManagementUser)}
                    className="inline-flex items-center gap-1.5 text-xs text-red-400 hover:underline"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Logout
                  </button>
                </>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block w-full text-center rounded-xl bg-blue-600 py-2 text-xs font-semibold text-white"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>

      <footer className="mx-auto mt-10 max-w-6xl px-4 pb-6 sm:px-6">
        <div className="rounded-[32px] border border-white/[0.07] bg-[#090d16] p-6 shadow-2xl shadow-black/20 sm:p-8 lg:p-10">
          <div className="grid gap-10 lg:grid-cols-[1.7fr_1fr_1fr_1fr]">
            <div className="max-w-sm">
              <div className="flex items-center gap-3">
                <div className="flex gap-1" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#4285F4]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#EA4335]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#FBBC04]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#34A853]" />
                </div>
                <span className="font-semibold text-white">GDG on Campus</span>
              </div>
              <p className="mt-4 text-sm leading-6 text-gray-500">
                A developer community at Aditya University for learning, building, shipping and
                connecting through technology.
              </p>
              <div className="mt-6 flex gap-2">
                {socialLinks.map(({ label, icon: Icon, href }) => (
                  <a
                    key={label}
                    href={href}
                    aria-label={label}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-2.5 text-gray-500 transition hover:border-white/[0.14] hover:bg-white/[0.06] hover:text-white"
                  >
                    <Icon className="h-4 w-4" />
                  </a>
                ))}
              </div>
            </div>

            {footerGroups.map((group) => (
              <div key={group.title}>
                <h2 className="text-sm font-semibold text-white">{group.title}</h2>
                <ul className="mt-4 space-y-3">
                  {group.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-sm text-gray-500 transition hover:text-white"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="my-8 h-px bg-white/[0.07]" />

          <div className="flex flex-col gap-4 text-xs text-gray-600 sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} GDG on Campus Aditya University.</p>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              <Link href="/privacy" className="transition hover:text-gray-300">
                Privacy
              </Link>
              <Link href="/terms" className="transition hover:text-gray-300">
                Terms
              </Link>
              <Link href="/contact" className="transition hover:text-gray-300">
                Contact
              </Link>
            </div>
          </div>
        </div>
      </footer>

      <div aria-hidden="true" className="pointer-events-none -mt-2 overflow-hidden select-none">
        <div className="mx-auto max-w-[1500px] whitespace-nowrap text-center text-[clamp(7rem,22vw,20rem)] font-semibold leading-[0.72] tracking-[-0.08em] text-white/[0.075]">
          Codeblooded
        </div>
      </div>
    </>
  );
}
