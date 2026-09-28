import { fetchEvents } from '@/lib/api';
import Link from 'next/link';
import Image from 'next/image';
import { Metadata } from 'next';
import { Terminal, Users, Calendar, Trophy, ArrowRight } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Hackathons - GDG on Campus Aditya University',
  description: 'Participate in cutting-edge hackathons, build innovative solutions, and win prizes.'
};

export default async function HackathonsPage({
  searchParams
}: {
  searchParams: Promise<{ search?: string; mode?: string; page?: string }>;
}) {
  const params = await searchParams;
  let data: { events: any[]; pagination: { pages: number; page: number } } | null = null;
  let fetchError: string | null = null;

  try {
    data = await fetchEvents({
      search: params.search,
      eventType: 'HACKATHON',
      mode: params.mode,
      page: params.page ? parseInt(params.page, 10) : 1
    });
  } catch (error) {
    fetchError = (error as Error).message || 'Unable to load hackathons';
  }

  return (
    <div className="min-h-screen bg-[#0a0f1e]">
      {/* Hero Header */}
      <div className="relative overflow-hidden border-b border-gray-800 bg-gradient-to-b from-[#151b2e] to-[#0a0f1e] py-14">
        <div className="absolute top-0 right-1/4 -z-10 h-72 w-72 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-400 mb-4">
            <Terminal className="h-3.5 w-3.5" />
            <span>Developer Competitions</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white mb-4">
            Hackathons & Challenges
          </h1>
          <p className="max-w-2xl text-base sm:text-lg text-gray-400">
            Team up, build next-generation applications, and compete for mentorship, awards, and recognition with GDG Aditya University.
          </p>
        </div>
      </div>

      {/* Main Hackathons List */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {fetchError || !data ? (
          <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-8 text-center">
            <p className="text-amber-400 text-lg">We could not load hackathons right now.</p>
            <p className="text-gray-500 text-sm mt-2">{fetchError}</p>
          </div>
        ) : data.events.length === 0 ? (
          <div className="rounded-2xl border border-gray-800 bg-[#151b2e]/50 p-12 text-center">
            <Trophy className="mx-auto h-12 w-12 text-gray-600 mb-4" />
            <h2 className="text-xl font-bold text-white mb-2">No Hackathons Currently Scheduled</h2>
            <p className="text-gray-400 text-sm max-w-md mx-auto mb-6">
              Check back soon for upcoming GDG hackathons or explore workshops and tech sessions.
            </p>
            <Link
              href="/events"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition"
            >
              Browse All Events
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {data.events.map((hackathon: any) => (
              <Link
                key={hackathon.id}
                href={`/events/${hackathon.slug}`}
                className="group flex flex-col justify-between rounded-2xl border border-gray-800 bg-[#151b2e] overflow-hidden hover:border-blue-500/50 hover:shadow-xl hover:shadow-blue-500/5 transition-all"
              >
                <div>
                  {hackathon.coverImage ? (
                    <div className="aspect-video bg-gray-800 relative overflow-hidden">
                      <Image
                        src={hackathon.coverImage}
                        alt={hackathon.title}
                        fill
                        className="object-cover group-hover:scale-105 transition-transform duration-300"
                        unoptimized
                      />
                      <div className="absolute top-3 right-3">
                        <span
                          className={`px-2.5 py-1 text-xs font-semibold rounded-full shadow-md ${
                            hackathon.status === 'REGISTRATION_OPEN'
                              ? 'bg-emerald-500 text-black'
                              : 'bg-gray-800 text-gray-300'
                          }`}
                        >
                          {hackathon.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="aspect-video bg-gradient-to-br from-blue-950/60 to-gray-900 flex items-center justify-center p-6">
                      <Trophy className="h-12 w-12 text-blue-400/40" />
                    </div>
                  )}

                  <div className="p-6">
                    <div className="flex items-center gap-2 mb-3">
                      <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 text-xs font-semibold">
                        {hackathon.mode}
                      </span>
                      {hackathon.minTeamSize && (
                        <span className="flex items-center gap-1 text-xs text-gray-400">
                          <Users className="h-3 w-3" />
                          {hackathon.minTeamSize}–{hackathon.maxTeamSize || 4} Members
                        </span>
                      )}
                    </div>
                    <h2 className="text-xl font-bold text-white mb-2 group-hover:text-blue-400 transition-colors">
                      {hackathon.title}
                    </h2>
                    {hackathon.shortDescription && (
                      <p className="text-gray-400 text-sm line-clamp-3 mb-4">
                        {hackathon.shortDescription}
                      </p>
                    )}
                  </div>
                </div>

                <div className="border-t border-gray-800/80 px-6 py-4 bg-gray-950/30 flex items-center justify-between text-xs text-gray-400">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-gray-500" />
                    {hackathon.registrationCloseAt
                      ? `Closes ${new Date(hackathon.registrationCloseAt).toLocaleDateString()}`
                      : 'Open for registration'}
                  </span>
                  <span className="font-semibold text-blue-400 flex items-center gap-1">
                    Details <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}

        {/* Pagination */}
        {data && data.pagination.pages > 1 && (
          <div className="flex justify-center gap-2 mt-10">
            {Array.from({ length: data.pagination.pages }, (_, i) => i + 1).map((page) => (
              <Link
                key={page}
                href={`/hackathons?page=${page}${params.search ? `&search=${params.search}` : ''}`}
                className={`px-4 py-2 rounded-xl text-sm font-medium ${
                  page === data!.pagination.page
                    ? 'bg-blue-600 text-white'
                    : 'bg-[#151b2e] text-gray-400 hover:bg-[#1f2937]'
                }`}
              >
                {page}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
