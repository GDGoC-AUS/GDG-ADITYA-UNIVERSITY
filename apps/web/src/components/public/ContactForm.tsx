'use client';

import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2 } from 'lucide-react';

export function ContactForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // Honeypot spam trap
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Please enter your name (at least 2 characters).');
      return;
    }
    if (!email.trim().includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (subject.trim().length < 3) {
      setError('Please enter a subject.');
      return;
    }
    if (message.trim().length < 10) {
      setError('Please enter a message (at least 10 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          subject: subject.trim(),
          message: message.trim(),
          website
        })
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = Array.isArray(body.message) ? body.message.join(', ') : body.message;
        throw new Error(msg || 'Could not send your message.');
      }
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="rounded-2xl bg-[#E6F4EA] border border-[#34A853]/40 dark:bg-[#16291d] dark:border-[#34A853]/50 p-8 text-center space-y-4">
        <CheckCircle2 className="w-10 h-10 text-[#34A853] mx-auto" />
        <h2 className="text-xl font-bold text-ink">Message received!</h2>
        <p className="text-sm text-muted max-w-md mx-auto">
          Thank you for reaching out to GDG on Campus Aditya University. Our team will review your
          message soon.
        </p>
        <div className="pt-1">
          <button
            type="button"
            className="h-10 px-5 rounded-xl bg-surface text-ink border border-line hover:border-ink/40 text-sm font-semibold transition-colors cursor-pointer"
            onClick={() => {
              setName('');
              setEmail('');
              setSubject('');
              setMessage('');
              setSubmitted(false);
            }}
          >
            Send Another Message
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#FCE8E6] border border-[#EA4335]/40 dark:bg-[#3a1a1a] dark:border-[#EA4335]/50 px-4 py-3 text-sm text-[#c5221f] dark:text-[#F28B82]"
        >
          {error}
        </div>
      )}

      {/* Hidden honeypot input for automated spam protection */}
      <input
        type="text"
        name="website"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
        aria-hidden="true"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-ink">Your Name</span>
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Jane Doe"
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
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-ink">Subject</span>
        <input
          type="text"
          required
          minLength={3}
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Speaker proposal, project showcase, collaboration..."
          className="w-full h-11 px-4 rounded-xl bg-surface-muted border border-line text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-[#4285F4] focus:border-[#4285F4]"
        />
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-ink">Message</span>
        <textarea
          id="c-message"
          required
          minLength={10}
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Share details about your inquiry..."
          className="w-full rounded-xl border border-line bg-surface-muted px-4 py-3 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-[#4285F4] focus:border-[#4285F4]"
        />
      </label>

      <div className="pt-1">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center gap-2 h-12 px-7 rounded-xl bg-[#4285F4] hover:bg-[#1a73e8] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Sending…
            </>
          ) : (
            <>
              Send Message <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </form>
  );
}
