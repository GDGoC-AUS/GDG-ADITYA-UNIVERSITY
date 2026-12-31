'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Pin, Trash2 } from 'lucide-react';
import { GlassActionButton, GlassButton } from '@/components/liquid-glass';
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  createConfirm
} from '@/components/liquid-glass/glass-dialog';
import { GlassInput } from '@/components/liquid-glass/glass-input';
import { toast } from '@/components/liquid-glass/glass-toast';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiRequest } from '@/lib/admin-api';

interface AnnouncementItem {
  id: string;
  title: string;
  content: string;
  isPinned: boolean;
  status: string;
  createdAt: string;
}

export default function AdminAnnouncementsPage() {
  const confirmDelete = useMemo(() => createConfirm(), []);
  const [target, setTarget] = useState<AnnouncementItem | null>(null);
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [status, setStatus] = useState('PUBLISHED');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setItems(await apiRequest<AnnouncementItem[]>('/announcements/admin'));
  };

  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);

  const publishAnnouncement = async () => {
    setError(null);
    if (!title.trim() || !content.trim()) {
      throw new Error('Headline and announcement details are required.');
    }
    await apiRequest(editingId ? `/announcements/${editingId}` : '/announcements', {
      method: editingId ? 'PATCH' : 'POST',
      body: JSON.stringify({
        title: title.trim(),
        content: content.trim(),
        isPinned,
        status
      })
    });
    toast.success(editingId ? 'Announcement updated' : 'Announcement saved', {
      description: title.trim()
    });
    setEditingId(null);
    setStatus('PUBLISHED');
    setTitle('');
    setContent('');
    setIsPinned(false);
    await load();
  };

  const handleDelete = async (item: AnnouncementItem) => {
    setTarget(item);
    const agreed = await confirmDelete();
    if (!agreed) return;
    try {
      await apiRequest(`/announcements/${item.id}`, { method: 'DELETE' });
      toast.info('Announcement deleted');
      await load();
    } catch (err) {
      toast.error('Delete failed', {
        description: err instanceof Error ? err.message : 'Unable to delete announcement'
      });
    }
  };

  return (
    <AdminShell title="Announcements" subtitle="Publish pinned notices and chapter updates">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={(e) => {
            e.preventDefault();
          }}
          className="lg:col-span-5 rounded-2xl bg-surface border border-line p-6 space-y-4"
        >
          <h2 className="font-bold text-ink">
            {editingId ? 'Edit Announcement' : 'Post Announcement'}
          </h2>
          {editingId && (
            <GlassButton
              onClick={() => {
                setEditingId(null);
                setTitle('');
                setContent('');
                setIsPinned(false);
                setStatus('PUBLISHED');
              }}
            >
              Cancel editing
            </GlassButton>
          )}
          {error && (
            <p role="alert" className="text-xs text-[#c5221f] dark:text-[#F28B82]">
              {error}
            </p>
          )}
          <Field name="headline" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Headline</FieldLabel>
            <GlassInput
              required
              size="md"
              clearable={false}
              material="tinted"
              value={title}
              onValueChange={setTitle}
              placeholder="Headline"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>
          <Field name="details" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Details</FieldLabel>
            <textarea
              required
              rows={4}
              placeholder="Announcement details…"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full rounded-2xl border border-line bg-surface-muted/80 dark:bg-[#1a1f2c] px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40"
            />
          </Field>
          <label className="block text-sm">
            Status
            <select
              className="ml-3 border p-2"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="DRAFT">Draft</option>
              <option value="PUBLISHED">Published</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </label>
          <Switch
            size="sm"
            label="Pin to top of Announcements page"
            checked={isPinned}
            onChange={setIsPinned}
            color="#fbbc04"
          />
          <div className="pt-2 flex justify-end">
            <GlassActionButton
              type="submit"
              size="lg"
              material="tinted"
              className="bg-[#1a73e8] text-white"
              pendingLabel="Publishing"
              successLabel="Published"
              errorLabel="Try Again"
              resetAfter={1800}
              onAction={publishAnnouncement}
              onActionError={(err) => {
                const msg = err instanceof Error ? err.message : 'Failed to publish announcement';
                setError(msg);
                toast.error('Publish failed', { description: msg });
              }}
            >
              {editingId ? 'Save Changes' : 'Save Announcement'}
            </GlassActionButton>
          </div>
        </form>

        <div className="lg:col-span-7 rounded-2xl bg-surface border border-line divide-y divide-line">
          {items.length === 0 ? (
            <p className="p-8 text-sm text-center text-muted">No announcements yet.</p>
          ) : (
            items.map((a) => (
              <div key={a.id} className="p-4 flex items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {a.isPinned && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FEF7E0] text-[#9a5700] dark:bg-[#352a14] dark:text-[#FDD663]">
                        <Pin className="w-3 h-3" /> Pinned
                      </span>
                    )}
                    <p className="font-semibold text-sm text-ink">{a.title}</p>
                  </div>
                  <p className="text-xs text-muted line-clamp-2">{a.content}</p>
                </div>
                <GlassButton
                  onClick={() => {
                    setEditingId(a.id);
                    setTitle(a.title);
                    setContent(a.content);
                    setIsPinned(a.isPinned);
                    setStatus(a.status);
                    setError(null);
                  }}
                >
                  Edit
                </GlassButton>
                <GlassButton
                  size="sm"
                  material="tinted"
                  onClick={() => void handleDelete(a)}
                  className="w-8 !px-0 bg-[#FCE8E6] text-[#c5221f] dark:bg-[#3a1818] dark:text-[#F28B82] shrink-0"
                  aria-label={`Delete ${a.title}`}
                >
                  <Trash2 />
                </GlassButton>
              </div>
            ))
          )}
        </div>
      </div>

      <GlassDialog alert controller={confirmDelete.controller}>
        <GlassDialogContent>
          <GlassDialogTitle>Delete this announcement?</GlassDialogTitle>
          <GlassDialogDescription>
            {target
              ? `“${target.title}” will be removed immediately.`
              : 'This notice will be removed.'}
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose variant="solid" value="confirm">
              Delete
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </AdminShell>
  );
}
