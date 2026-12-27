'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Trash2 } from 'lucide-react';
import { GlassActionButton, GlassButton } from '@/components/liquid-glass';
import { GlassInput } from '@/components/liquid-glass/glass-input';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { toast } from '@/components/liquid-glass/glass-toast';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { apiRequest } from '@/lib/admin-api';
import { ImageUploader } from '@/components/admin/ImageUploader';

export interface EventEditorInitial {
  id?: string;
  title?: string;
  shortDescription?: string | null;
  description?: string | null;
  eventType?: string;
  mode?: 'OFFLINE' | 'ONLINE' | 'HYBRID';
  venueText?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  registrationCloseAt?: string | null;
  capacity?: number | null;
  coverImage?: string | null;
  bannerImage?: string | null;
  waitlistEnabled?: boolean;
  isFeatured?: boolean;
  galleries?: Array<{
    id: string;
    images: Array<{
      id: string;
      imageUrl: string;
      altText?: string | null;
      caption?: string | null;
    }>;
  }>;
}

const CATEGORY_OPTIONS = [
  { value: 'Workshop', label: 'Workshop' },
  { value: 'Tech Talk', label: 'Tech Talk' },
  { value: 'Hackathon', label: 'Hackathon' },
  { value: 'Study Jam', label: 'Study Jam' },
  { value: 'Meetup', label: 'Meetup' }
];

const MODE_OPTIONS = [
  { value: 'OFFLINE', label: 'Offline (In-Person)' },
  { value: 'ONLINE', label: 'Online' },
  { value: 'HYBRID', label: 'Hybrid' }
];

