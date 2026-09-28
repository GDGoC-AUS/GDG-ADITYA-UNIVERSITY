import { fetchGalleryImages } from '@/lib/api';
import Image from 'next/image';
import Link from 'next/link';
import { Metadata } from 'next';
import { Camera, Calendar, ArrowRight, Sparkles } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Gallery - GDG on Campus Aditya University',
  description: 'Moments, workshops, hackathons, and community gatherings captured across our chapters.'
};

export default async function GalleryPage() {
  const images = await fetchGalleryImages();

  return (
    <div className="min-h-screen bg-[#0a0f1e]">
      {/* Hero Section */}
      <div className="relative overflow-hidden border-b border-gray-800 bg-gradient-to-b from-[#151b2e] to-[#0a0f1e] py-14">
        <div className="absolute top-0 right-1/3 -z-10 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-400 mb-4">
            <Camera className="h-3.5 w-3.5" />
            <span>Community Gallery</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white mb-4">
            Moments & Memories
          </h1>
          <p className="max-w-2xl text-base sm:text-lg text-gray-400">
            A visual journey through workshops, tech talks, hackathons, and developer gatherings at GDG on Campus Aditya University.
          </p>
        </div>
      </div>

      {/* Gallery Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {images.length === 0 ? (
          <div className="rounded-2xl border border-gray-800 bg-[#151b2e]/50 p-12 text-center">
            <Sparkles className="mx-auto h-12 w-12 text-gray-600 mb-4" />
            <h2 className="text-xl font-bold text-white mb-2">Gallery Growing Soon</h2>
            <p className="text-gray-400 text-sm max-w-md mx-auto mb-6">
              Photos from our recent events and sessions are being processed and will appear here shortly.
            </p>
            <Link
              href="/events"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition"
            >
              Explore Events
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {images.map((img) => (
              <div
                key={img.id}
                className="group relative flex flex-col rounded-2xl border border-gray-800 bg-[#151b2e] overflow-hidden hover:border-emerald-500/50 hover:shadow-xl hover:shadow-emerald-500/5 transition-all"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-gray-900">
                  <Image
                    src={img.imageUrl}
                    alt={img.caption || img.title || 'GDG Event Image'}
                    fill
                    className="object-cover group-hover:scale-105 transition-transform duration-300"
                    unoptimized
                  />
                  <div className="absolute top-3 left-3">
                    <span className="rounded-full bg-black/60 backdrop-blur-md px-2.5 py-1 text-xs font-semibold text-white border border-white/10">
                      {img.eventType || 'EVENT'}
                    </span>
                  </div>
                </div>

                <div className="p-5 flex flex-col justify-between flex-1">
                  <div>
                    <h3 className="text-lg font-bold text-white group-hover:text-emerald-400 transition-colors line-clamp-1">
                      {img.eventTitle || img.title}
                    </h3>
                    {img.caption && (
                      <p className="text-gray-400 text-xs mt-1 line-clamp-2">{img.caption}</p>
                    )}
                  </div>

                  <div className="mt-4 pt-4 border-t border-gray-800/80 flex items-center justify-between text-xs text-gray-500">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {img.date ? new Date(img.date).toLocaleDateString() : 'Event'}
                    </span>
                    {img.eventSlug && (
                      <Link
                        href={`/events/${img.eventSlug}`}
                        className="text-emerald-400 hover:underline flex items-center gap-1 font-medium"
                      >
                        Event Details <ArrowRight className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
