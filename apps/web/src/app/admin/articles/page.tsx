'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Pencil, Trash2 } from 'lucide-react';
import {
  GlassActionButton,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem
} from '@/components/liquid-glass';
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
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { toast } from '@/components/liquid-glass/glass-toast';
import { AdminShell } from '@/components/admin/AdminShell';
import { ImageUploader } from '@/components/admin/ImageUploader';
import { apiRequest } from '@/lib/admin-api';

interface ArticleItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  excerpt: string | null;
  content: string;
  coverImage: string | null;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  authorName: string | null;
  seoDescription: string | null;
  updatedAt: string;
}

const ARTICLE_STATUS_OPTIONS = [
  { value: 'PUBLISHED', label: 'Publish immediately' },
  { value: 'DRAFT', label: 'Save as draft' }
];

export default function AdminArticlesPage() {
  const confirmDelete = useMemo(() => createConfirm(), []);
  const [targetArticle, setTargetArticle] = useState<ArticleItem | null>(null);
  const [items, setItems] = useState<ArticleItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Engineering');
  const [excerpt, setExcerpt] = useState('');
  const [content, setContent] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [status, setStatus] = useState<'DRAFT' | 'PUBLISHED'>('PUBLISHED');
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setItems(await apiRequest<ArticleItem[]>('/articles/admin'));
  };

  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('Engineering');
    setExcerpt('');
    setContent('');
    setCoverImage('');
    setAuthorName('');
    setSeoDescription('');
    setStatus('PUBLISHED');
  };

  const startEdit = (a: ArticleItem) => {
    setEditingId(a.id);
    setTitle(a.title);
    setCategory(a.category);
    setExcerpt(a.excerpt || '');
    setContent(a.content);
    setCoverImage(a.coverImage || '');
    setAuthorName(a.authorName || '');
    setSeoDescription(a.seoDescription || '');
    setStatus(a.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED');
    setError(null);
  };

  const saveArticle = async () => {
    setError(null);
    if (!title.trim() || !content.trim()) {
      throw new Error('Title and article content are required.');
    }
    const payload = {
      title: title.trim(),
      category: category.trim(),
      excerpt: excerpt.trim() || undefined,
      content,
      coverImage: coverImage || '',
      authorName: authorName.trim() || undefined,
      seoDescription: seoDescription.trim() || undefined,
      status
    };
    if (editingId) {
      await apiRequest(`/articles/${editingId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload)
      });
      toast.success('Article updated', { description: title.trim() });
    } else {
      await apiRequest('/articles', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      toast.success('Article saved', { description: title.trim() });
    }
    resetForm();
    await load();
  };

  const handleDelete = async (a: ArticleItem) => {
    setTargetArticle(a);
    const agreed = await confirmDelete();
    if (!agreed) return;
    try {
      await apiRequest(`/articles/${a.id}`, { method: 'DELETE' });
      if (editingId === a.id) resetForm();
      toast.info('Article deleted', { description: a.title });
      await load();
    } catch (err) {
      toast.error('Delete failed', {
        description: err instanceof Error ? err.message : 'Unable to delete article'
      });
    }
  };

  return (
    <AdminShell
      title="Articles"
      subtitle="Write and edit technical articles with direct Supabase Storage cover uploads"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={(e) => {
            e.preventDefault();
          }}
          className="lg:col-span-6 rounded-2xl bg-surface border border-line p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-ink">
              {editingId ? 'Edit Article' : 'New Article'}
            </h2>
            {editingId && (
              <GlassButton
                size="sm"
                material="tinted"
                className="bg-surface-muted text-muted border border-line"
                onClick={resetForm}
              >
                Cancel
              </GlassButton>
            )}
          </div>
          {error && (
            <p role="alert" className="text-xs text-[#c5221f] dark:text-[#F28B82]">
              {error}
            </p>
          )}

          <Field name="articleTitle" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Article Title</FieldLabel>
            <GlassInput
              required
              size="md"
              clearable={false}
              material="tinted"
              value={title}
              onValueChange={setTitle}
              placeholder="Article title"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field name="category" className="flex flex-col gap-1.5">
              <FieldLabel className="text-xs font-semibold text-ink">Category</FieldLabel>
              <GlassInput
                size="md"
                clearable={false}
                material="tinted"
                value={category}
                onValueChange={setCategory}
                placeholder="Engineering"
                className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
              />
            </Field>
            <Field name="author" className="flex flex-col gap-1.5">
              <FieldLabel className="text-xs font-semibold text-ink">Author Name</FieldLabel>
              <GlassInput
                size="md"
                clearable={false}
                material="tinted"
                value={authorName}
                onValueChange={setAuthorName}
                placeholder="Author display name"
                className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
              />
            </Field>
          </div>

          <ImageUploader
            label="Article Cover Image"
            folder="articles"
            value={coverImage}
            onChange={(url) => setCoverImage(url)}
            aspectClass="aspect-[16/9]"
          />

          <Field name="excerpt" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Short Excerpt</FieldLabel>
            <GlassInput
              size="md"
              clearable={false}
              material="tinted"
              value={excerpt}
              onValueChange={setExcerpt}
              placeholder="Short summary for article cards"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>

          <Field name="content" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Article Content</FieldLabel>
            <textarea
              required
              rows={7}
              placeholder="Write your article content…"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full rounded-2xl border border-line bg-surface-muted/80 dark:bg-[#1a1f2c] px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40"
            />
          </Field>

          <Field name="seo" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">SEO Meta Description</FieldLabel>
            <GlassInput
              size="md"
              clearable={false}
              material="tinted"
              value={seoDescription}
              onValueChange={setSeoDescription}
              placeholder="Optional search engine snippet"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-2">
            <GlassSelect
              label="Visibility"
              options={ARTICLE_STATUS_OPTIONS}
              value={status}
              onValueChange={(next) => {
                if (next) setStatus(next as 'DRAFT' | 'PUBLISHED');
              }}
              className="w-full sm:w-56 [&_label]:text-xs [&_label]:font-semibold [&_label]:text-ink"
            />
            <GlassActionButton
              type="submit"
              size="lg"
              material="tinted"
              className="bg-[#1a73e8] text-white"
              pendingLabel="Saving"
              successLabel={editingId ? 'Updated' : 'Saved'}
              errorLabel="Try Again"
              resetAfter={1800}
              onAction={saveArticle}
              onActionError={(err) => {
                const msg = err instanceof Error ? err.message : 'Failed to save article';
                setError(msg);
                toast.error('Save failed', { description: msg });
              }}
            >
              {editingId ? 'Save Changes' : 'Save Article'}
            </GlassActionButton>
          </div>
        </form>

        <div className="lg:col-span-6 rounded-2xl bg-surface border border-line divide-y divide-line">
          {items.length === 0 ? (
            <p className="p-8 text-sm text-center text-muted">No articles created yet.</p>
          ) : (
            items.map((a) => (
              <div key={a.id} className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  {a.coverImage && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={a.coverImage}
                      alt={a.title}
                      className="w-14 h-10 rounded-lg object-cover bg-surface-muted shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-ink truncate">{a.title}</p>
                    <p className="text-xs text-muted">
                      {a.category} ·{' '}
                      <span className="font-semibold text-[#137333] dark:text-[#81C995]">
                        {a.status}
                      </span>
                    </p>
                  </div>
                </div>
                <GlassButtonGroup
                  aria-label={`Actions for ${a.title}`}
                  size="sm"
                  material="tinted"
                  className="bg-surface-muted text-ink border border-line"
                >
                  <GlassButtonGroupItem onClick={() => startEdit(a)}>
                    <Pencil /> Edit
                  </GlassButtonGroupItem>
                  <GlassButtonGroupItem
                    onClick={() => void handleDelete(a)}
                    aria-label={`Delete ${a.title}`}
                    className="text-[#c5221f] dark:text-[#F28B82]"
                  >
                    <Trash2 />
                  </GlassButtonGroupItem>
                </GlassButtonGroup>
              </div>
            ))
          )}
        </div>
      </div>

      <GlassDialog alert controller={confirmDelete.controller}>
        <GlassDialogContent>
          <GlassDialogTitle>Delete this article?</GlassDialogTitle>
          <GlassDialogDescription>
            {targetArticle
              ? `“${targetArticle.title}” will be permanently removed.`
              : 'This article will be permanently removed.'}
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose variant="solid" value="confirm">
              Delete Article
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </AdminShell>
  );
}
