import React from 'react';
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
 * Exact reference-inspired TWO vertical masonry columns continuously moving DOWNWARD.
 * - Column 1 duration: 55s linear infinite
 * - Column 2 duration: 65s linear infinite
 * - Uses duplicated sequences animated translateY(-50%) -> translateY(0%)
 * - Bottom margin (`mb-4 sm:mb-5`) ensures mathematically seamless join with zero jump or gap.
 * - Honors `prefers-reduced-motion: reduce`.
 */
export function PhotoCollage({ photos }: { photos: ICollagePhoto[] }) {
  const safePhotos = photos.length >= 2 ? photos : [];

  const explicitCol1 = safePhotos.filter((p) => p.column === 1);
  const explicitCol2 = safePhotos.filter((p) => p.column === 2);

  const col1 =
    explicitCol1.length > 0 && explicitCol2.length > 0
      ? explicitCol1
      : safePhotos.filter((_, idx) => idx % 2 === 0);
  const col2 =
    explicitCol1.length > 0 && explicitCol2.length > 0
      ? explicitCol2
      : safePhotos.filter((_, idx) => idx % 2 === 1);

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
      {/* Two independent downward-scrolling masonry columns */}
      <div className="grid grid-cols-2 gap-4 sm:gap-5 h-full px-1 sm:px-2 lg:pl-2 lg:pr-6">
        {/* Column 1 — 55 seconds */}
        <div className="relative h-full overflow-hidden">
          <div className="gdg-collage-track-col1 flex flex-col">
            {track1.map((photo, idx) => (
              <CollageCard key={`c1-a-${idx}`} photo={photo} index={idx} />
            ))}
            {track1.map((photo, idx) => (
              <CollageCard key={`c1-b-${idx}`} photo={photo} index={idx} />
            ))}
          </div>
        </div>

        {/* Column 2 — 65 seconds, outer stagger keeps animated track halves 100% symmetric */}
        <div className="relative h-full overflow-hidden -mt-8">
          <div className="gdg-collage-track-col2 flex flex-col">
            {track2.map((photo, idx) => (
              <CollageCard key={`c2-a-${idx}`} photo={photo} index={idx + 1} />
            ))}
            {track2.map((photo, idx) => (
              <CollageCard key={`c2-b-${idx}`} photo={photo} index={idx + 1} />
            ))}
          </div>
        </div>
      </div>

      {/* Subtle top edge fade matching the page background in Light & Dark Mode */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 right-0 h-24 sm:h-28 bg-gradient-to-b from-canvas via-canvas/70 to-transparent z-10"
      />
      {/* Subtle bottom edge fade matching the page background in Light & Dark Mode */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 right-0 h-32 sm:h-40 bg-gradient-to-t from-canvas via-canvas/80 to-transparent z-10"
      />
    </div>
  );
}
