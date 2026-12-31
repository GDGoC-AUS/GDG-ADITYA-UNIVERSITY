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

interface Member {
  id: string;
  name: string;
  role: string;
  teamGroup: string;
  bio: string | null;
  photoUrl: string | null;
  githubUrl: string | null;
  linkedinUrl: string | null;
  twitterUrl: string | null;
  websiteUrl: string | null;
}

const GROUP_OPTIONS = [
  { value: 'FACULTY', label: 'Faculty' },
  { value: 'ORGANIZERS', label: 'Organizers' },
  { value: 'TECHNICAL', label: 'Technical' },
  { value: 'DESIGN', label: 'Design' },
  { value: 'EVENTS', label: 'Events' },
  { value: 'COMMUNITY', label: 'Community' }
];

export default function AdminTeamPage() {
  const confirmRemove = useMemo(() => createConfirm(), []);
  const [targetMember, setTargetMember] = useState<Member | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [teamGroup, setTeamGroup] = useState('ORGANIZERS');
  const [bio, setBio] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const data = await apiRequest<Member[]>('/team-members/admin');
    setMembers(data);
  };

  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setRole('');
    setTeamGroup('ORGANIZERS');
    setBio('');
    setPhotoUrl('');
    setGithubUrl('');
    setLinkedinUrl('');
  };

  const startEdit = (m: Member) => {
    setEditingId(m.id);
    setName(m.name);
    setRole(m.role);
    setTeamGroup(m.teamGroup);
    setBio(m.bio || '');
    setPhotoUrl(m.photoUrl || '');
    setGithubUrl(m.githubUrl || '');
    setLinkedinUrl(m.linkedinUrl || '');
    setError(null);
  };

  const saveMember = async () => {
    setError(null);
    if (!name.trim() || !role.trim()) {
      throw new Error('Full name and role title are required.');
    }
    const payload = {
      name: name.trim(),
      role: role.trim(),
      teamGroup,
      bio: bio.trim() || undefined,
      photoUrl: photoUrl || '',
      githubUrl: githubUrl.trim() || '',
      linkedinUrl: linkedinUrl.trim() || ''
    };
    if (editingId) {
      await apiRequest(`/team-members/${editingId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload)
      });
      toast.success('Team member updated', { description: name.trim() });
    } else {
      await apiRequest('/team-members', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      toast.success('Team member added', { description: name.trim() });
    }
    resetForm();
    await load();
  };

  const handleDelete = async (m: Member) => {
    setTargetMember(m);
    const agreed = await confirmRemove();
    if (!agreed) return;
    try {
      await apiRequest(`/team-members/${m.id}`, { method: 'DELETE' });
      if (editingId === m.id) resetForm();
      toast.info('Team member removed', { description: m.name });
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Delete failed';
      setError(msg);
      toast.error('Remove failed', { description: msg });
    }
  };

  return (
    <AdminShell
      title="Team Members"
      subtitle="Add, edit, and upload profile photos directly to Supabase Storage"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={(e) => {
            e.preventDefault();
          }}
          className="lg:col-span-5 rounded-2xl bg-surface border border-line p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-ink">
              {editingId ? 'Edit Team Member' : 'Add Team Member'}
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

          <Field name="memberName" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Full Name</FieldLabel>
            <GlassInput
              required
              size="md"
              clearable={false}
              material="tinted"
              value={name}
              onValueChange={setName}
              placeholder="Full name"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>

          <Field name="memberRole" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Role Title</FieldLabel>
            <GlassInput
              required
              size="md"
              clearable={false}
              material="tinted"
              value={role}
              onValueChange={setRole}
              placeholder="e.g. Technical Lead"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>

          <GlassSelect
            label="Team Group"
            options={GROUP_OPTIONS}
            value={teamGroup}
            onValueChange={(next) => {
              if (next) setTeamGroup(next);
            }}
            className="w-full [&_label]:text-xs [&_label]:font-semibold [&_label]:text-ink"
          />

          <Field name="memberBio" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Short Bio</FieldLabel>
            <textarea
              rows={2}
              placeholder="Short bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-2xl border border-line bg-surface-muted/80 dark:bg-[#1a1f2c] px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40"
            />
          </Field>

          <ImageUploader
            label="Profile Photo"
            folder="team"
            value={photoUrl}
            onChange={(url) => setPhotoUrl(url)}
            aspectClass="aspect-square max-h-56"
          />

          <Field name="github" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">GitHub URL</FieldLabel>
            <GlassInput
              size="md"
              clearable={false}
              material="tinted"
              value={githubUrl}
              onValueChange={setGithubUrl}
              placeholder="https://github.com/username (optional)"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>

          <Field name="linkedin" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">LinkedIn URL</FieldLabel>
            <GlassInput
              size="md"
              clearable={false}
              material="tinted"
              value={linkedinUrl}
              onValueChange={setLinkedinUrl}
              placeholder="https://linkedin.com/in/username (optional)"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>

          <div className="pt-2 flex justify-end">
            <GlassActionButton
              type="submit"
              size="lg"
              material="tinted"
              className="bg-[#1a73e8] text-white"
              pendingLabel="Saving"
              successLabel={editingId ? 'Updated' : 'Added'}
              errorLabel="Try Again"
              resetAfter={1800}
              onAction={saveMember}
              onActionError={(err) => {
                const msg = err instanceof Error ? err.message : 'Failed to save team member';
                setError(msg);
                toast.error('Save failed', { description: msg });
              }}
            >
              {editingId ? 'Save Changes' : 'Add Member'}
            </GlassActionButton>
          </div>
        </form>

        <div className="lg:col-span-7 rounded-2xl bg-surface border border-line divide-y divide-line">
          {members.length === 0 ? (
            <p className="p-8 text-sm text-center text-muted">No team members added yet.</p>
          ) : (
            members.map((m) => (
              <div key={m.id} className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  {m.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={m.photoUrl}
                      alt={m.name}
                      className="w-11 h-11 rounded-full object-cover bg-surface-muted shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-[#E8F0FE] text-[#1967d2] dark:bg-[#1a2944] dark:text-[#8AB4F8] font-bold flex items-center justify-center shrink-0">
                      {m.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-ink truncate">{m.name}</p>
                    <p className="text-xs text-muted truncate">
                      {m.role} ·{' '}
                      <span className="font-medium text-[#1967d2] dark:text-[#8AB4F8]">
                        {m.teamGroup}
                      </span>
                    </p>
                  </div>
                </div>
                <GlassButtonGroup
                  aria-label={`Actions for ${m.name}`}
                  size="sm"
                  material="tinted"
                  className="bg-surface-muted text-ink border border-line"
                >
                  <GlassButtonGroupItem onClick={() => startEdit(m)}>
                    <Pencil /> Edit
                  </GlassButtonGroupItem>
                  <GlassButtonGroupItem
                    onClick={() => void handleDelete(m)}
                    aria-label={`Remove ${m.name}`}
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

      <GlassDialog alert controller={confirmRemove.controller}>
        <GlassDialogContent>
          <GlassDialogTitle>Remove this team member?</GlassDialogTitle>
          <GlassDialogDescription>
            {targetMember
              ? `“${targetMember.name}” will be removed from the public team directory.`
              : 'This member will be removed from the team directory.'}
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose variant="solid" value="confirm">
              Remove Member
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </AdminShell>
  );
}
