import { fetchEventBySlug } from '@/lib/api';
import { notFound } from 'next/navigation';
import Image from 'next/image';
import EventRegistrationSection from '@/components/events/EventRegistrationSection';
import { Metadata } from 'next';

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  try {
    const { slug } = await params;
    const event = await fetchEventBySlug(slug);
    return {
      title: `${event.title} - GDG Aditya University`,
      description: event.shortDescription || event.description || undefined,
      openGraph: {
        title: event.title,
        description: event.shortDescription || event.description || undefined,
        images: event.coverImage ? [event.coverImage] : []
      }
    };
  } catch {
    return {
      title: 'Event Not Found'
    };
  }
}

export default async function EventDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  let event;
  try {
    const { slug } = await params;
    event = await fetchEventBySlug(slug);
  } catch {
    notFound();
  }

  const isRegistrationOpen = event.status === 'REGISTRATION_OPEN' || event.status === 'PUBLISHED';
  const confirmedCount = event._count?.registrations || 0;
  const isFull = Boolean(event.capacity && confirmedCount >= event.capacity);

  return (
    <div className="min-h-screen bg-[#0a0f1e]">
      {/* Hero Section */}
      {event.coverImage && (
        <div className="w-full h-64 md:h-96 bg-gray-800 relative">
          <Image
            src={event.coverImage}
            alt={event.title}
            fill
            className="object-cover"
            unoptimized
          />
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Content */}
          <div className="lg:col-span-2">
            <div className="mb-6">
              <div className="flex items-center gap-3 mb-4">
                <span className="px-3 py-1 bg-[#4285f4]/20 text-[#4285f4] text-sm font-medium rounded">
                  {event.eventType}
                </span>
                <span className="px-3 py-1 bg-gray-700 text-gray-300 text-sm font-medium rounded">
                  {event.mode}
                </span>
                <span
                  className={`px-3 py-1 text-sm font-medium rounded ${
                    event.status === 'REGISTRATION_OPEN'
                      ? 'bg-green-500/20 text-green-400'
                      : 'bg-gray-700 text-gray-300'
                  }`}
                >
                  {event.status.replace(/_/g, ' ')}
                </span>
              </div>
              <h1 className="text-4xl font-bold text-white mb-4">{event.title}</h1>
              {event.shortDescription && (
                <p className="text-xl text-gray-400 mb-6">{event.shortDescription}</p>
              )}
            </div>

            {/* Description */}
            {event.description && (
              <div className="bg-[#151b2e] border border-gray-800 rounded-lg p-6 mb-6">
                <h2 className="text-2xl font-bold text-white mb-4">About This Event</h2>
                <div className="text-gray-300 whitespace-pre-wrap">{event.description}</div>
              </div>
            )}

            {/* Venue/Links */}
            {(event.venue || (event.links && event.links.length > 0)) && (
              <div className="bg-[#151b2e] border border-gray-800 rounded-lg p-6 mb-6">
                <h2 className="text-2xl font-bold text-white mb-4">Location & Links</h2>

                {event.venue && (
                  <div className="mb-4">
                    <h3 className="text-lg font-semibold text-white mb-2">Venue</h3>
                    <p className="text-gray-300">{event.venue.name}</p>
                    {event.venue.address && (
                      <p className="text-gray-400 text-sm">{event.venue.address}</p>
                    )}
                    {event.venue.building && (
                      <p className="text-gray-400 text-sm">
                        Building: {event.venue.building}
                        {event.venue.room && `, Room: ${event.venue.room}`}
                        {event.venue.floor && `, Floor: ${event.venue.floor}`}
                      </p>
                    )}
                    {event.venue.mapsUrl && (
                      <a
                        href={event.venue.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#4285f4] hover:underline text-sm"
                      >
                        View on Maps →
                      </a>
                    )}
                  </div>
                )}

                {event.links && event.links.length > 0 && (
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-2">Event Links</h3>
                    <div className="space-y-2">
                      {event.links.map((link: any) => (
                        <a
                          key={link.id}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block text-[#4285f4] hover:underline"
                        >
                          {link.label} →
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Speakers */}
            {event.eventSpeakers && event.eventSpeakers.length > 0 && (
              <div className="bg-[#151b2e] border border-gray-800 rounded-lg p-6 mb-6">
                <h2 className="text-2xl font-bold text-white mb-4">Speakers</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {event.eventSpeakers.map((es: any) => (
                    <div key={es.id} className="flex items-start gap-4">
                      {es.speaker.photo && (
                        <Image
                          src={es.speaker.photo}
                          alt={es.speaker.name}
                          width={64}
                          height={64}
                          className="w-16 h-16 rounded-full object-cover"
                          unoptimized
                        />
                      )}
                      <div>
                        <h3 className="text-white font-semibold">{es.speaker.name}</h3>
                        {es.speaker.designation && (
                          <p className="text-gray-400 text-sm">{es.speaker.designation}</p>
                        )}
                        {es.topic && <p className="text-gray-300 text-sm mt-1">{es.topic}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div className="lg:col-span-1">
            <div className="bg-[#151b2e] border border-gray-800 rounded-lg p-6 sticky top-4">
              <h2 className="text-xl font-bold text-white mb-4">Event Details</h2>

              {/* Capacity */}
              {event.capacity && (
                <div className="mb-4">
                  <p className="text-gray-400 text-sm mb-1">Capacity</p>
                  <div className="flex items-center justify-between">
                    <p className="text-white font-semibold">
                      {confirmedCount} / {event.capacity}
                    </p>
                    <p className="text-gray-500 text-sm">
                      {event.capacity - confirmedCount} spots left
                    </p>
                  </div>
                  <div className="w-full bg-gray-700 rounded-full h-2 mt-2">
                    <div
                      className="bg-[#4285f4] h-2 rounded-full"
                      style={{ width: `${(confirmedCount / event.capacity) * 100}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Registration Dates */}
              {event.registrationOpenAt && (
                <div className="mb-4">
                  <p className="text-gray-400 text-sm mb-1">Registration Opens</p>
                  <p className="text-white">
                    {new Date(event.registrationOpenAt).toLocaleDateString()}
                  </p>
                </div>
              )}
              {event.registrationCloseAt && (
                <div className="mb-4">
                  <p className="text-gray-400 text-sm mb-1">Registration Closes</p>
                  <p className="text-white">
                    {new Date(event.registrationCloseAt).toLocaleDateString()}
                  </p>
                </div>
              )}

              {/* Team Info */}
              {event.minTeamSize && (
                <div className="mb-4">
                  <p className="text-gray-400 text-sm mb-1">Team Size</p>
                  <p className="text-white">
                    {event.minTeamSize} - {event.maxTeamSize} members
                  </p>
                </div>
              )}

              {/* Registration CTA */}
              <EventRegistrationSection
                event={event}
                isRegistrationOpen={isRegistrationOpen}
                isFull={isFull}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
