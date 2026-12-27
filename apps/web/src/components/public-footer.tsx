'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const footerGroups = [
  {
    title: 'Explore',
    links: [
      ['Home', '/'],
      ['Events', '/events']
    ]
  },
  {
    title: 'Account',
    links: [
      ['Sign In', '/login'],
      ['Dashboard', '/dashboard'],
      ['My Registrations', '/dashboard/registrations'],
      ['Admin Portal', '/admin/login']
    ]
  }
] as const;

function shouldRenderPublicFooter(pathname: string | null): boolean {
  if (!pathname) return false;
  return pathname === '/' || pathname === '/login' || pathname.startsWith('/events');
}

export function PublicFooter() {
  const pathname = usePathname();
  if (!shouldRenderPublicFooter(pathname)) return null;

  return (
    <>
      <footer className="mx-auto mt-10 max-w-6xl px-4 pb-6 sm:px-6">
        <div className="rounded-[32px] border border-white/[0.07] bg-[#090d16] p-6 shadow-2xl shadow-black/20 sm:p-8 lg:p-10">
          <div className="grid gap-10 lg:grid-cols-[1.7fr_1fr_1fr]">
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
            </div>

            {footerGroups.map((group) => (
              <div key={group.title}>
                <h2 className="text-sm font-semibold text-white">{group.title}</h2>
                <ul className="mt-4 space-y-3">
                  {group.links.map(([label, href]) => (
                    <li key={href}>
                      <Link
                        href={href}
                        className="text-sm text-gray-500 transition hover:text-white"
                      >
                        {label}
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
              <Link href="/events" className="transition hover:text-gray-300">
                Events
              </Link>
              <Link href="/login" className="transition hover:text-gray-300">
                Sign In
              </Link>
              <Link href="/admin/login" className="transition hover:text-gray-300">
                Admin Portal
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
