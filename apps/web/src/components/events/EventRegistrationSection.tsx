'use client';

import { FormEvent, useState } from 'react';
import {
  createRegistration,
  cancelRegistration,
  fetchRegistrationForm,
  RegistrationField,
  uploadRegistrationFile
} from '@/lib/api';

type Value = string | boolean;

export default function EventRegistrationSection({
  event,
  isRegistrationOpen,
  isFull
}: {
  event: { id: string; fee?: number; registrationOpenAt?: string; registrationCloseAt?: string };
  isRegistrationOpen: boolean;
  isFull: boolean;
}) {
  const [fields, setFields] = useState<RegistrationField[]>([]);
  const [values, setValues] = useState<Record<string, Value>>({});
  const [files, setFiles] = useState<Record<string, File>>({});
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  async function openForm() {
    setMessage('');
    try {
      const form = await fetchRegistrationForm(event.id);
      setFields(form?.fields ?? []);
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
        if (field.fieldType === 'NUMBER' && Number.isNaN(Number(value)))
          return `${field.label} must be a number`;
        if (rules?.min !== undefined && value.length < rules.min)
          return `${field.label} is too short`;
        if (rules?.max !== undefined && value.length > rules.max)
          return `${field.label} is too long`;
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
      token = localStorage.getItem('sessionToken') || localStorage.getItem('token') || '';
      if (!token) throw new Error('Please sign in to register');
      const registration = await createRegistration(
        {
          eventId: event.id,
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
      registrationId = registration.id;
      await Promise.all(
        Object.entries(files).map(([fieldId, file]) =>
          uploadRegistrationFile(registration.id, fieldId, file, token)
        )
      );
      setMessage(`Registration confirmed. Your number is ${registration.registrationNumber}.`);
    } catch (error) {
      if (registrationId && token) {
        await cancelRegistration(registrationId, token).catch(() => undefined);
      }
      setMessage((error as Error).message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  }

  if (isFull)
    return (
      <Notice
        title="Event full"
        detail="This event has reached its maximum capacity."
        color="red"
      />
    );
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
                  setFiles((current) => (file ? { ...current, [field.id]: file } : current))
                }
              />
            ))
          )}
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
  color: 'red' | 'yellow';
}) {
  return (
    <div
      className={`rounded-lg border p-4 text-center ${color === 'red' ? 'border-red-500/30 bg-red-500/10' : 'border-yellow-500/30 bg-yellow-500/10'}`}
    >
      <p className={`font-semibold text-${color}-400`}>{title}</p>
      <p className="mt-1 text-sm text-gray-400">{detail}</p>
    </div>
  );
}
