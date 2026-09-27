import { fetchEvents } from '@/lib/api';
import Link from 'next/link';
import Image from 'next/image';

export default async function EventsPage({
  searchParams
}: {
  searchParams: Promise<{ search?: string; type?: string; mode?: string; page?: string }>;
}) {
  const params = await searchParams;
  let data: { events: any[]; pagination: { pages: number; page: number } } | null = null;
  let fetchError: string | null = null;
  try {
    data = await fetchEvents({
      search: params.search,
      eventType: params.type,
      mode: params.mode,
      page: params.page ? parseInt(params.page) : 1
    });
  } catch (error) {
    fetchError = (error as Error).message || 'Unable to load events';
  }

  if (fetchError || !data) {
    return (
      <div className="min-h-screen bg-[#0a0f1e]">
        <div className="bg-gradient-to-b from-[#151b2e] to-[#0a0f1e] border-b border-gray-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <h1 className="text-4xl font-bold text-white mb-4">Explore Events</h1>
            <p className="text-gray-400 text-lg">
              Discover upcoming workshops, hackathons, and tech talks
            </p>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center">
          <p className="text-amber-400 text-lg">
            We could not load events right now. Please try again later.
          </p>
          <p className="text-gray-500 text-sm mt-2">{fetchError}</p>
        </div>
      </div>
    );
  }

  const { events, pagination } = data;

  return (
    <div className="min-h-screen bg-[#0a0f1e]">
      {/* Header */}
      <div className="bg-gradient-to-b from-[#151b2e] to-[#0a0f1e] border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <h1 className="text-4xl font-bold text-white mb-4">Explore Events</h1>
          <p className="text-gray-400 text-lg">
            Discover upcoming workshops, hackathons, and tech talks
          </p>
        </div>
      </div>

      {/* Events Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {events.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-400 text-lg">No events found</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.map((event: any) => (
              <Link
                key={event.id}
                href={`/events/${event.slug}`}
                className="block bg-[#151b2e] rounded-lg overflow-hidden border border-gray-800 hover:border-[#4285f4] transition-all"
              >
                {event.coverImage && (
                  <div className="aspect-video bg-gray-800 relative">
                    <Image
                      src={event.coverImage}
                      alt={event.title}
                      fill
                      className="object-cover"
                      unoptimized
                    />
                  </div>
                )}
                <div className="p-6">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="px-2 py-1 bg-[#4285f4]/20 text-[#4285f4] text-xs font-medium rounded">
                      {event.eventType}
                    </span>
                    {event.isFeatured && (
                      <span className="px-2 py-1 bg-[#fbbc04]/20 text-[#fbbc04] text-xs font-medium rounded">
                        Featured
                      </span>
                    )}
                  </div>
                  <h3 className="text-xl font-bold text-white mb-2">{event.title}</h3>
                  {event.shortDescription && (
                    <p className="text-gray-400 text-sm mb-4 line-clamp-2">
                      {event.shortDescription}
                    </p>
                  )}
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-500">{event.mode}</span>
                    {event.capacity && (
                      <span className="text-gray-500">
                        {event._count.registrations} / {event.capacity}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        {/* Pagination */}
        {pagination.pages > 1 && (
          <div className="flex justify-center gap-2 mt-8">
            {Array.from({ length: pagination.pages }, (_, i) => i + 1).map((page) => (
              <Link
                key={page}
                href={`/events?page=${page}${params.search ? `&search=${params.search}` : ''}`}
                className={`px-4 py-2 rounded ${
                  page === pagination.page
                    ? 'bg-[#4285f4] text-white'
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
