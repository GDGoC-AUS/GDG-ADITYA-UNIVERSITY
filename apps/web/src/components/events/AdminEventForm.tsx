'use client';

import { FormEvent, useEffect, useState } from 'react';
import GlideSelect from '@/components/react-bits/GlideSelect';
import {
  createEvent,
  createEventImageUpload,
  finalizeEventCover,
  fetchVenues,
  getSessionToken,
  updateEvent
} from '@/lib/api';

type EventFormValues = {
  title: string;
  eventType: string;
  shortDescription: string;
  description: string;
  mode: 'ONLINE' | 'OFFLINE' | 'HYBRID';
  capacity: string;
  capacityType: 'PARTICIPANTS' | 'TEAMS';
  fee: string;
  registrationOpenAt: string;
  registrationCloseAt: string;
  minTeamSize: string;
  maxTeamSize: string;
  venueId: string;
};

const emptyValues: EventFormValues = {
  title: '',
  eventType: 'WORKSHOP',
  shortDescription: '',
  description: '',
  mode: 'OFFLINE',
  capacity: '',
  capacityType: 'PARTICIPANTS',
  fee: '',
  registrationOpenAt: '',
  registrationCloseAt: '',
  minTeamSize: '',
  maxTeamSize: '',
  venueId: ''
};

function toValues(event?: Partial<EventFormValues> & Record<string, unknown>): EventFormValues {
  return {
    ...emptyValues,
    ...event,
    capacity: event?.capacity ? String(event.capacity) : '',
    fee: event?.fee ? String(event.fee) : '',
    minTeamSize: event?.minTeamSize ? String(event.minTeamSize) : '',
    maxTeamSize: event?.maxTeamSize ? String(event.maxTeamSize) : '',
    registrationOpenAt: event?.registrationOpenAt
      ? String(event.registrationOpenAt).slice(0, 16)
      : '',
    registrationCloseAt: event?.registrationCloseAt
      ? String(event.registrationCloseAt).slice(0, 16)
      : ''
  };
}

