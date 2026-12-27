import React from 'react';
import { ImageIcon } from 'lucide-react';
import type { ICollagePhoto } from '@gdg/types';

function aspectClass(aspect?: ICollagePhoto['aspect'], index = 0): string {
  if (aspect === 'tall') return 'aspect-[4/3.6]';
  if (aspect === 'square') return 'aspect-square';
  if (aspect === 'landscape') return 'aspect-[4/3]';
  return index % 2 === 0 ? 'aspect-[4/3]' : 'aspect-[4/3.5]';
}

function CollageCard({ photo, index }: { photo: ICollagePhoto; index: number }) {
  return (
    <div className="mb-4 sm:mb-5">
      <div
        className={`relative w-full overflow-hidden rounded-2xl bg-surface-muted shadow-[0_8px_24px_rgba(15,23,42,0.06)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)] ring-1 ring-black/[0.05] dark:ring-white/[0.08] ${aspectClass(photo.aspect, index)}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.url}
          alt={photo.alt}
          loading="eager"
          decoding="async"
          className="w-full h-full object-cover select-none pointer-events-none"
          draggable={false}
        />
      </div>
    </div>
  );
}

/**
 * Database-driven TWO vertical masonry columns continuously moving DOWNWARD.
 * - Column 1 duration: 55s linear infinite
 * - Column 2 duration: 65s linear infinite
 * - Never renders fake/hardcoded placeholder photos when the DB has no items.
 */
export function PhotoCollage({ photos }: { photos: ICollagePhoto[] }) {
  const safePhotos = photos.filter(
    (p) => p && typeof p.url === 'string' && p.url.trim().length > 0
  );

  if (safePhotos.length === 0) {
    return (
      <div
        className="relative w-full h-full flex items-center justify-center px-6"
        aria-label="Community photography collage empty"
      >
        <div className="w-full max-w-md rounded-3xl border border-dashed border-line-strong bg-surface/70 p-10 text-center">
          <ImageIcon className="w-9 h-9 text-muted mx-auto mb-3" />
          <p className="text-sm font-semibold text-ink">No community photos published yet</p>
          <p className="mt-1 text-xs text-muted">
            Upload authorized GDG Aditya University event photos in Admin → Site Settings to
            populate the homepage collage.
          </p>
        </div>
      </div>
    );
  }

  const hasExplicitColumns = safePhotos.some((p) => p.column === 1 || p.column === 2);
  let col1: ICollagePhoto[] = [];
  let col2: ICollagePhoto[] = [];

  if (hasExplicitColumns) {
    col1 = safePhotos.filter((p) => p.column === 1);
    col2 = safePhotos.filter((p) => p.column === 2);
    // Any item without an explicit column falls back cleanly to alternating columns
    const unassigned = safePhotos.filter((p) => p.column !== 1 && p.column !== 2);
    unassigned.forEach((p, idx) => {
      if (idx % 2 === 0) col1.push(p);
      else col2.push(p);
    });
  } else {
    col1 = safePhotos.filter((_, idx) => idx % 2 === 0);
    col2 = safePhotos.filter((_, idx) => idx % 2 === 1);
  }

  const expand = (list: ICollagePhoto[]) => {
    if (list.length === 0) return [];
    let out = [...list];
    while (out.length < 4) {
      out = [...out, ...list];
    }
    return out;
  };

  const track1 = expand(col1);
  const track2 = expand(col2);

  return (
    <div
      className="relative w-full h-full overflow-hidden"
      aria-label="Community photography collage"
    >
      <div
        className={`grid gap-4 sm:gap-5 h-full px-1 sm:px-2 lg:pl-2 lg:pr-6 ${
          track1.length > 0 && track2.length > 0 ? 'grid-cols-2' : 'grid-cols-1 max-w-md mx-auto'
        }`}
      >
        {track1.length > 0 && (
          <div className="relative h-full overflow-hidden">
            <div className="gdg-collage-track-col1 flex flex-col">
              {track1.map((photo, idx) => (
                <CollageCard key={`c1-a-${photo.url}-${idx}`} photo={photo} index={idx} />
              ))}
              {track1.map((photo, idx) => (
                <CollageCard key={`c1-b-${photo.url}-${idx}`} photo={photo} index={idx} />
              ))}
            </div>
          </div>
        )}

        {track2.length > 0 && (
          <div className={`relative h-full overflow-hidden ${track1.length > 0 ? '-mt-8' : ''}`}>
            <div className="gdg-collage-track-col2 flex flex-col">
              {track2.map((photo, idx) => (
                <CollageCard key={`c2-a-${photo.url}-${idx}`} photo={photo} index={idx + 1} />
              ))}
              {track2.map((photo, idx) => (
                <CollageCard key={`c2-b-${photo.url}-${idx}`} photo={photo} index={idx + 1} />
              ))}
            </div>
          </div>
        )}
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 right-0 h-24 sm:h-28 bg-gradient-to-b from-canvas via-canvas/70 to-transparent z-10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 right-0 h-32 sm:h-40 bg-gradient-to-t from-canvas via-canvas/80 to-transparent z-10"
      />
    </div>
  );
}
