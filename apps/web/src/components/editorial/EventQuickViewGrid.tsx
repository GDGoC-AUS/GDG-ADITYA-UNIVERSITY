'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import type { ApiEvent } from '@/lib/api';

function dateLabel(value?: string | null) {
  if (!value) return 'Date to be announced';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(new Date(value));
}

export function EventQuickViewGrid({ events }: { events: ApiEvent[] }) {
  const reduced = useReducedMotion();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [selected, setSelected] = useState<ApiEvent | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (selected) {
      if (!dialog.open) dialog.showModal();
      document.body.style.overflow = 'hidden';
    } else {
      if (dialog.open) dialog.close();
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [selected]);

  const openQuickView = (event: ApiEvent, btn: HTMLButtonElement) => {
    triggerRef.current = btn;
    setSelected(event);
  };

  const closeQuickView = () => {
    setSelected(null);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  if (!events.length) {
    return (
      <div className="empty-note">Upcoming events will appear here once they are published.</div>
    );
  }

  return (
    <>
      <div className="grid gap-6 md:grid-cols-3">
        {events.map((event, idx) => (
          <motion.article
            key={event.id}
            initial={reduced ? false : { opacity: 0, y: 24 }}
            whileInView={reduced ? undefined : { opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.6, delay: idx * 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="gdg-event-card group"
          >
            <Link href={`/events/${event.slug}`} className="gdg-event-card__media">
              {event.coverImage ? (
                <img
                  src={event.coverImage}
                  alt={event.title}
                  loading="lazy"
                  className="gdg-event-card__img"
                />
              ) : (
                <div className="gdg-event-card__fallback">
                  <img src="/gdg-aditya-logo.svg" alt="" width={58} height={33} />
                </div>
              )}
              <span className="gdg-event-card__badge">{event.mode}</span>
            </Link>

            <div className="gdg-event-card__body">
              <p className="gdg-event-card__date">
                {dateLabel(event.registrationOpenAt)} · {event.eventType}
              </p>
              <h3 className="gdg-event-card__title">
                <Link href={`/events/${event.slug}`}>{event.title}</Link>
              </h3>
              <p className="gdg-event-card__desc">
                {event.shortDescription ||
                  'Details and registration are available on the event page.'}
              </p>

              <div className="gdg-event-card__actions">
                <Link className="roll-link text-link" href={`/events/${event.slug}`}>
                  <span className="roll-text" data-text="View event">
                    View event
                  </span>
                  <span className="roll-arrow" aria-hidden="true">
                    ↗
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={(e) => openQuickView(event, e.currentTarget)}
                  className="gdg-quickview-btn"
                  aria-haspopup="dialog"
                >
                  Quick view
                </button>
              </div>
            </div>
          </motion.article>
        ))}
      </div>

      <dialog
        ref={dialogRef}
        className="gdg-event-dialog"
        aria-labelledby="quickview-title"
        onCancel={(e) => {
          e.preventDefault();
          closeQuickView();
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) closeQuickView();
        }}
      >
        {selected ? (
          <div className="gdg-event-dialog__panel">
            <button
              type="button"
              className="gdg-event-dialog__close"
              onClick={closeQuickView}
              aria-label="Close event preview"
            >
              <X size={18} />
            </button>

            {selected.coverImage ? (
              <div className="gdg-event-dialog__media">
                <img src={selected.coverImage} alt={selected.title} />
              </div>
            ) : null}

            <div className="gdg-event-dialog__content">
              <p className="eyebrow">
                {selected.eventType} · {selected.mode}
              </p>
              <h2 id="quickview-title" className="text-2xl font-bold tracking-tight text-[#101114]">
                {selected.title}
              </h2>
              <p className="mt-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#4285F4]">
                {dateLabel(selected.registrationOpenAt)}
              </p>
              <p className="mt-4 text-sm leading-6 text-[#55585a]">
                {selected.shortDescription ||
                  'Open the full event page for schedule, venue, and registration details.'}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  className="button button--ink"
                  href={`/events/${selected.slug}`}
                  onClick={() => setSelected(null)}
                >
                  <span className="roll-text" data-text="Open event page">
                    Open event page
                  </span>
                  <span aria-hidden="true">↗</span>
                </Link>
                <button type="button" className="button button--outline" onClick={closeQuickView}>
                  Close
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
