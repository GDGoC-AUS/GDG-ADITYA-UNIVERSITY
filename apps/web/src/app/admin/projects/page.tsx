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
import { toast } from '@/components/liquid-glass/glass-toast';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { AdminShell } from '@/components/admin/AdminShell';
import { ImageUploader } from '@/components/admin/ImageUploader';
import { apiRequest } from '@/lib/admin-api';

interface ProjectItem {
  id: string;
  name: string;
  description: string;
  coverImage: string | null;
  technologies: string[];
  teamMembers: string[];
  githubUrl: string | null;
  liveDemoUrl: string | null;
  isFeatured: boolean;
}

export default function AdminProjectsPage() {
  const confirmDelete = useMemo(() => createConfirm(), []);
  const [targetProject, setTargetProject] = useState<ProjectItem | null>(null);
  const [items, setItems] = useState<ProjectItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [technologies, setTechnologies] = useState('');
  const [teamMembers, setTeamMembers] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [liveDemoUrl, setLiveDemoUrl] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [isFeatured, setIsFeatured] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setItems(await apiRequest<ProjectItem[]>('/projects/admin'));
  };

  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setTechnologies('');
    setTeamMembers('');
    setGithubUrl('');
    setLiveDemoUrl('');
    setCoverImage('');
    setIsFeatured(true);
  };

  const startEdit = (p: ProjectItem) => {
    setEditingId(p.id);
    setName(p.name);
    setDescription(p.description);
    setTechnologies(p.technologies.join(', '));
    setTeamMembers(p.teamMembers.join(', '));
    setGithubUrl(p.githubUrl || '');
    setLiveDemoUrl(p.liveDemoUrl || '');
    setCoverImage(p.coverImage || '');
    setIsFeatured(p.isFeatured);
    setError(null);
  };

  const saveProject = async () => {
    setError(null);
    if (!name.trim() || !description.trim()) {
      throw new Error('Project name and description are required.');
    }
    const payload = {
      name: name.trim(),
      description: description.trim(),
      technologies: technologies
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      teamMembers: teamMembers
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      githubUrl: githubUrl.trim() || undefined,
      liveDemoUrl: liveDemoUrl.trim() || undefined,
      coverImage: coverImage || '',
      isFeatured,
      isPublished: true
    };
    if (editingId) {
      await apiRequest(`/projects/${editingId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload)
      });
      toast.success('Project updated', { description: name.trim() });
    } else {
      await apiRequest('/projects', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      toast.success('Project published', { description: name.trim() });
    }
    resetForm();
    await load();
  };

  const handleDelete = async (p: ProjectItem) => {
    setTargetProject(p);
    const agreed = await confirmDelete();
    if (!agreed) return;
    try {
      await apiRequest(`/projects/${p.id}`, { method: 'DELETE' });
      if (editingId === p.id) resetForm();
      toast.info('Project deleted', { description: p.name });
      await load();
    } catch (err) {
      toast.error('Delete failed', {
        description: err instanceof Error ? err.message : 'Unable to delete project'
      });
    }
  };

  return (
    <AdminShell
      title="Student Projects"
      subtitle="Curate projects and upload cover images directly to Supabase Storage"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={(e) => {
            e.preventDefault();
          }}
          className="lg:col-span-5 rounded-2xl bg-surface border border-line p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-ink">{editingId ? 'Edit Project' : 'Add Project'}</h2>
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

          <Field name="projectName" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Project Name</FieldLabel>
            <GlassInput
              required
              size="md"
              clearable={false}
              material="tinted"
              value={name}
              onValueChange={setName}
              placeholder="Project name"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>

          <Field name="projectDesc" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Description</FieldLabel>
            <textarea
              required
              rows={3}
              placeholder="Short description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-2xl border border-line bg-surface-muted/80 dark:bg-[#1a1f2c] px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40"
            />
          </Field>

          <Field name="tech" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Technologies</FieldLabel>
            <GlassInput
              size="md"
              clearable={false}
              material="tinted"
              value={technologies}
              onValueChange={setTechnologies}
              placeholder="Next.js, NestJS, PostgreSQL (comma-separated)"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>

          <Field name="teamMembers" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Team Members</FieldLabel>
            <GlassInput
              size="md"
              clearable={false}
              material="tinted"
              value={teamMembers}
              onValueChange={setTeamMembers}
              placeholder="Names (comma-separated)"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>

          <ImageUploader
            label="Project Cover Image"
            folder="projects"
            value={coverImage}
            onChange={(url) => setCoverImage(url)}
            aspectClass="aspect-[16/10]"
          />

          <Field name="github" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">GitHub URL</FieldLabel>
            <GlassInput
              size="md"
              clearable={false}
              material="tinted"
              value={githubUrl}
              onValueChange={setGithubUrl}
              placeholder="https://github.com/… (optional)"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>

          <Field name="demo" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Live Demo URL</FieldLabel>
            <GlassInput
              size="md"
              clearable={false}
              material="tinted"
              value={liveDemoUrl}
              onValueChange={setLiveDemoUrl}
              placeholder="https://… (optional)"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>

          <Switch
            size="sm"
            label="Feature on homepage"
            checked={isFeatured}
            onChange={setIsFeatured}
            color="#34a853"
          />

          <div className="pt-2 flex justify-end">
            <GlassActionButton
              type="submit"
              size="lg"
              material="tinted"
              className="bg-[#1a73e8] text-white"
              pendingLabel="Saving"
              successLabel={editingId ? 'Updated' : 'Published'}
              errorLabel="Try Again"
              resetAfter={1800}
              onAction={saveProject}
              onActionError={(err) => {
                const msg = err instanceof Error ? err.message : 'Failed to save project';
                setError(msg);
                toast.error('Save failed', { description: msg });
              }}
            >
              {editingId ? 'Save Changes' : 'Publish Project'}
            </GlassActionButton>
          </div>
        </form>

        <div className="lg:col-span-7 rounded-2xl bg-surface border border-line divide-y divide-line">
          {items.length === 0 ? (
            <p className="p-8 text-sm text-center text-muted">No projects yet.</p>
          ) : (
            items.map((p) => (
              <div key={p.id} className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  {p.coverImage && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.coverImage}
                      alt={p.name}
                      className="w-14 h-10 rounded-lg object-cover bg-surface-muted shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-ink truncate">{p.name}</p>
                    <p className="text-xs text-muted truncate">{p.technologies.join(', ')}</p>
                  </div>
                </div>
                <GlassButtonGroup
                  aria-label={`Actions for ${p.name}`}
                  size="sm"
                  material="tinted"
                  className="bg-surface-muted text-ink border border-line"
                >
                  <GlassButtonGroupItem onClick={() => startEdit(p)}>
                    <Pencil /> Edit
                  </GlassButtonGroupItem>
                  <GlassButtonGroupItem
                    onClick={() => void handleDelete(p)}
                    aria-label={`Delete ${p.name}`}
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
          <GlassDialogTitle>Delete this project?</GlassDialogTitle>
          <GlassDialogDescription>
            {targetProject
              ? `“${targetProject.name}” will be permanently removed from the showcase.`
              : 'This project will be permanently removed.'}
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose variant="solid" value="confirm">
              Delete Project
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </AdminShell>
  );
}