export default function AdminEventForm({
  event,
  onSaved
}: {
  event?: Record<string, unknown>;
  onSaved: (id: string) => void;
}) {
  const [values, setValues] = useState(() => toValues(event as Partial<EventFormValues>));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [coverImage, setCoverImage] = useState<File | null>(null);
  const [venues, setVenues] = useState<{ id: string; name: string; address?: string }[]>([]);

  useEffect(() => {
    setValues(toValues(event as Partial<EventFormValues>));
  }, [event]);
  useEffect(() => {
    void fetchVenues()
      .then(setVenues)
      .catch(() => setVenues([]));
  }, []);

  function update<K extends keyof EventFormValues>(key: K, value: EventFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function submit(eventObject: FormEvent<HTMLFormElement>) {
    eventObject.preventDefault();
    setError('');
    if (!values.title.trim() || !values.eventType.trim()) {
      setError('Title and event type are required.');
      return;
    }
    if (values.mode === 'OFFLINE' && !values.venueId.trim()) {
      setError('Offline events require a venue.');
      return;
    }
    setSaving(true);
    try {
      const data: Record<string, unknown> = {
        title: values.title.trim(),
        eventType: values.eventType.trim(),
        shortDescription: values.shortDescription || undefined,
        description: values.description || undefined,
        mode: values.mode,
        capacity: values.capacity ? Number(values.capacity) : undefined,
        capacityType: values.capacityType,
        fee: values.fee ? Number(values.fee) : 0,
        registrationOpenAt: values.registrationOpenAt || undefined,
        registrationCloseAt: values.registrationCloseAt || undefined,
        minTeamSize: values.minTeamSize ? Number(values.minTeamSize) : undefined,
        maxTeamSize: values.maxTeamSize ? Number(values.maxTeamSize) : undefined,
        venueId: values.venueId || undefined
      };
      const saved = event?.id
        ? await updateEvent(String(event.id), data, getSessionToken())
        : await createEvent(data, getSessionToken());
      if (coverImage) {
        const upload = await createEventImageUpload(saved.id, coverImage, getSessionToken());
        const stored = await fetch(upload.signedUrl, {
          method: 'PUT',
          headers: { 'Content-Type': coverImage.type },
          body: coverImage
        });
        if (!stored.ok) throw new Error('Cover image upload failed');
        await finalizeEventCover(saved.id, upload.path, getSessionToken());
      }
      onSaved(saved.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save event.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="max-w-3xl space-y-4" onSubmit={submit}>
      {error ? <p className="rounded bg-red-50 p-3 text-red-700">{error}</p> : null}
      <label className="block">
        Title
        <input
          className="mt-1 w-full rounded border p-2"
          value={values.title}
          onChange={(e) => update('title', e.target.value)}
          required
        />
      </label>
      <label className="block">
        Event type
        <input
          className="mt-1 w-full rounded border p-2"
          value={values.eventType}
          onChange={(e) => update('eventType', e.target.value)}
          required
        />
      </label>
      <label className="block">
        Short description
        <input
          className="mt-1 w-full rounded border p-2"
          value={values.shortDescription}
          onChange={(e) => update('shortDescription', e.target.value)}
        />
      </label>
      <label className="block">
        Description
        <textarea
          className="mt-1 min-h-32 w-full rounded border p-2"
          value={values.description}
          onChange={(e) => update('description', e.target.value)}
        />
      </label>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block">
          <span className="mb-1 block">Mode</span>
          <GlideSelect
            options={[
              { value: 'ONLINE', label: 'Online' },
              { value: 'OFFLINE', label: 'Offline' },
              { value: 'HYBRID', label: 'Hybrid' }
            ]}
            value={values.mode}
            onChange={(val) => update('mode', val as EventFormValues['mode'])}
            placeholder="Select mode"
            ariaLabel="Event mode"
            surfaceColor="#f7f7f2"
            highlightColor="#ecece5"
            textColor="#101114"
            accentColor="#4285f4"
            size="md"
          />
        </label>
        <label className="block">
          <span className="mb-1 block">Capacity type</span>
          <GlideSelect
            options={[
              { value: 'PARTICIPANTS', label: 'Participants' },
              { value: 'TEAMS', label: 'Teams' }
            ]}
            value={values.capacityType}
            onChange={(val) => update('capacityType', val as EventFormValues['capacityType'])}
            placeholder="Select capacity type"
            ariaLabel="Capacity type"
            surfaceColor="#f7f7f2"
            highlightColor="#ecece5"
            textColor="#101114"
            accentColor="#34a853"
            size="md"
          />
        </label>
        <label>
          Capacity
          <input
            className="mt-1 w-full rounded border p-2"
            type="number"
            min="1"
            value={values.capacity}
            onChange={(e) => update('capacity', e.target.value)}
          />
        </label>
        <label>
          Fee
          <input
            className="mt-1 w-full rounded border p-2"
            type="number"
            min="0"
            step="0.01"
            value={values.fee}
            onChange={(e) => update('fee', e.target.value)}
          />
        </label>
        <label>
          Registration opens
          <input
            className="mt-1 w-full rounded border p-2"
            type="datetime-local"
            value={values.registrationOpenAt}
            onChange={(e) => update('registrationOpenAt', e.target.value)}
          />
        </label>
        <label>
          Registration closes
          <input
            className="mt-1 w-full rounded border p-2"
            type="datetime-local"
            value={values.registrationCloseAt}
            onChange={(e) => update('registrationCloseAt', e.target.value)}
          />
        </label>
        <label>
          Venue
          <select
            className="mt-1 w-full rounded border p-2"
            value={values.venueId}
            onChange={(e) => update('venueId', e.target.value)}
          >
            <option value="">Select venue</option>
            {venues.map((venue) => (
              <option key={venue.id} value={venue.id}>
                {venue.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Minimum team size
          <input
            className="mt-1 w-full rounded border p-2"
            type="number"
            min="1"
            value={values.minTeamSize}
            onChange={(e) => update('minTeamSize', e.target.value)}
          />
        </label>
        <label>
          Maximum team size
          <input
            className="mt-1 w-full rounded border p-2"
            type="number"
            min="1"
            value={values.maxTeamSize}
            onChange={(e) => update('maxTeamSize', e.target.value)}
          />
        </label>
      </div>
      <label className="block">
        Cover image
        <input
          className="mt-1 block w-full rounded border p-2"
          type="file"
          accept="image/*"
          onChange={(e) => setCoverImage(e.target.files?.[0] || null)}
        />
      </label>
      <button
        className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
        disabled={saving}
      >
        {saving ? 'Saving…' : 'Save event'}
      </button>
    </form>
  );
}
