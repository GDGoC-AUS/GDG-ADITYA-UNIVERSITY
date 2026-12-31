'use client';

import React, { useEffect, useState } from 'react';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';
import { GlassActionButton, GlassButton, GlassTabs } from '@/components/liquid-glass';
import { GlassInput } from '@/components/liquid-glass/glass-input';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { toast } from '@/components/liquid-glass/glass-toast';
import { AdminShell } from '@/components/admin/AdminShell';
import { ImageUploader } from '@/components/admin/ImageUploader';
import { apiRequest } from '@/lib/admin-api';
import { revalidatePublicSite } from './actions';

interface SettingRow {
  key: string;
  value: unknown;
  description: string | null;
}

interface CollageItem {
  url: string;
  alt: string;
  path?: string;
  column?: 1 | 2;
  aspect?: 'square' | 'tall' | 'landscape';
}

interface SiteProfileForm {
  chapterName: string;
  universityName: string;
  tagline: string;
  description: string;
  email: string;
  location: string;
  socials: {
    community: string;
    github: string;
    linkedin: string;
    instagram: string;
    twitter: string;
  };
}

interface FaqItem {
  question: string;
  answer: string;
}

const EMPTY_PROFILE: SiteProfileForm = {
  chapterName: 'Google Developer Groups on Campus',
  universityName: 'Aditya University',
  tagline: 'Building the future of technology together.',
  description: '',
  email: 'gdgaus.support@gmail.com',
  location: 'Aditya University, Surampalem, Andhra Pradesh',
  socials: {
    community: '',
    github: '',
    linkedin: '',
    instagram: '',
    twitter: ''
  }
};

function normalizeProfile(raw: unknown): SiteProfileForm {
  if (!raw || typeof raw !== 'object') return EMPTY_PROFILE;
  const obj = raw as Record<string, unknown>;
  const socials =
    obj.socials && typeof obj.socials === 'object' ? (obj.socials as Record<string, unknown>) : {};
  return {
    chapterName: typeof obj.chapterName === 'string' ? obj.chapterName : EMPTY_PROFILE.chapterName,
    universityName:
      typeof obj.universityName === 'string' ? obj.universityName : EMPTY_PROFILE.universityName,
    tagline: typeof obj.tagline === 'string' ? obj.tagline : EMPTY_PROFILE.tagline,
    description: typeof obj.description === 'string' ? obj.description : '',
    email: typeof obj.email === 'string' && obj.email.trim() ? obj.email : EMPTY_PROFILE.email,
    location: typeof obj.location === 'string' ? obj.location : EMPTY_PROFILE.location,
    socials: {
      community: typeof socials.community === 'string' ? socials.community : '',
      github: typeof socials.github === 'string' ? socials.github : '',
      linkedin: typeof socials.linkedin === 'string' ? socials.linkedin : '',
      instagram: typeof socials.instagram === 'string' ? socials.instagram : '',
      twitter: typeof socials.twitter === 'string' ? socials.twitter : ''
    }
  };
}

function normalizeFaqs(raw: unknown): FaqItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      question: typeof item.question === 'string' ? item.question : '',
      answer: typeof item.answer === 'string' ? item.answer : ''
    }));
}

const COLUMN_OPTIONS = [
  { value: '1', label: 'Column 1 (55s)' },
  { value: '2', label: 'Column 2 (65s)' }
];

const ASPECT_OPTIONS = [
  { value: 'landscape', label: 'Landscape' },
  { value: 'square', label: 'Square' },
  { value: 'tall', label: 'Tall' }
];

