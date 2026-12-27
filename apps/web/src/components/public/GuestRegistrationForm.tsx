'use client';

import React, { useMemo, useState } from 'react';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { CheckCircle2, XCircle } from 'lucide-react';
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
import { GlassInput, GlassInputError } from '@/components/liquid-glass/glass-input';
import { GlassSelect } from '@/components/liquid-glass/glass-select';
import { toast } from '@/components/liquid-glass/glass-toast';

interface Props {
  eventId: string;
  eventTitle: string;
  eventSlug: string;
  isOpen: boolean;
  isFull: boolean;
  waitlistEnabled: boolean;
  closedReason?: string;
}

const ACADEMIC_YEAR_OPTIONS = [
  { value: '1st Year', label: '1st Year' },
  { value: '2nd Year', label: '2nd Year' },
  { value: '3rd Year', label: '3rd Year' },
  { value: '4th Year', label: '4th Year' },
  { value: 'Postgraduate', label: 'Postgraduate' },
  { value: 'Faculty', label: 'Faculty' }
];

export function GuestRegistrationForm({
  eventId,
  eventTitle,
  isOpen,
  isFull,
  waitlistEnabled,
  closedReason
}: Props) {
  const confirmCancel = useMemo(() => createConfirm(), []);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('');
  const [academicYear, setAcademicYear] = useState('3rd Year');
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    registrationNumber: string;
    status: string;
    cancellationToken: string;
    email: string;
  } | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelled, setCancelled] = useState(false);

  if (cancelled) {
    return (
      <div className="rounded-2xl bg-surface-muted border border-line p-6 text-center space-y-2">
        <XCircle className="w-8 h-8 text-muted mx-auto" />
        <h3 className="font-bold text-ink">Registration cancelled</h3>
        <p className="text-sm text-muted">Your spot has been released.</p>
      </div>
    );
  }

  if (confirmation) {
    const isWaitlisted = confirmation.status === 'WAITLISTED';

    const handleCancelClick = async () => {
      const agreed = await confirmCancel();
      if (!agreed) return;
      setCancelling(true);
      setError(null);
      try {
        const res = await fetch('/api/v1/registrations/public/cancel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            registrationNumber: confirmation.registrationNumber,
            token: confirmation.cancellationToken
          })
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.message || 'Could not cancel registration');
        }
        setCancelled(true);
        toast.info('Registration cancelled', {
          description: 'Your spot has been released.'
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Cancellation failed';
        setError(msg);
        toast.error('Cancellation failed', { description: msg });
      } finally {
        setCancelling(false);
      }
    };

    return (
      <div className="rounded-2xl bg-surface-muted border border-line p-6 space-y-4">
        <div className="flex items-start gap-3">
          <CheckCircle2
            className={`w-6 h-6 shrink-0 mt-0.5 ${isWaitlisted ? 'text-[#FBBC04]' : 'text-[#34A853]'}`}
          />
          <div>
            <h3 className="font-bold text-ink">
              {isWaitlisted ? 'Added to Waitlist' : 'Registration Confirmed!'}
            </h3>
            <p className="text-sm text-muted mt-1">
              {isWaitlisted
                ? `We saved your spot on the waitlist for ${eventTitle}.`
                : `Your free seat for ${eventTitle} is reserved. Confirmation details were sent to ${confirmation.email}.`}
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-surface border border-line p-4 flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-muted uppercase tracking-wider">
            Registration ID
          </span>
          <span className="font-mono font-bold text-ink truncate">
            {confirmation.registrationNumber}
          </span>
        </div>

        <GlassButton
          size="sm"
          material="tinted"
          disabled={cancelling}
          onClick={() => void handleCancelClick()}
          className="bg-[#FCE8E6] text-[#c5221f] dark:bg-[#3a1818] dark:text-[#F28B82]"
        >
          {cancelling ? 'Cancelling…' : 'Cancel Registration'}
        </GlassButton>

        {error && <p className="text-xs text-[#EA4335] dark:text-[#F28B82]">{error}</p>}

        <GlassDialog alert controller={confirmCancel.controller}>
          <GlassDialogContent>
            <GlassDialogTitle>Cancel this registration?</GlassDialogTitle>
            <GlassDialogDescription>
              Your seat for {eventTitle} will be released immediately.
            </GlassDialogDescription>
            <GlassDialogFooter>
              <GlassDialogClose>Keep Seat</GlassDialogClose>
              <GlassDialogClose variant="solid" value="confirm">
                Cancel Seat
              </GlassDialogClose>
            </GlassDialogFooter>
          </GlassDialogContent>
        </GlassDialog>
      </div>
    );
  }

  if (!isOpen || (isFull && !waitlistEnabled)) {
    return (
      <div className="rounded-2xl bg-surface-muted border border-line p-6 text-center space-y-1.5">
        <p className="font-semibold text-ink">
          {closedReason || (isFull ? 'Event is at full capacity' : 'Registration closed')}
        </p>
        <p className="text-xs text-muted">
          Check back for future GDG on Campus Aditya University sessions.
        </p>
      </div>
    );
  }

  const submitRegistration = async () => {
    setError(null);
    if (fullName.trim().length < 2) {
      throw new Error('Please enter your full name.');
    }
    if (!email.trim().includes('@')) {
      throw new Error('Please enter a valid email address.');
    }
    if (department.trim().length < 1) {
      throw new Error('Please enter your department.');
    }

    const res = await fetch('/api/v1/registrations/public', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId,
        fullName: fullName.trim(),
        email: email.trim(),
        department: department.trim(),
        academicYear
      })
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = Array.isArray(body.message) ? body.message.join(', ') : body.message;
      throw new Error(msg || 'Registration failed. Please check your details.');
    }
    setConfirmation({
      registrationNumber: body.registrationNumber,
      status: body.status,
      cancellationToken: body.cancellationToken,
      email: body.email
    });
    toast.success(
      body.status === 'WAITLISTED' ? 'Added to waitlist' : 'Registration confirmed',
      { description: `ID: ${body.registrationNumber}` }
    );
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
      }}
      className="space-y-4"
    >
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#FCE8E6] border border-[#f5c2c0] dark:bg-[#3a1818] dark:border-[#6e2a2a] px-4 py-3 text-sm text-[#c5221f] dark:text-[#F28B82]"
        >
          {error}
        </div>
      )}

      <Field name="fullName" className="flex flex-col gap-1.5">
        <FieldLabel className="text-xs font-semibold text-ink">Full Name</FieldLabel>
        <GlassInput
          type="text"
          required
          minLength={2}
          size="md"
          clearable={false}
          material="tinted"
          value={fullName}
          onValueChange={setFullName}
          placeholder="Your full name"
          className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
        />
        <GlassInputError match="valueMissing">Enter your full name.</GlassInputError>
      </Field>

      <Field name="email" className="flex flex-col gap-1.5">
        <FieldLabel className="text-xs font-semibold text-ink">Email Address</FieldLabel>
        <GlassInput
          type="email"
          required
          size="md"
          clearable={false}
          material="tinted"
          value={email}
          onValueChange={setEmail}
          placeholder="you@adityauniversity.in"
          className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
        />
        <GlassInputError match="valueMissing">Enter your email address.</GlassInputError>
        <GlassInputError match="typeMismatch">Enter a valid email address.</GlassInputError>
      </Field>

      <Field name="department" className="flex flex-col gap-1.5">
        <FieldLabel className="text-xs font-semibold text-ink">Department</FieldLabel>
        <GlassInput
          type="text"
          required
          size="md"
          clearable={false}
          material="tinted"
          value={department}
          onValueChange={setDepartment}
          placeholder="e.g., CSE, IT, ECE, AI&ML"
          className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
        />
        <GlassInputError match="valueMissing">Enter your department.</GlassInputError>
      </Field>

      <div className="pt-0.5">
        <GlassSelect
          label="Academic Year"
          options={ACADEMIC_YEAR_OPTIONS}
          value={academicYear}
          onValueChange={(next) => {
            if (next) setAcademicYear(next);
          }}
          className="w-full [&_label]:text-xs [&_label]:font-semibold [&_label]:text-ink"
        />
      </div>

      <div className="pt-2 flex flex-col items-center gap-2.5">
        <GlassActionButton
          type="button"
          size="lg"
          material="tinted"
          className="bg-[#1a73e8] text-white shadow-[0_6px_18px_rgba(26,115,232,0.28)]"
          pendingLabel={isFull && waitlistEnabled ? 'Joining Waitlist' : 'Registering'}
          successLabel={isFull && waitlistEnabled ? 'Waitlisted' : 'Registered'}
          errorLabel="Try Again"
          onAction={submitRegistration}
          onActionError={(err) => {
            const msg = err instanceof Error ? err.message : 'Could not complete registration';
            setError(msg);
            toast.error('Registration failed', { description: msg });
          }}
        >
          {isFull && waitlistEnabled ? 'Join Free Waitlist' : 'Register for Free'}
        </GlassActionButton>

        <p className="text-[11px] text-center text-muted">
          Free student event · No account required
        </p>
      </div>
    </form>
  );
}
