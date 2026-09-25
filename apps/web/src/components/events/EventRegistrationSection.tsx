'use client';

import { FormEvent, useEffect, useState } from 'react';
import {
  createRegistration,
  cancelRegistration,
  fetchRegistrationForm,
  getSessionToken,
  RegistrationField,
  uploadRegistrationFile,
  fetchMyTeams,
  createPaymentOrder,
  verifyPayment
} from '@/lib/api';

type Value = string | boolean;

export default function EventRegistrationSection({
  event,
  isRegistrationOpen,
  isFull
}: {
  event: {
    id: string;
    fee?: number | string | null;
    registrationOpenAt?: string | null;
    registrationCloseAt?: string | null;
  };
  isRegistrationOpen: boolean;
  isFull: boolean;
}) {
  const [fields, setFields] = useState<RegistrationField[]>([]);
  const [values, setValues] = useState<Record<string, Value>>({});
  const [files, setFiles] = useState<Record<string, File>>({});
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [paying, setPaying] = useState(false);
  const [message, setMessage] = useState('');
  const [teams, setTeams] = useState<
    { id: string; team: { id: string; eventId?: string; name: string; event?: { id: string } } }[]
  >([]);
  const [teamId, setTeamId] = useState('');
  const [completed, setCompleted] = useState(false);
  const [pendingPaymentReg, setPendingPaymentReg] = useState<{
    id: string;
    registrationNumber: string;
  } | null>(null);
  const [existingReg, setExistingReg] = useState<{
    id: string;
    registrationNumber: string;
    status: string;
  } | null>(null);

  useEffect(() => {
    const token = getSessionToken();
    if (token) {
      import('@/lib/api').then(({ fetchMyRegistrations }) => {
        fetchMyRegistrations(token)
          .then((regs: unknown) => {
            const list = (regs as any[]) || [];
            const match = list.find((r) => r.eventId === event.id || r.event?.id === event.id);
            if (match && match.status !== 'CANCELLED') {
              setExistingReg({
                id: match.id,
                registrationNumber: match.registrationNumber,
                status: match.status
              });
            }
          })
          .catch(() => undefined);
      });
    }
  }, [event.id]);

  async function openForm() {
    setMessage('');
    try {
      const form = await fetchRegistrationForm(event.id);
      setFields(form?.fields ?? []);
      const memberships = await fetchMyTeams(getSessionToken()).catch(() => []);
      setTeams(
        (
          memberships as {
            id: string;
            team: { id: string; name: string; eventId?: string; event?: { id: string } };
          }[]
        ).filter(
          (membership) =>
            membership.team.event?.id === event.id || membership.team.eventId === event.id
        )
      );
      setOpen(true);
    } catch (error) {
      setMessage((error as Error).message);
    }
  }

  function isSafePattern(pattern: string): boolean {
    if (typeof pattern !== 'string' || pattern.length === 0 || pattern.length > 200) return false;
    if (/(\([^)]*[+*][^)]*\))[+*]/.test(pattern)) return false;
    const quantifierCount = (pattern.match(/[+*{]/g) || []).length;
    if (quantifierCount > 10) return false;
    try {
      void new RegExp(pattern);
    } catch {
      return false;
    }
    return true;
  }

  function validate(): string | null {
    for (const field of fields) {
      const value = values[field.id];
      if (
        field.isRequired &&
        (field.fieldType === 'FILE_UPLOAD' ? !files[field.id] : value === undefined || value === '')
      )
        return `${field.label} is required`;
      if (typeof value === 'string' && value) {
        const rules = field.validationRules;
        if (
          field.fieldType === 'NUMBER' &&
          (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim()) ||
            !Number.isFinite(Number(value)))
        )
          return `${field.label} must be a number`;
        if (rules?.min !== undefined) {
          const below =
            field.fieldType === 'NUMBER' ? Number(value) < rules.min : value.length < rules.min;
          if (below) return `${field.label} is below the minimum`;
        }
        if (rules?.max !== undefined) {
          const above =
            field.fieldType === 'NUMBER' ? Number(value) > rules.max : value.length > rules.max;
          if (above) return `${field.label} exceeds the maximum`;
        }
        if (rules?.pattern) {
          if (!isSafePattern(rules.pattern)) return `${field.label} has an invalid format`;
          if (value.length > 2000) return `${field.label} is too long`;
          try {
            if (!new RegExp(rules.pattern).test(value.slice(0, 2000)))
              return `${field.label} has an invalid format`;
          } catch {
            return `${field.label} has an invalid format`;
          }
        }
      }
    }
    return null;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const issue = validate();
    if (issue) {
      setMessage(issue);
      return;
    }
    setLoading(true);
    setMessage('');
    let registrationId: string | undefined;
    let token = '';
    try {
      token = getSessionToken();
      if (!token) throw new Error('Please sign in to register');
      const registration = await createRegistration(
        {
          eventId: event.id,
          ...(teamId ? { teamId } : {}),
          answers: fields
            .filter((field) => field.fieldType !== 'FILE_UPLOAD')
            .map((field) => ({
              fieldId: field.id,
              value:
                values[field.id] === true
                  ? 'true'
                  : values[field.id] === false
                    ? 'false'
                    : String(values[field.id] ?? '')
            }))
        },
        token
      );
      registrationId = (registration as { id: string }).id;
      await Promise.all(
        Object.entries(files).map(([fieldId, file]) =>
          uploadRegistrationFile((registration as { id: string }).id, fieldId, file, token)
        )
      );
      if (Number(event.fee) > 0) {
        setPendingPaymentReg({
          id: (registration as { id: string }).id,
          registrationNumber: (registration as { registrationNumber: string }).registrationNumber
        });
        setMessage(
          `Registration created (${(registration as { registrationNumber: string }).registrationNumber}). Please complete payment of ₹${event.fee} to receive your ticket.`
        );
      } else {
        setMessage(
          `Registration confirmed. Your number is ${(registration as { registrationNumber: string }).registrationNumber}.`
        );
        setCompleted(true);
      }
    } catch (error) {
      if (registrationId && token) {
        await cancelRegistration(registrationId, token).catch(() => undefined);
        setMessage(
          `Registration was created, but file upload failed. The registration was cancelled. ${
            (error as Error).message || ''
          }`
        );
      } else {
        setMessage((error as Error).message || 'Registration failed');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handlePay(regId: string) {
    setPaying(true);
    setMessage('');
    try {
      const token = getSessionToken();
      if (!token) throw new Error('Please sign in to proceed with payment');
      const orderRes = (await createPaymentOrder(regId, token)) as { orderId: string };
      const verifyRes = (await verifyPayment(orderRes.orderId, token)) as {
        success: boolean;
        ticket?: { ticketNumber: string };
        reason?: string;
      };
      if (verifyRes.success) {
        setCompleted(true);
        setPendingPaymentReg(null);
        setExistingReg(null);
        setMessage(
          `Payment successful! Ticket confirmed: ${verifyRes.ticket?.ticketNumber || 'ACTIVE'}.`
        );
      } else {
        setMessage(verifyRes.reason || 'Payment was not completed. Please try again.');
      }
    } catch (err: any) {
      setMessage(err.message || 'Payment initiation failed');
    } finally {
      setPaying(false);
    }
  }

  if (completed) {
    return <Notice title="Registration complete" detail={message} color="green" />;
  }
  if (pendingPaymentReg) {
    return (
      <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-5 text-center space-y-4">
        <p className="font-bold text-blue-400 text-lg">Registration Pending Payment</p>
        <p className="text-sm text-gray-300">
          Registration Number:{' '}
          <span className="font-bold text-white">{pendingPaymentReg.registrationNumber}</span>
        </p>
        <p className="text-sm text-gray-400">
          Fee: <span className="font-semibold text-white">₹{event.fee}</span>
        </p>
        {message ? <p className="text-xs text-yellow-300">{message}</p> : null}
        <button
          type="button"
          onClick={() => handlePay(pendingPaymentReg.id)}
          disabled={paying}
          className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 px-6 py-3 font-bold text-white transition-colors"
        >
          {paying ? 'Processing Payment…' : `Pay ₹${event.fee} & Confirm Ticket →`}
        </button>
      </div>
    );
  }
  if (existingReg) {
    const isPending = existingReg.status === 'PENDING' && Number(event.fee) > 0;
    return (
      <div className="rounded-lg border border-green-500/30 bg-green-500/10 p-4 text-center space-y-3">
        <p className="font-semibold text-green-400">
          {isPending ? 'Registration Pending Payment' : 'You are registered for this event!'}
        </p>
        <p className="text-xs text-gray-300">
          Registration Number: <span className="font-bold">{existingReg.registrationNumber}</span> (
          {existingReg.status})
        </p>
        {isPending ? (
          <button
            type="button"
            onClick={() => handlePay(existingReg.id)}
            disabled={paying}
            className="rounded bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition-colors"
          >
            {paying ? 'Processing Payment…' : `Complete Payment (₹${event.fee}) →`}
          </button>
        ) : (
          <a
            href="/dashboard/registrations"
            className="inline-block mt-2 text-xs font-bold text-blue-400 hover:underline"
          >
            View Ticket in Participant Dashboard →
          </a>
        )}
      </div>
    );
  }
  if (isFull) {
    return (
      <Notice
        title="Event full"
        detail="This event has reached its maximum capacity."
        color="red"
      />
    );
  }
  if (!isRegistrationOpen)
    return (
      <Notice title="Registration not open" detail="Registration will open soon." color="yellow" />
    );
  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={openForm}
        className="w-full rounded-lg bg-[#4285f4] px-6 py-3 font-bold text-white hover:bg-[#3367d6]"
      >
        Register now
      </button>
      {event.fee ? (
        <p className="text-center text-xs text-gray-400">Registration fee: ₹{event.fee}</p>
      ) : null}
      {open ? (
        <form
          onSubmit={submit}
          className="space-y-4 rounded-lg border border-gray-800 bg-[#151b2e] p-4"
        >
          {fields.length === 0 ? (
            <p className="text-sm text-gray-300">No additional details are required.</p>
          ) : (
            fields.map((field) => (
              <Field
                key={field.id}
                field={field}
                value={values[field.id]}
                onChange={(value) => setValues((current) => ({ ...current, [field.id]: value }))}
                onFile={(file) =>
                  setFiles((current) => {
                    if (file) return { ...current, [field.id]: file };
                    const next = { ...current };
                    delete next[field.id];
                    return next;
                  })
                }
              />
            ))
          )}
          {teams.length ? (
            <label className="block text-sm text-white">
              Team registration (optional)
              <select
                className="mt-1 w-full rounded bg-gray-800 p-2 text-white"
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
              >
                <option value="">Register individually</option>
                {teams.map((membership) => (
                  <option key={membership.team.id} value={membership.team.id}>
                    {membership.team.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {message ? (
            <p
              role="status"
              className={
                message.startsWith('Registration confirmed')
                  ? 'text-sm text-green-400'
                  : 'text-sm text-red-400'
              }
            >
              {message}
            </p>
          ) : null}
          <button
            disabled={loading}
            className="rounded bg-[#4285f4] px-4 py-2 text-white disabled:opacity-60"
          >
            {loading ? 'Submitting…' : 'Submit registration'}
          </button>
        </form>
      ) : message ? (
        <p className="text-sm text-red-400">{message}</p>
      ) : null}
    </div>
  );
}

function Field({
  field,
  value,
  onChange,
  onFile
}: {
  field: RegistrationField;
  value: Value | undefined;
  onChange: (value: Value) => void;
  onFile: (file?: File) => void;
}) {
  const common = {
    required: field.isRequired,
    className: 'w-full rounded bg-gray-800 p-2 text-white',
    value: typeof value === 'string' ? value : '',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      onChange(e.target.value)
  };
  return (
    <div>
      <label className="mb-1 block text-sm text-white">
        {field.label}
        {field.isRequired ? ' *' : ''}
      </label>
      {field.helpText ? <p className="mb-1 text-xs text-gray-400">{field.helpText}</p> : null}
      {field.fieldType === 'TEXT' ? (
        <input {...common} placeholder={field.placeholder || ''} />
      ) : null}
      {field.fieldType === 'NUMBER' ? (
        <input {...common} type="number" placeholder={field.placeholder || ''} />
      ) : null}
      {field.fieldType === 'DROPDOWN' ? (
        <select {...common}>
          <option value="">Select…</option>
          {(field.options || []).map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      ) : null}
      {field.fieldType === 'RADIO' ? (
        <div className="space-y-1">
          {(field.options || []).map((option) => (
            <label className="mr-3 text-sm text-gray-200" key={option}>
              <input
                required={field.isRequired}
                type="radio"
                name={field.id}
                checked={value === option}
                onChange={() => onChange(option)}
              />{' '}
              {option}
            </label>
          ))}
        </div>
      ) : null}
      {field.fieldType === 'CHECKBOX' ? (
        <input
          required={field.isRequired}
          type="checkbox"
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
        />
      ) : null}
      {field.fieldType === 'FILE_UPLOAD' ? (
        <input
          required={field.isRequired}
          type="file"
          className="block w-full text-sm text-gray-200"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      ) : null}
    </div>
  );
}

function Notice({
  title,
  detail,
  color
}: {
  title: string;
  detail: string;
  color: 'red' | 'yellow' | 'green';
}) {
  return (
    <div
      className={`rounded-lg border p-4 text-center ${
        color === 'red'
          ? 'border-red-500/30 bg-red-500/10'
          : color === 'green'
            ? 'border-green-500/30 bg-green-500/10'
            : 'border-yellow-500/30 bg-yellow-500/10'
      }`}
    >
      <p
        className={`font-semibold ${color === 'red' ? 'text-red-400' : color === 'green' ? 'text-green-400' : 'text-yellow-400'}`}
      >
        {title}
      </p>
      <p className="mt-1 text-sm text-gray-400">{detail}</p>
    </div>
  );
}