function toDatetimeLocal(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function SectionHeading({
  step,
  title,
  description
}: {
  step: number;
  title: string;
  description?: string;
}) {
  return (
    <div className="border-b border-line pb-3">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold bg-[#E8F0FE] text-[#174ea6] dark:bg-[#1a2944] dark:text-[#8AB4F8]">
          {step}
        </span>
        <h2 className="text-base font-bold text-ink">{title}</h2>
      </div>
      {description && <p className="text-xs text-muted mt-1 ml-8.5">{description}</p>}
    </div>
  );
}

export function EventEditorForm({ initial }: { initial?: EventEditorInitial }) {
  const router = useRouter();
  const isEditing = Boolean(initial?.id);

  const [title, setTitle] = useState(initial?.title || '');
  const [shortDescription, setShortDescription] = useState(initial?.shortDescription || '');
  const [description, setDescription] = useState(initial?.description || '');
  const [eventType, setEventType] = useState(initial?.eventType || 'Workshop');
  const [mode, setMode] = useState<'OFFLINE' | 'ONLINE' | 'HYBRID'>(initial?.mode || 'OFFLINE');
  const [venueText, setVenueText] = useState(initial?.venueText || '');
  const [startDate, setStartDate] = useState(toDatetimeLocal(initial?.startDate));
  const [endDate, setEndDate] = useState(toDatetimeLocal(initial?.endDate));
  const [registrationCloseAt, setRegistrationCloseAt] = useState(
    toDatetimeLocal(initial?.registrationCloseAt)
  );
  const [capacity, setCapacity] = useState(initial?.capacity ? String(initial.capacity) : '150');
  const [coverImage, setCoverImage] = useState(initial?.coverImage || '');
  const [bannerImage, setBannerImage] = useState(initial?.bannerImage || '');
  const [waitlistEnabled, setWaitlistEnabled] = useState(initial?.waitlistEnabled ?? true);
  const [isFeatured, setIsFeatured] = useState(initial?.isFeatured ?? false);
  const [publishNow, setPublishNow] = useState(!isEditing);
  const [galleryImages, setGalleryImages] = useState(
    initial?.galleries?.flatMap((g) => g.images) || []
  );
  const [pendingGalleryUrls, setPendingGalleryUrls] = useState<string[]>([]);
  const [gallerySlotUrl, setGallerySlotUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleAddGallery = async (url: string) => {
    if (!url) return;
    if (isEditing && initial?.id) {
      try {
        const added = await apiRequest<{
          id: string;
          imageUrl: string;
          altText?: string | null;
          caption?: string | null;
        }>(`/events/${initial.id}/gallery`, {
          method: 'POST',
          body: JSON.stringify({ imageUrl: url, altText: title || 'Event gallery photo' })
        });
        setGalleryImages((curr) => [...curr, added]);
        setGallerySlotUrl('');
        toast.success('Gallery photo added');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to save gallery image';
        setError(msg);
        toast.error('Gallery error', { description: msg });
      }
    } else {
      setPendingGalleryUrls((curr) => [...curr, url]);
      setGallerySlotUrl('');
    }
  };

  const handleRemoveGallery = async (imgId: string) => {
    if (!initial?.id) return;
    try {
      await apiRequest(`/events/${initial.id}/gallery/${imgId}`, { method: 'DELETE' });
      setGalleryImages((curr) => curr.filter((img) => img.id !== imgId));
      toast.info('Gallery photo removed');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove gallery image');
    }
  };

  const saveEvent = async () => {
    setError(null);
    if (!title.trim()) throw new Error('Event title is required.');

    const payload = {
      title: title.trim(),
      shortDescription: shortDescription.trim() || undefined,
      description: description.trim() || undefined,
      eventType,
      mode,
      venueText: venueText.trim() || undefined,
      startDate: startDate ? new Date(startDate).toISOString() : isEditing ? null : undefined,
      endDate: endDate ? new Date(endDate).toISOString() : isEditing ? null : undefined,
      registrationCloseAt: registrationCloseAt
        ? new Date(registrationCloseAt).toISOString()
        : isEditing
          ? null
          : undefined,
      capacity: capacity ? parseInt(capacity, 10) : undefined,
      coverImage: coverImage || '',
      bannerImage: bannerImage || '',
      waitlistEnabled,
      isFeatured
    };

    let savedId = initial?.id;
    if (isEditing && savedId) {
      await apiRequest(`/events/${savedId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload)
      });
      toast.success('Event updated', { description: title.trim() });
    } else {
      const created = await apiRequest<{ id: string }>('/events', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      savedId = created.id;

      if (publishNow) {
        await apiRequest(`/events/${savedId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'PUBLISHED' })
        });
        await apiRequest(`/events/${savedId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'REGISTRATION_OPEN' })
        });
      }

      for (const url of pendingGalleryUrls) {
        await apiRequest(`/events/${savedId}/gallery`, {
          method: 'POST',
          body: JSON.stringify({ imageUrl: url, altText: title.trim() })
        });
      }
      toast.success(publishNow ? 'Event published' : 'Draft saved', {
        description: title.trim()
      });
    }

    router.replace('/admin/events');
    router.refresh();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
      }}
      className="max-w-4xl mx-auto space-y-6"
    >
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#FCE8E6] border border-[#f5c2c0] dark:bg-[#3a1818] dark:border-[#6e2a2a] px-4 py-3 text-sm text-[#c5221f] dark:text-[#F28B82]"
        >
          {error}
        </div>
      )}

      {/* 1. Event Information */}
      <section className="rounded-2xl bg-surface border border-line p-6 sm:p-7 space-y-5">
        <SectionHeading
          step={1}
          title="Event Information"
          description="Core title, event format, and attendance mode."
        />

        <Field name="title" className="flex flex-col gap-1.5">
          <FieldLabel className="text-xs font-semibold text-ink">Event Title</FieldLabel>
          <GlassInput
            required
            size="md"
            clearable={false}
            material="tinted"
            value={title}
            onValueChange={setTitle}
            placeholder="e.g., Build with AI: Practical Gemini Workshop"
            className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <GlassSelect
            label="Category"
            options={CATEGORY_OPTIONS}
            value={eventType}
            onValueChange={(next) => {
              if (next) setEventType(next);
            }}
            className="w-full [&_label]:text-xs [&_label]:font-semibold [&_label]:text-ink"
          />
          <GlassSelect
            label="Mode"
            options={MODE_OPTIONS}
            value={mode}
            onValueChange={(next) => {
              if (next) setMode(next as 'OFFLINE' | 'ONLINE' | 'HYBRID');
            }}
            className="w-full [&_label]:text-xs [&_label]:font-semibold [&_label]:text-ink"
          />
        </div>
      </section>

      {/* 2. Description & Venue */}
      <section className="rounded-2xl bg-surface border border-line p-6 sm:p-7 space-y-5">
        <SectionHeading
          step={2}
          title="Description & Venue"
          description="Summary shown on event cards, full details, campus location, and seat limit."
        />

        <Field name="shortDescription" className="flex flex-col gap-1.5">
          <FieldLabel className="text-xs font-semibold text-ink">Short Summary</FieldLabel>
          <GlassInput
            size="md"
            clearable={false}
            material="tinted"
            value={shortDescription}
            onValueChange={setShortDescription}
            placeholder="One-line overview shown on event cards"
            className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
          />
        </Field>

        <Field name="description" className="flex flex-col gap-1.5">
          <FieldLabel className="text-xs font-semibold text-ink">Full Description</FieldLabel>
          <textarea
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Include prerequisites, topics covered, and what attendees will build…"
            className="w-full rounded-2xl border border-line bg-surface-muted/80 dark:bg-[#1a1f2c] px-4 py-3 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40 focus:border-[#4285F4]"
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field name="venueText" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Venue / Location</FieldLabel>
            <GlassInput
              size="md"
              clearable={false}
              material="tinted"
              value={venueText}
              onValueChange={setVenueText}
              placeholder="Auditorium, Block A"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>
          <Field name="capacity" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Capacity</FieldLabel>
            <GlassInput
              type="number"
              min={1}
              size="md"
              clearable={false}
              material="tinted"
              value={capacity}
              onValueChange={setCapacity}
              placeholder="150"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>
        </div>
      </section>

      {/* 3. Schedule & Registration (Accessible high-contrast datetime-local inputs) */}
      <section className="rounded-2xl bg-surface border border-line p-6 sm:p-7 space-y-5">
        <SectionHeading
          step={3}
          title="Schedule & Registration"
          description="Set the session date/time and optional registration deadline."
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="event-start-date" className="text-xs font-semibold text-ink">
                Start Date &amp; Time
              </label>
              {startDate && (
                <button
                  type="button"
                  onClick={() => setStartDate('')}
                  className="text-[11px] font-medium text-[#1967d2] dark:text-[#8AB4F8] hover:underline"
                >
                  Clear
                </button>
              )}
            </div>
            <input
              id="event-start-date"
              type="datetime-local"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-line bg-surface-muted/80 dark:bg-[#1a1f2c] px-3.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40 focus:border-[#4285F4]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="event-end-date" className="text-xs font-semibold text-ink">
                End Date &amp; Time
              </label>
              {endDate && (
                <button
                  type="button"
                  onClick={() => setEndDate('')}
                  className="text-[11px] font-medium text-[#1967d2] dark:text-[#8AB4F8] hover:underline"
                >
                  Clear
                </button>
              )}
            </div>
            <input
              id="event-end-date"
              type="datetime-local"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-10 w-full rounded-xl border border-line bg-surface-muted/80 dark:bg-[#1a1f2c] px-3.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40 focus:border-[#4285F4]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="event-reg-close" className="text-xs font-semibold text-ink">
                Registration Deadline
              </label>
              {registrationCloseAt && (
                <button
                  type="button"
                  onClick={() => setRegistrationCloseAt('')}
                  className="text-[11px] font-medium text-[#1967d2] dark:text-[#8AB4F8] hover:underline"
                >
                  Clear
                </button>
              )}
            </div>
            <input
              id="event-reg-close"
              type="datetime-local"
              value={registrationCloseAt}
              onChange={(e) => setRegistrationCloseAt(e.target.value)}
              className="h-10 w-full rounded-xl border border-line bg-surface-muted/80 dark:bg-[#1a1f2c] px-3.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40 focus:border-[#4285F4]"
            />
          </div>
        </div>
      </section>

      {/* 4. Event Poster & Banner */}
      <section className="rounded-2xl bg-surface border border-line p-6 sm:p-7 space-y-5">
        <SectionHeading
          step={4}
          title="Event Poster & Banner"
          description="Upload images directly from your device to Supabase Storage."
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <ImageUploader
            label="Event Poster (Card Thumbnail)"
            folder="events"
            value={coverImage}
            onChange={(url) => setCoverImage(url)}
            aspectClass="aspect-[16/10]"
          />
          <ImageUploader
            label="Event Banner (Detail Page Header)"
            folder="events"
            value={bannerImage}
            onChange={(url) => setBannerImage(url)}
            aspectClass="aspect-[16/10]"
          />
        </div>
      </section>

      {/* 5. Gallery Images */}
      <section className="rounded-2xl bg-surface border border-line p-6 sm:p-7 space-y-5">
        <SectionHeading
          step={5}
          title="Gallery Images"
          description="Optional photographs shown on the public event detail page."
        />

        <ImageUploader
          label="Add Event Gallery Image"
          folder="events"
          value={gallerySlotUrl}
          onChange={(url) => {
            if (url) void handleAddGallery(url);
          }}
          aspectClass="aspect-[21/9]"
          hint="Optional event photos · Max 5 MB each"
        />

        {(galleryImages.length > 0 || pendingGalleryUrls.length > 0) && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            {galleryImages.map((img) => (
              <div
                key={img.id}
                className="relative rounded-xl overflow-hidden border border-line aspect-[4/3] bg-surface-muted"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.imageUrl}
                  alt={img.altText || 'Gallery'}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => void handleRemoveGallery(img.id)}
                  className="absolute top-1.5 right-1.5 p-1.5 rounded-full bg-surface/95 text-[#EA4335] border border-line shadow-sm hover:opacity-90"
                  aria-label="Remove gallery photo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {pendingGalleryUrls.map((url, idx) => (
              <div
                key={url}
                className="relative rounded-xl overflow-hidden border border-line aspect-[4/3] bg-surface-muted"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={`Pending gallery ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setPendingGalleryUrls((curr) => curr.filter((u) => u !== url))}
                  className="absolute top-1.5 right-1.5 p-1.5 rounded-full bg-surface/95 text-[#EA4335] border border-line shadow-sm hover:opacity-90"
                  aria-label="Remove pending gallery photo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 6. Publishing & Visibility */}
      <section className="rounded-2xl bg-surface border border-line p-6 sm:p-7 space-y-5">
        <SectionHeading
          step={6}
          title="Publishing & Visibility"
          description="Control waitlist enrollment, homepage placement, and publish status."
        />

        <div className="flex flex-col sm:flex-row flex-wrap gap-6 text-ink">
          <Switch
            size="sm"
            label="Enable waitlist when full"
            checked={waitlistEnabled}
            onChange={setWaitlistEnabled}
            color="#4285f4"
          />
          <Switch
            size="sm"
            label="Feature on homepage"
            checked={isFeatured}
            onChange={setIsFeatured}
            color="#34a853"
          />
          {!isEditing && (
            <Switch
              size="sm"
              label="Publish & open immediately"
              checked={publishNow}
              onChange={setPublishNow}
              color="#4285f4"
            />
          )}
        </div>

        <div className="pt-4 border-t border-line flex flex-wrap items-center justify-end gap-3">
          <GlassButton
            asChild
            size="lg"
            material="tinted"
            className="bg-surface-muted text-ink border border-line"
          >
            <Link href="/admin/events">Cancel</Link>
          </GlassButton>
          <GlassActionButton
            type="submit"
            size="lg"
            material="tinted"
            className="bg-[#1a73e8] text-white shadow-[0_6px_18px_rgba(26,115,232,0.28)]"
            pendingLabel="Saving"
            successLabel={isEditing ? 'Saved' : 'Created'}
            errorLabel="Try Again"
            onAction={saveEvent}
            onActionError={(err) => {
              const msg = err instanceof Error ? err.message : 'Failed to save event';
              setError(msg);
              toast.error('Could not save event', { description: msg });
            }}
          >
            {isEditing ? 'Save Changes' : publishNow ? 'Create & Publish Event' : 'Save Draft'}
          </GlassActionButton>
        </div>
      </section>
    </form>
  );
}
