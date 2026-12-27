'use client';

import React, { useState } from 'react';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';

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
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
  'Postgraduate',
  'Faculty'
];

export function GuestRegistrationForm({
  eventId,
  eventTitle,
  isOpen,
  isFull,
  waitlistEnabled,
  closedReason
}: Props) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('');
  const [academicYear, setAcademicYear] = useState('3rd Year');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    registrationNumber: string;
    status: string;
    cancellationToken: string;
    email: string;
  } | null>(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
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

    const handleConfirmCancel = async () => {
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
        setShowCancelConfirm(false);
        setCancelled(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Cancellation failed');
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
          <span className="font-mono text-[11px] font-semibold text-muted uppercase tracking-wider">
            Registration ID
          </span>
          <span className="font-mono font-bold text-ink truncate">
            {confirmation.registrationNumber}
          </span>
        </div>

        {!showCancelConfirm ? (
          <button
            type="button"
            onClick={() => setShowCancelConfirm(true)}
            className="h-9 px-4 rounded-xl bg-[#FCE8E6] border border-[#EA4335]/30 text-[#c5221f] dark:bg-[#3a1a1a] dark:text-[#F28B82] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
          >
            Cancel Registration
          </button>
        ) : (
          <div className="rounded-xl bg-surface border border-[#EA4335]/40 p-4 space-y-3">
            <p className="text-xs font-semibold text-ink">Release your seat for {eventTitle}?</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={cancelling}
                onClick={() => setShowCancelConfirm(false)}
                className="h-9 px-3.5 rounded-lg bg-surface-muted border border-line text-ink text-xs font-semibold cursor-pointer"
              >
                Keep Seat
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={() => void handleConfirmCancel()}
                className="h-9 px-3.5 rounded-lg bg-[#EA4335] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                {cancelling ? 'Cancelling…' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        )}

        {error && <p className="text-xs text-[#EA4335] dark:text-[#F28B82]">{error}</p>}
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.trim().includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (department.trim().length < 1) {
      setError('Please enter your department.');
      return;
    }

    setSubmitting(true);
    try {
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete registration');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#FCE8E6] border border-[#EA4335]/40 dark:bg-[#3a1a1a] dark:border-[#EA4335]/50 px-4 py-3 text-sm text-[#c5221f] dark:text-[#F28B82]"
        >
          {error}
        </div>
      )}

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-ink">Full Name</span>
        <input
          type="text"
          required
          minLength={2}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Your full name"
          className="w-full h-11 px-4 rounded-xl bg-surface-muted border border-line text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-[#4285F4] focus:border-[#4285F4]"
        />
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-ink">Email Address</span>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@adityauniversity.in"
          className="w-full h-11 px-4 rounded-xl bg-surface-muted border border-line text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-[#4285F4] focus:border-[#4285F4]"
        />
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-ink">Department</span>
        <input
          type="text"
          required
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          placeholder="e.g., CSE, IT, ECE, AI&ML"
          className="w-full h-11 px-4 rounded-xl bg-surface-muted border border-line text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-[#4285F4] focus:border-[#4285F4]"
        />
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-ink">Academic Year</span>
        <select
          value={academicYear}
          onChange={(e) => setAcademicYear(e.target.value)}
          className="w-full h-11 px-3.5 rounded-xl bg-surface-muted border border-line text-sm text-ink focus:outline-none focus:ring-2 focus:ring-[#4285F4] focus:border-[#4285F4]"
        >
          {ACADEMIC_YEAR_OPTIONS.map((yr) => (
            <option key={yr} value={yr}>
              {yr}
            </option>
          ))}
        </select>
      </label>

      <div className="pt-2 space-y-2.5">
        <button
          type="submit"
          disabled={submitting}
          className="w-full h-12 rounded-xl bg-[#4285F4] hover:bg-[#1a73e8] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              {isFull && waitlistEnabled ? 'Joining Waitlist…' : 'Registering…'}
            </>
          ) : isFull && waitlistEnabled ? (
            'Join Free Waitlist'
          ) : (
            'Register for Free'
          )}
        </button>

        <p className="text-[11px] text-center text-muted font-mono">
          Free student event · No account required
        </p>
      </div>
    </form>
  );
}