export default function AdminSettingsPage() {
  const [collageMode, setCollageMode] = useState<'visual' | 'json'>('visual');
  const [collageItems, setCollageItems] = useState<CollageItem[]>([]);
  const [pendingDeletes, setPendingDeletes] = useState<string[]>([]);
  const [newPhotoUrl, setNewPhotoUrl] = useState('');
  const [newPhotoPath, setNewPhotoPath] = useState('');
  const [newPhotoAlt, setNewPhotoAlt] = useState('');
  const [newPhotoCol, setNewPhotoCol] = useState<'1' | '2'>('1');
  const [newPhotoAspect, setNewPhotoAspect] = useState<'landscape' | 'square' | 'tall'>(
    'landscape'
  );

  const [collageJson, setCollageJson] = useState('[]');
  const [profileMode, setProfileMode] = useState<'form' | 'json'>('form');
  const [profileForm, setProfileForm] = useState<SiteProfileForm>(EMPTY_PROFILE);
  const [profileJson, setProfileJson] = useState(JSON.stringify(EMPTY_PROFILE, null, 2));
  const [faqsMode, setFaqsMode] = useState<'form' | 'json'>('form');
  const [faqItems, setFaqItems] = useState<FaqItem[]>([]);
  const [faqsJson, setFaqsJson] = useState('[]');
  const [error, setError] = useState<string | null>(null);

  const loadSettings = async () => {
    const rows = await apiRequest<SettingRow[]>('/settings/admin');
    for (const r of rows) {
      if (r.key === 'collage_photos') {
        setCollageJson(JSON.stringify(r.value, null, 2));
        setCollageItems(Array.isArray(r.value) ? (r.value as CollageItem[]) : []);
      }
      if (r.key === 'site_profile') {
        const normalized = normalizeProfile(r.value);
        setProfileForm(normalized);
        setProfileJson(JSON.stringify(r.value ?? normalized, null, 2));
      }
      if (r.key === 'faqs') {
        const normalized = normalizeFaqs(r.value);
        setFaqItems(normalized);
        setFaqsJson(JSON.stringify(r.value ?? normalized, null, 2));
      }
    }
  };

  useEffect(() => {
    void loadSettings().catch((e) => setError(e.message));
  }, []);

  const saveKey = async (key: string, value: unknown, description: string) => {
    setError(null);
    await apiRequest(`/settings/admin/${key}`, {
      method: 'PUT',
      body: JSON.stringify({ value, description })
    });
    if (key === 'collage_photos') {
      const savedPaths = new Set(
        Array.isArray(value)
          ? (value as CollageItem[])
              .map((item) => item?.path)
              .filter((p): p is string => typeof p === 'string' && p.length > 0)
          : []
      );
      const toDelete = pendingDeletes.filter((p) => !savedPaths.has(p));
      for (const storagePath of toDelete) {
        const res = await fetch(
          `/api/v1/storage?scope=app_media&path=${encodeURIComponent(storagePath)}`,
          {
            method: 'DELETE',
            credentials: 'include'
          }
        );
        if (!res.ok) {
          toast.error('Storage cleanup warning', {
            description: `Setting saved, but could not delete old file (${storagePath}).`
          });
        }
      }
      setPendingDeletes([]);
    }
    await revalidatePublicSite();
    await loadSettings();
    toast.success(`Saved "${key}"`, { description: 'Public site updated immediately.' });
  };

  const addCollagePhoto = () => {
    if (!newPhotoUrl) return;
    const next: CollageItem[] = [
      ...collageItems,
      {
        url: newPhotoUrl,
        alt: newPhotoAlt.trim() || 'GDG Aditya University community photo',
        ...(newPhotoPath ? { path: newPhotoPath } : {}),
        column: newPhotoCol === '1' ? 1 : 2,
        aspect: newPhotoAspect
      }
    ];
    setCollageItems(next);
    setCollageJson(JSON.stringify(next, null, 2));
    setNewPhotoUrl('');
    setNewPhotoPath('');
    setNewPhotoAlt('');
  };

  const updateCollageItem = (idx: number, patch: Partial<CollageItem>) => {
    const next = collageItems.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    setCollageItems(next);
    setCollageJson(JSON.stringify(next, null, 2));
  };

  const moveCollageItem = (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= collageItems.length) return;
    const next = [...collageItems];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setCollageItems(next);
    setCollageJson(JSON.stringify(next, null, 2));
  };

  const removeCollageItem = (idx: number) => {
    const target = collageItems[idx];
    // Defer storage deletion until the database update succeeds inside saveKey().
    if (target?.path) {
      setPendingDeletes((prev) => (prev.includes(target.path!) ? prev : [...prev, target.path!]));
    }
    const next = collageItems.filter((_, i) => i !== idx);
    setCollageItems(next);
    setCollageJson(JSON.stringify(next, null, 2));
  };

  return (
    <AdminShell
      title="Site Settings"
      subtitle="Update homepage collage photography, chapter profile, and FAQs without editing code"
    >
      <div className="space-y-6 max-w-4xl">
        {error && (
          <div
            role="alert"
            className="rounded-xl bg-[#FCE8E6] border border-[#f5c2c0] dark:bg-[#3a1818] dark:border-[#6e2a2a] px-4 py-3 text-sm text-[#c5221f] dark:text-[#F28B82]"
          >
            {error}
          </div>
        )}

        {/* Homepage Photo Collage */}
        <section className="rounded-2xl bg-surface border border-line p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-ink">Homepage Photo Collage</h2>
              <p className="text-xs text-muted">
                Upload authorized Aditya University GDG photos directly to Supabase Storage for both
                downward-scrolling columns.
              </p>
            </div>
            <GlassTabs
              aria-label="Collage editor mode"
              size="sm"
              highlightClassName="bg-[#4285F4] text-white"
              className="bg-surface-muted dark:bg-[#1a1f2c] self-start"
              value={collageMode}
              onValueChange={(next) => {
                if (next === 'json') {
                  setCollageJson(JSON.stringify(collageItems, null, 2));
                } else {
                  try {
                    const parsed = JSON.parse(collageJson);
                    if (Array.isArray(parsed)) setCollageItems(parsed);
                  } catch {
                    // keep existing items
                  }
                }
                setCollageMode(next);
              }}
              options={[
                { value: 'visual', label: 'Visual' },
                { value: 'json', label: 'JSON' }
              ]}
            />
          </div>

          {collageMode === 'visual' ? (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 p-4 rounded-2xl bg-surface-muted/60 border border-line">
                <div className="md:col-span-5">
                  <ImageUploader
                    label="Add Collage Photo"
                    folder="collage"
                    value={newPhotoUrl}
                    onChange={(url, meta) => {
                      setNewPhotoUrl(url);
                      setNewPhotoPath(meta?.path || '');
                    }}
                    aspectClass="aspect-[4/3]"
                  />
                </div>
                <div className="md:col-span-7 flex flex-col justify-between gap-3">
                  <Field name="altText" className="flex flex-col gap-1.5">
                    <FieldLabel className="text-xs font-semibold text-ink">
                      Alt Text / Caption
                    </FieldLabel>
                    <GlassInput
                      size="md"
                      clearable={false}
                      material="tinted"
                      value={newPhotoAlt}
                      onValueChange={setNewPhotoAlt}
                      placeholder="e.g., Students collaborating at DevFest workshop"
                      className="w-full bg-surface text-ink dark:bg-[#1a1f2c] border border-line"
                    />
                  </Field>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <GlassSelect
                      label="Column"
                      options={COLUMN_OPTIONS}
                      value={newPhotoCol}
                      onValueChange={(v) => {
                        if (v === '1' || v === '2') setNewPhotoCol(v);
                      }}
                      className="w-full [&_label]:text-xs [&_label]:font-semibold [&_label]:text-ink"
                    />
                    <GlassSelect
                      label="Aspect"
                      options={ASPECT_OPTIONS}
                      value={newPhotoAspect}
                      onValueChange={(v) => {
                        if (v === 'landscape' || v === 'square' || v === 'tall')
                          setNewPhotoAspect(v);
                      }}
                      className="w-full [&_label]:text-xs [&_label]:font-semibold [&_label]:text-ink"
                    />
                  </div>
                  <div className="flex justify-end">
                    <GlassButton
                      size="md"
                      material="tinted"
                      icon={<Plus />}
                      iconPosition="start"
                      disabled={!newPhotoUrl}
                      onClick={addCollagePhoto}
                      className="bg-ink text-canvas"
                    >
                      Add to Collage
                    </GlassButton>
                  </div>
                </div>
              </div>

              {collageItems.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {collageItems.map((item, idx) => (
                    <div
                      key={`${item.url}-${idx}`}
                      className="relative rounded-xl border border-line overflow-hidden bg-surface-muted flex flex-col"
                    >
                      <div className="aspect-[4/3] bg-surface-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.url} alt={item.alt} className="w-full h-full object-cover" />
                      </div>
                      <div className="p-2.5 space-y-2 bg-surface">
                        <input
                          type="text"
                          value={item.alt}
                          onChange={(e) => updateCollageItem(idx, { alt: e.target.value })}
                          aria-label={`Alt text for collage photo ${idx + 1}`}
                          placeholder="Alt text / caption"
                          className="w-full h-8 rounded-lg border border-line bg-surface-muted/60 px-2.5 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40"
                        />
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Column for collage photo ${idx + 1}`}
                            value={String(item.column ?? (idx % 2 === 0 ? 1 : 2))}
                            onChange={(e) =>
                              updateCollageItem(idx, { column: e.target.value === '1' ? 1 : 2 })
                            }
                            className="flex-1 h-7 rounded-md border border-line bg-surface-muted/60 px-1.5 text-[11px] text-ink"
                          >
                            <option value="1">Col 1 (55s)</option>
                            <option value="2">Col 2 (65s)</option>
                          </select>
                          <select
                            aria-label={`Aspect ratio for collage photo ${idx + 1}`}
                            value={item.aspect || 'landscape'}
                            onChange={(e) => {
                              const v = e.target.value;
                              if (v === 'landscape' || v === 'square' || v === 'tall') {
                                updateCollageItem(idx, { aspect: v });
                              }
                            }}
                            className="flex-1 h-7 rounded-md border border-line bg-surface-muted/60 px-1.5 text-[11px] text-ink"
                          >
                            <option value="landscape">Landscape</option>
                            <option value="square">Square</option>
                            <option value="tall">Tall</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => moveCollageItem(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 text-muted hover:text-ink disabled:opacity-30"
                            aria-label={`Move collage photo ${idx + 1} up`}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveCollageItem(idx, 1)}
                            disabled={idx === collageItems.length - 1}
                            className="p-1 text-muted hover:text-ink disabled:opacity-30"
                            aria-label={`Move collage photo ${idx + 1} down`}
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeCollageItem(idx)}
                            className="p-1 text-[#c5221f] dark:text-[#F28B82] hover:opacity-75"
                            aria-label={`Remove collage photo ${idx + 1}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <textarea
              rows={12}
              value={collageJson}
              onChange={(e) => setCollageJson(e.target.value)}
              className="w-full rounded-2xl border border-line bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink font-mono text-xs p-3.5 focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40"
            />
          )}

          <div className="flex justify-end">
            <GlassActionButton
              type="button"
              size="md"
              material="tinted"
              icon={<Save />}
              className="bg-[#1a73e8] text-white"
              pendingLabel="Saving"
              successLabel="Saved"
              errorLabel="Fix Error"
              resetAfter={1800}
              onAction={() => {
                const payload = collageMode === 'visual' ? collageItems : JSON.parse(collageJson);
                return saveKey('collage_photos', payload, 'Homepage two-column masonry collage');
              }}
              onActionError={(err) => {
                const msg = err instanceof Error ? err.message : 'Invalid collage data';
                setError(msg);
                toast.error('Save failed', { description: msg });
              }}
            >
              Save Collage
            </GlassActionButton>
          </div>
        </section>

        {/* Chapter Profile */}
        <section className="rounded-2xl bg-surface border border-line p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-ink">Chapter Profile &amp; Copy</h2>
              <p className="text-xs text-muted">
                Structured editor for chapter identity, contact email, campus location, and social
                links.
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <GlassTabs
                aria-label="Profile editor mode"
                size="sm"
                highlightClassName="bg-[#4285F4] text-white"
                className="bg-surface-muted dark:bg-[#1a1f2c]"
                value={profileMode}
                onValueChange={(next) => {
                  setError(null);
                  if (next === 'json') {
                    setProfileJson(JSON.stringify(profileForm, null, 2));
                  } else {
                    try {
                      setProfileForm(normalizeProfile(JSON.parse(profileJson)));
                    } catch {
                      setError(
                        'Profile JSON is invalid. Fix the syntax or keep editing in Form mode.'
                      );
                      return;
                    }
                  }
                  setProfileMode(next);
                }}
                options={[
                  { value: 'form', label: 'Form' },
                  { value: 'json', label: 'JSON' }
                ]}
              />
              <GlassActionButton
                size="md"
                material="tinted"
                icon={<Save />}
                pendingLabel="Saving"
                successLabel="Saved"
                errorLabel="Fix Error"
                resetAfter={1800}
                className="bg-[#1a73e8] text-white"
                onAction={() => {
                  let payload: SiteProfileForm;
                  if (profileMode === 'json') {
                    let parsed: unknown;
                    try {
                      parsed = JSON.parse(profileJson);
                    } catch {
                      throw new Error(
                        'Invalid JSON in Chapter Profile. Switch to Form mode or fix syntax before saving.'
                      );
                    }
                    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                      throw new Error('Chapter Profile must be a JSON object.');
                    }
                    payload = normalizeProfile(parsed);
                  } else {
                    payload = profileForm;
                  }
                  if (!payload.chapterName.trim() || !payload.universityName.trim()) {
                    throw new Error('Chapter name and university name are required.');
                  }
                  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email.trim())) {
                    throw new Error('Please enter a valid contact email address.');
                  }
                  return saveKey(
                    'site_profile',
                    {
                      ...payload,
                      chapterName: payload.chapterName.trim(),
                      universityName: payload.universityName.trim(),
                      tagline: payload.tagline.trim(),
                      description: payload.description.trim(),
                      email: payload.email.trim(),
                      location: payload.location.trim(),
                      socials: Object.fromEntries(
                        Object.entries(payload.socials)
                          .map(([k, v]) => [k, v.trim()])
                          .filter(([, v]) => v.length > 0)
                      )
                    },
                    'Chapter identity and public metadata'
                  );
                }}
                onActionError={(err) => {
                  const msg = err instanceof Error ? err.message : 'Invalid profile data';
                  setError(msg);
                  toast.error('Save failed', { description: msg });
                }}
              >
                Save Profile
              </GlassActionButton>
            </div>
          </div>

          {profileMode === 'form' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field name="chapterName" className="flex flex-col gap-1.5">
                  <FieldLabel className="text-xs font-semibold text-ink">Chapter Name</FieldLabel>
                  <GlassInput
                    size="md"
                    clearable={false}
                    material="tinted"
                    value={profileForm.chapterName}
                    onValueChange={(v) => setProfileForm((p) => ({ ...p, chapterName: v }))}
                    placeholder="Google Developer Groups on Campus"
                    className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
                  />
                </Field>
                <Field name="universityName" className="flex flex-col gap-1.5">
                  <FieldLabel className="text-xs font-semibold text-ink">
                    University Name
                  </FieldLabel>
                  <GlassInput
                    size="md"
                    clearable={false}
                    material="tinted"
                    value={profileForm.universityName}
                    onValueChange={(v) => setProfileForm((p) => ({ ...p, universityName: v }))}
                    placeholder="Aditya University"
                    className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
                  />
                </Field>
              </div>

              <Field name="tagline" className="flex flex-col gap-1.5">
                <FieldLabel className="text-xs font-semibold text-ink">Tagline</FieldLabel>
                <GlassInput
                  size="md"
                  clearable={false}
                  material="tinted"
                  value={profileForm.tagline}
                  onValueChange={(v) => setProfileForm((p) => ({ ...p, tagline: v }))}
                  placeholder="Building the future of technology together."
                  className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
                />
              </Field>

              <Field name="description" className="flex flex-col gap-1.5">
                <FieldLabel className="text-xs font-semibold text-ink">Description</FieldLabel>
                <textarea
                  rows={3}
                  value={profileForm.description}
                  onChange={(e) => setProfileForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Short introduction about the campus developer chapter…"
                  className="w-full rounded-2xl border border-line bg-surface-muted/80 dark:bg-[#1a1f2c] px-4 py-3 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40"
                />
              </Field>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field name="contactEmail" className="flex flex-col gap-1.5">
                  <FieldLabel className="text-xs font-semibold text-ink">
                    Public Support Email (SUPER_ADMIN protected)
                  </FieldLabel>
                  <GlassInput
                    type="email"
                    size="md"
                    clearable={false}
                    material="tinted"
                    value={profileForm.email}
                    onValueChange={(v) => setProfileForm((p) => ({ ...p, email: v }))}
                    placeholder="gdgaus.support@gmail.com"
                    className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
                  />
                </Field>
                <Field name="location" className="flex flex-col gap-1.5">
                  <FieldLabel className="text-xs font-semibold text-ink">
                    Campus Location
                  </FieldLabel>
                  <GlassInput
                    size="md"
                    clearable={false}
                    material="tinted"
                    value={profileForm.location}
                    onValueChange={(v) => setProfileForm((p) => ({ ...p, location: v }))}
                    placeholder="Aditya University, Surampalem, Andhra Pradesh"
                    className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
                  />
                </Field>
              </div>

              <div className="pt-2 border-t border-line space-y-3">
                <p className="text-xs font-semibold text-ink">Social URLs (optional)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(['community', 'github', 'linkedin', 'instagram', 'twitter'] as const).map(
                    (key) => (
                      <Field key={key} name={`social_${key}`} className="flex flex-col gap-1">
                        <FieldLabel className="text-[11px] font-medium text-muted capitalize">
                          {key === 'community' ? 'GDG Community Page' : key}
                        </FieldLabel>
                        <GlassInput
                          type="url"
                          size="sm"
                          clearable={false}
                          material="tinted"
                          value={profileForm.socials[key]}
                          onValueChange={(v) =>
                            setProfileForm((p) => ({
                              ...p,
                              socials: { ...p.socials, [key]: v }
                            }))
                          }
                          placeholder={`https://${key === 'community' ? 'gdg.community.dev' : `${key}.com`}/...`}
                          className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
                        />
                      </Field>
                    )
                  )}
                </div>
              </div>
            </div>
          ) : (
            <textarea
              rows={10}
              value={profileJson}
              onChange={(e) => setProfileJson(e.target.value)}
              className="w-full rounded-2xl border border-line bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink font-mono text-xs p-3.5 focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40"
            />
          )}
        </section>

        {/* FAQs */}
        <section className="rounded-2xl bg-surface border border-line p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-ink">About Page FAQs</h2>
              <p className="text-xs text-muted">
                Manage frequently asked questions without writing raw JSON.
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <GlassTabs
                aria-label="FAQ editor mode"
                size="sm"
                highlightClassName="bg-[#4285F4] text-white"
                className="bg-surface-muted dark:bg-[#1a1f2c]"
                value={faqsMode}
                onValueChange={(next) => {
                  setError(null);
                  if (next === 'json') {
                    setFaqsJson(JSON.stringify(faqItems, null, 2));
                  } else {
                    try {
                      setFaqItems(normalizeFaqs(JSON.parse(faqsJson)));
                    } catch {
                      setError('FAQs JSON is invalid. Fix syntax or keep editing in Form mode.');
                      return;
                    }
                  }
                  setFaqsMode(next);
                }}
                options={[
                  { value: 'form', label: 'Form' },
                  { value: 'json', label: 'JSON' }
                ]}
              />
              <GlassActionButton
                size="md"
                material="tinted"
                icon={<Save />}
                pendingLabel="Saving"
                successLabel="Saved"
                errorLabel="Fix Error"
                resetAfter={1800}
                className="bg-[#1a73e8] text-white"
                onAction={() => {
                  let payload: FaqItem[];
                  if (faqsMode === 'json') {
                    let parsed: unknown;
                    try {
                      parsed = JSON.parse(faqsJson);
                    } catch {
                      throw new Error(
                        'Invalid JSON in FAQs. Switch to Form mode or fix syntax before saving.'
                      );
                    }
                    if (!Array.isArray(parsed)) {
                      throw new Error('FAQs must be a JSON array of { question, answer } items.');
                    }
                    payload = normalizeFaqs(parsed);
                  } else {
                    payload = faqItems;
                  }
                  const cleaned = payload
                    .map((item) => ({
                      question: item.question.trim(),
                      answer: item.answer.trim()
                    }))
                    .filter((item) => item.question.length > 0 || item.answer.length > 0);
                  for (const item of cleaned) {
                    if (!item.question || !item.answer) {
                      throw new Error(
                        'Every FAQ entry must include both a question and an answer.'
                      );
                    }
                  }
                  return saveKey('faqs', cleaned, 'Frequently asked questions');
                }}
                onActionError={(err) => {
                  const msg = err instanceof Error ? err.message : 'Invalid FAQ data';
                  setError(msg);
                  toast.error('Save failed', { description: msg });
                }}
              >
                Save FAQs
              </GlassActionButton>
            </div>
          </div>

          {faqsMode === 'form' ? (
            <div className="space-y-3">
              {faqItems.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-line bg-surface-muted/40 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      FAQ #{idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          const next = [...faqItems];
                          const [moved] = next.splice(idx, 1);
                          next.splice(idx - 1, 0, moved);
                          setFaqItems(next);
                        }}
                        className="p-1 text-muted hover:text-ink disabled:opacity-30"
                        aria-label={`Move FAQ ${idx + 1} up`}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === faqItems.length - 1}
                        onClick={() => {
                          const next = [...faqItems];
                          const [moved] = next.splice(idx, 1);
                          next.splice(idx + 1, 0, moved);
                          setFaqItems(next);
                        }}
                        className="p-1 text-muted hover:text-ink disabled:opacity-30"
                        aria-label={`Move FAQ ${idx + 1} down`}
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setFaqItems((curr) => curr.filter((_, i) => i !== idx))}
                        className="p-1 text-[#c5221f] dark:text-[#F28B82] hover:opacity-75"
                        aria-label={`Remove FAQ ${idx + 1}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={item.question}
                    onChange={(e) =>
                      setFaqItems((curr) =>
                        curr.map((f, i) => (i === idx ? { ...f, question: e.target.value } : f))
                      )
                    }
                    placeholder="Question"
                    className="w-full h-9 rounded-lg border border-line bg-surface px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40"
                  />
                  <textarea
                    rows={2}
                    value={item.answer}
                    onChange={(e) =>
                      setFaqItems((curr) =>
                        curr.map((f, i) => (i === idx ? { ...f, answer: e.target.value } : f))
                      )
                    }
                    placeholder="Answer"
                    className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40"
                  />
                </div>
              ))}
              <GlassButton
                size="sm"
                material="tinted"
                icon={<Plus />}
                iconPosition="start"
                onClick={() => setFaqItems((curr) => [...curr, { question: '', answer: '' }])}
                className="bg-surface-muted text-ink border border-line"
              >
                Add FAQ
              </GlassButton>
            </div>
          ) : (
            <textarea
              rows={8}
              value={faqsJson}
              onChange={(e) => setFaqsJson(e.target.value)}
              className="w-full rounded-2xl border border-line bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink font-mono text-xs p-3.5 focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40"
            />
          )}
        </section>
      </div>
    </AdminShell>
  );
}
