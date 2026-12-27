'use client';

import React, { useState } from 'react';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { CheckCircle2 } from 'lucide-react';
import { GlassActionButton, GlassButton } from '@/components/liquid-glass';
import { GlassInput, GlassInputError } from '@/components/liquid-glass/glass-input';
import { toast } from '@/components/liquid-glass/glass-toast';

export function ContactForm() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // Honeypot spam trap
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const sendMessage = async () => {
    setError(null);
    if (name.trim().length < 2) throw new Error('Please enter your name (at least 2 characters).');
    if (!email.trim().includes('@')) throw new Error('Please enter a valid email address.');
    if (subject.trim().length < 3) throw new Error('Please enter a subject.');
    if (message.trim().length < 10) {
      throw new Error('Please enter a message (at least 10 characters).');
    }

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
    toast.success('Message sent', {
      description: 'Our chapter team will review your note soon.'
    });
  };

  if (submitted) {
    return (
      <div className="rounded-2xl bg-[#E6F4EA]/70 border border-[#ceead6] dark:bg-[#142b1d] dark:border-[#245234] p-8 text-center space-y-4">
        <CheckCircle2 className="w-10 h-10 text-[#34A853] mx-auto" />
        <h2 className="text-xl font-bold text-ink">Message received!</h2>
        <p className="text-sm text-muted max-w-md mx-auto">
          Thank you for reaching out to GDG on Campus Aditya University. Our team will review your
          message soon.
        </p>
        <div className="pt-1">
          <GlassButton
            size="md"
            material="tinted"
            className="bg-surface text-ink border border-line dark:bg-surface-elevated"
            onClick={() => {
              setName('');
              setEmail('');
              setSubject('');
              setMessage('');
              setSubmitted(false);
            }}
          >
            Send Another Message
          </GlassButton>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
      }}
      className="space-y-5"
    >
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#FCE8E6] border border-[#f5c2c0] dark:bg-[#3a1818] dark:border-[#6e2a2a] px-4 py-3 text-sm text-[#c5221f] dark:text-[#F28B82]"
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
        <Field name="name" className="flex flex-col gap-1.5">
          <FieldLabel className="text-xs font-semibold text-ink">Your Name</FieldLabel>
          <GlassInput
            type="text"
            required
            minLength={2}
            size="md"
            clearable={false}
            material="tinted"
            value={name}
            onValueChange={setName}
            placeholder="Jane Doe"
            className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
          />
          <GlassInputError match="valueMissing">Enter your name.</GlassInputError>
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
      </div>

      <Field name="subject" className="flex flex-col gap-1.5">
        <FieldLabel className="text-xs font-semibold text-ink">Subject</FieldLabel>
        <GlassInput
          type="text"
          required
          minLength={3}
          size="md"
          clearable={false}
          material="tinted"
          value={subject}
          onValueChange={setSubject}
          placeholder="Speaker proposal, project showcase, collaboration..."
          className="w-full bg-surface-muted/80 dark:bg-[#1a1f2c] text-ink border border-line"
        />
        <GlassInputError match="valueMissing">Enter a subject.</GlassInputError>
      </Field>

      <Field name="message" className="flex flex-col gap-1.5">
        <FieldLabel className="text-xs font-semibold text-ink">Message</FieldLabel>
        <textarea
          id="c-message"
          required
          minLength={10}
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Share details about your inquiry..."
          className="w-full rounded-2xl border border-line bg-surface-muted/80 dark:bg-[#1a1f2c] px-4 py-3 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-[#4285F4]/40 focus:border-[#4285F4]"
        />
      </Field>

      <div className="pt-1">
        <GlassActionButton
          type="button"
          size="lg"
          material="tinted"
          className="bg-[#1a73e8] text-white shadow-[0_6px_18px_rgba(26,115,232,0.28)]"
          pendingLabel="Sending"
          successLabel="Sent"
          errorLabel="Try Again"
          resetAfter={2000}
          onAction={sendMessage}
          onActionError={(err) => {
            const msg = err instanceof Error ? err.message : 'Something went wrong.';
            setError(msg);
            toast.error('Could not send message', { description: msg });
          }}
        >
          Send Message
        </GlassActionButton>
      </div>
    </form>
  );
}
