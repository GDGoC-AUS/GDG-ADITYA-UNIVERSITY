import React from 'react';
import { ImageIcon } from 'lucide-react';
import type { ICollagePhoto } from '@gdg/types';

function aspectClass(aspect?: ICollagePhoto['aspect'], index = 0): string {
  if (aspect === 'tall') return 'aspect-[4/4.3]';
  if (aspect === 'square') return 'aspect-square';
  if (aspect === 'landscape') return 'aspect-[4/3]';
  return index % 2 === 0 ? 'aspect-[4/3]' : 'aspect-[4/3.9]';
}

function CollageCard({ photo, index }: { photo: ICollagePhoto; index: number }) {
  return (
    <div className="mb-4">
      <div
        className={`relative w-full overflow-hidden rounded-2xl bg-surface-muted border border-line ${aspectClass(
          photo.aspect,
          index
        )}`}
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
        {photo.caption && (
          <div className="px-3 py-2 bg-surface border-t border-line text-[11px] font-medium text-ink truncate">
            {photo.caption}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Database-driven dual vertical masonry collage continuously moving downward.
 * Uses crisp solid frames and borders — zero blur, zero glass.
 */
export function PhotoCollage({ photos }: { photos: ICollagePhoto[] }) {
  const safePhotos = photos.filter(
    (p) => p && typeof p.url === 'string' && p.url.trim().length > 0
  );

  if (safePhotos.length === 0) {
    return (
      <div
        className="relative w-full h-full flex items-center justify-center p-6"
        aria-label="Community photography collage empty"
      >
        <div className="w-full max-w-md rounded-2xl border border-dashed border-line-strong bg-surface p-10 text-center">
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
      className="relative w-full h-full overflow-hidden rounded-3xl bg-surface-muted border border-line p-4"
      aria-label="Community photography collage"
    >
      <div
        className={`grid gap-4 h-full ${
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
    </div>
  );
}
