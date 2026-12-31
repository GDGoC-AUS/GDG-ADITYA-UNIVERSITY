'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Trash2 } from 'lucide-react';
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
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { toast } from '@/components/liquid-glass/glass-toast';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiRequest } from '@/lib/admin-api';

interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: 'SUPER_ADMIN' | 'ORGANIZER' | 'EDITOR';
  lastLoginAt: string | null;
}

const ROLE_OPTIONS = [
  { value: 'ORGANIZER', label: 'ORGANIZER — Events & Registrations' },
  { value: 'EDITOR', label: 'EDITOR — Content & Team' },
  { value: 'SUPER_ADMIN', label: 'SUPER_ADMIN — Full Access' }
];

export default function AdminUsersPage() {
  const confirmDeactivate = useMemo(() => createConfirm(), []);
  const [targetUser, setTargetUser] = useState<AdminUserRow | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'SUPER_ADMIN' | 'ORGANIZER' | 'EDITOR'>('ORGANIZER');
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setUsers(await apiRequest<AdminUserRow[]>('/admin-users'));
  };

  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);

  const createAccount = async () => {
    setError(null);
    if (
      name.trim().length < 2 ||
      !email.trim() ||
      ((!editingId || password) && password.length < 8)
    ) {
      throw new Error('Provide name, email, and a password of at least 8 characters.');
    }
    await apiRequest(editingId ? `/admin-users/${editingId}` : '/admin-users', {
      method: editingId ? 'PATCH' : 'POST',
      body: JSON.stringify(
        editingId
          ? { name: name.trim(), role, ...(password ? { password } : {}) }
          : { name: name.trim(), email: email.trim(), password, role }
      )
    });
    toast.success(editingId ? 'Account updated' : 'Account created', { description: email.trim() });
    setEditingId(null);
    setName('');
    setEmail('');
    setPassword('');
    await load();
  };

  const handleDeactivate = async (u: AdminUserRow) => {
    setTargetUser(u);
    const agreed = await confirmDeactivate();
    if (!agreed) return;
    try {
      await apiRequest(`/admin-users/${u.id}`, { method: 'DELETE' });
      toast.info('Account deactivated', { description: u.email });
      await load();
    } catch (err) {
      toast.error('Failed to deactivate', {
        description: err instanceof Error ? err.message : 'Unable to deactivate account'
      });
    }
  };

  return (
    <AdminShell title="Admin Users" subtitle="SUPER_ADMIN access control & role assignments">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={(e) => {
            e.preventDefault();
          }}
          className="lg:col-span-5 rounded-2xl bg-surface border border-line p-6 space-y-4"
        >
          <h2 className="font-bold text-ink">
            {editingId ? 'Edit Administrator / Editor' : 'Invite Administrator / Editor'}
          </h2>
          {editingId && (
            <GlassButton
              onClick={() => {
                setEditingId(null);
                setName('');
                setEmail('');
                setPassword('');
                setRole('ORGANIZER');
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
          <Field name="adminName" className="flex flex-col gap-1.5">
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
          <Field name="adminEmail" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Email</FieldLabel>
            <GlassInput
              required
              type="email"
              disabled={!!editingId}
              size="md"
              clearable={false}
              material="tinted"
              value={email}
              onValueChange={setEmail}
              placeholder="member@adityauniversity.in"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>
          <Field name="adminPass" className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-semibold text-ink">Password</FieldLabel>
            <GlassInput
              required={!editingId}
              type="password"
              minLength={8}
              size="md"
              clearable={false}
              material="tinted"
              value={password}
              onValueChange={setPassword}
              placeholder="Min 8 characters"
              className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
            />
          </Field>
          <GlassSelect
            label="Role"
            options={ROLE_OPTIONS}
            value={role}
            onValueChange={(next) => {
              if (next) setRole(next as AdminUserRow['role']);
            }}
            className="w-full [&_label]:text-xs [&_label]:font-semibold [&_label]:text-ink"
          />
          <div className="pt-2 flex justify-end">
            <GlassActionButton
              type="submit"
              size="lg"
              material="tinted"
              className="bg-[#1a73e8] text-white"
              pendingLabel="Saving"
              successLabel="Saved"
              errorLabel="Try Again"
              resetAfter={1800}
              onAction={createAccount}
              onActionError={(err) => {
                const msg = err instanceof Error ? err.message : 'Failed to create user';
                setError(msg);
                toast.error('Create failed', { description: msg });
              }}
            >
              {editingId ? 'Save Changes' : 'Create Account'}
            </GlassActionButton>
          </div>
        </form>

        <div className="lg:col-span-7 rounded-2xl bg-surface border border-line divide-y divide-line">
          {users.length === 0 ? (
            <p className="p-8 text-sm text-center text-muted">No admin accounts loaded.</p>
          ) : (
            users.map((u) => (
              <div key={u.id} className="p-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-ink truncate">{u.name}</p>
                  <p className="text-xs text-muted truncate">
                    {u.email} ·{' '}
                    <span className="font-semibold text-[#1967d2] dark:text-[#8AB4F8]">
                      {u.role}
                    </span>
                  </p>
                </div>
                <GlassButton
                  onClick={() => {
                    setEditingId(u.id);
                    setName(u.name);
                    setEmail(u.email);
                    setRole(u.role);
                    setPassword('');
                    setError(null);
                  }}
                >
                  Edit
                </GlassButton>
                <GlassButton
                  size="sm"
                  material="tinted"
                  onClick={() => void handleDeactivate(u)}
                  className="w-8 !px-0 bg-[#FCE8E6] text-[#c5221f] dark:bg-[#3a1818] dark:text-[#F28B82] shrink-0"
                  aria-label={`Deactivate ${u.email}`}
                >
                  <Trash2 />
                </GlassButton>
              </div>
            ))
          )}
        </div>
      </div>

      <GlassDialog alert controller={confirmDeactivate.controller}>
        <GlassDialogContent>
          <GlassDialogTitle>Deactivate this account?</GlassDialogTitle>
          <GlassDialogDescription>
            {targetUser
              ? `${targetUser.email} will no longer be able to sign in to the Admin Dashboard.`
              : 'This administrator will lose dashboard access.'}
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose variant="solid" value="confirm">
              Deactivate
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </AdminShell>
  );
}
