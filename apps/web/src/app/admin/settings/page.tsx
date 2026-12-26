'use client';

import React, { useEffect, useState } from 'react';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Plus, Save, Trash2 } from 'lucide-react';
import { GlassActionButton, GlassButton, GlassTabs } from '@/components/liquid-glass';
import { GlassInput } from '@/components/liquid-glass/glass-input';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { toast } from '@/components/liquid-glass/glass-toast';
import { AdminShell } from '@/components/admin/AdminShell';
import { ImageUploader } from '@/components/admin/ImageUploader';
import { apiRequest } from '@/lib/admin-api';

interface SettingRow {
  key: string;
  value: unknown;
  description: string | null;
}

interface CollageItem {
  url: string;
  alt: string;
  column?: 1 | 2;
  aspect?: 'square' | 'tall' | 'landscape';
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
  const [newPhotoUrl, setNewPhotoUrl] = useState('');
  const [newPhotoAlt, setNewPhotoAlt] = useState('');
  const [newPhotoCol, setNewPhotoCol] = useState<'1' | '2'>('1');
  const [newPhotoAspect, setNewPhotoAspect] = useState<'landscape' | 'square' | 'tall'>('landscape');

  const [collageJson, setCollageJson] = useState('[]');
  const [profileJson, setProfileJson] = useState('{}');
  const [faqsJson, setFaqsJson] = useState('[]');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiRequest<SettingRow[]>('/settings/admin')
      .then((rows) => {
        for (const r of rows) {
          if (r.key === 'collage_photos') {
            setCollageJson(JSON.stringify(r.value, null, 2));
            if (Array.isArray(r.value)) {
              setCollageItems(r.value as CollageItem[]);
            }
          }
          if (r.key === 'site_profile') setProfileJson(JSON.stringify(r.value, null, 2));
          if (r.key === 'faqs') setFaqsJson(JSON.stringify(r.value, null, 2));
        }
      })
      .catch((e) => setError(e.message));
  }, []);

  const saveKey = async (key: string, value: unknown, description: string) => {
    setError(null);
    await apiRequest(`/settings/admin/${key}`, {
      method: 'PUT',
      body: JSON.stringify({ value, description })
    });
    toast.success(`Saved "${key}"`, { description: 'Public site updated immediately.' });
  };

  const addCollagePhoto = () => {
    if (!newPhotoUrl) return;
    const next: CollageItem[] = [
      ...collageItems,
      {
        url: newPhotoUrl,
        alt: newPhotoAlt.trim() || 'GDG Aditya University community photo',
        column: newPhotoCol === '1' ? 1 : 2,
        aspect: newPhotoAspect
      }
    ];
    setCollageItems(next);
    setCollageJson(JSON.stringify(next, null, 2));
    setNewPhotoUrl('');
    setNewPhotoAlt('');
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
                Upload authorized Aditya University GDG photos directly via ImageKit for both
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
                    onChange={(url) => setNewPhotoUrl(url)}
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
                        if (v === 'landscape' || v === 'square' || v === 'tall') setNewPhotoAspect(v);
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
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {collageItems.map((item, idx) => (
                    <div
                      key={`${item.url}-${idx}`}
                      className="relative rounded-xl border border-line overflow-hidden bg-surface-muted"
                    >
                      <div className="aspect-[4/3] bg-surface-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.url}
                          alt={item.alt}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-2 flex items-center justify-between gap-2 bg-surface">
                        <span className="text-[11px] font-medium text-muted truncate">
                          Col {item.column ?? (idx % 2 === 0 ? 1 : 2)} · {item.aspect || 'auto'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = collageItems.filter((_, i) => i !== idx);
                            setCollageItems(next);
                            setCollageJson(JSON.stringify(next, null, 2));
                          }}
                          className="text-[#c5221f] dark:text-[#F28B82] hover:opacity-75"
                          aria-label={`Remove collage photo ${idx + 1}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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
                const payload =
                  collageMode === 'visual' ? collageItems : JSON.parse(collageJson);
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
        <section className="rounded-2xl bg-surface border border-line p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-ink">Chapter Profile &amp; Copy</h2>
              <p className="text-xs text-muted">
                Tagline, description, email, campus location, social URLs.
              </p>
            </div>
            <GlassActionButton
              size="md"
              material="tinted"
              icon={<Save />}
              pendingLabel="Saving"
              successLabel="Saved"
              errorLabel="Fix JSON"
              resetAfter={1800}
              className="bg-[#1a73e8] text-white self-start sm:self-auto"
              onAction={() =>
                saveKey(
                  'site_profile',
                  JSON.parse(profileJson),
                  'Chapter identity and public metadata'
                )
              }
              onActionError={(err) => {
                const msg = err instanceof Error ? err.message : 'Invalid JSON';
                setError(msg);
                toast.error('Save failed', { description: msg });
              }}
            >
              Save Profile
            </GlassActionButton>
          </div>
          <textarea
            rows={10}
            value={profileJson}
            onChange={(e) => setProfileJson(e.target.value)}
            className="w-full rounded-2xl border border-line bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink font-mono text-xs p-3.5 focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40"
          />
        </section>

        {/* FAQs */}
        <section className="rounded-2xl bg-surface border border-line p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-bold text-ink">About Page FAQs</h2>
            <GlassActionButton
              size="md"
              material="tinted"
              icon={<Save />}
              pendingLabel="Saving"
              successLabel="Saved"
              errorLabel="Fix JSON"
              resetAfter={1800}
              className="bg-[#1a73e8] text-white self-start sm:self-auto"
              onAction={() => saveKey('faqs', JSON.parse(faqsJson), 'Frequently asked questions')}
              onActionError={(err) => {
                const msg = err instanceof Error ? err.message : 'Invalid JSON';
                setError(msg);
                toast.error('Save failed', { description: msg });
              }}
            >
              Save FAQs
            </GlassActionButton>
          </div>
          <textarea
            rows={8}
            value={faqsJson}
            onChange={(e) => setFaqsJson(e.target.value)}
            className="w-full rounded-2xl border border-line bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink font-mono text-xs p-3.5 focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40"
          />
        </section>
      </div>
    </AdminShell>
  );
}
