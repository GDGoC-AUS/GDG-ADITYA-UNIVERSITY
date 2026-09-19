'use client';

import { useEffect, useState } from 'react';
import { fetchRegistrationForm, RegistrationField, saveRegistrationForm } from '@/lib/api';

type Draft = Omit<RegistrationField, 'id'> & { id?: string };
const kinds: RegistrationField['fieldType'][] = [
  'TEXT',
  'NUMBER',
  'DROPDOWN',
  'RADIO',
  'CHECKBOX',
  'FILE_UPLOAD'
];

export default function RegistrationFormBuilder({ eventId }: { eventId: string }) {
  const [title, setTitle] = useState('Registration form');
  const [description, setDescription] = useState('');
  const [fields, setFields] = useState<Draft[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    void fetchRegistrationForm(eventId)
      .then((form) => {
        if (form) {
          setTitle(form.title || 'Registration form');
          setDescription(form.description || '');
          setFields(form.fields);
        }
      })
      .catch((error) => setMessage(error instanceof Error ? error.message : 'Unable to load form.'))
      .finally(() => setLoading(false));
  }, [eventId]);
  const update = (index: number, change: Partial<Draft>) =>
    setFields((current) =>
      current.map((field, item) => (item === index ? { ...field, ...change } : field))
    );
  async function save() {
    setMessage('');
    try {
      const token = localStorage.getItem('sessionToken') || localStorage.getItem('token') || '';
      await saveRegistrationForm(
        eventId,
        {
          title,
          description,
          fields: fields.map(({ id: _id, ...field }, sortOrder) => ({
            ...field,
            sortOrder,
            options: field.options || []
          }))
        },
        token
      );
      setMessage('Saved');
    } catch (error) {
      setMessage((error as Error).message);
    }
  }
  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= fields.length) return;
    setFields((fieldsState) => {
      const next = [...fieldsState];
      const selected = next[index];
      const replacement = next[target];
      if (!selected || !replacement) return next;
      [next[index], next[target]] = [replacement, selected];
      return next.map((field, sortOrder) => ({ ...field, sortOrder }));
    });
  }
  return (
    <section className="mt-8 space-y-3 rounded border p-4">
      <h2 className="text-xl font-semibold">Registration form</h2>
      <input
        className="w-full border p-2"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Form title"
      />
      <textarea
        className="w-full border p-2"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Instructions"
      />
      {loading ? <p>Loading form…</p> : null}
      {!loading && !fields.length ? <p>No fields configured yet.</p> : null}
      {fields.map((field, index) => (
        <div key={field.id || index} className="grid gap-2 rounded border p-3 md:grid-cols-4">
          <input
            className="border p-2"
            value={field.label}
            onChange={(e) => update(index, { label: e.target.value })}
            placeholder="Question"
          />
          <select
            className="border p-2"
            value={field.fieldType}
            onChange={(e) =>
              update(index, {
                fieldType: e.target.value as RegistrationField['fieldType'],
                options: ['DROPDOWN', 'RADIO'].includes(e.target.value)
                  ? field.options || []
                  : undefined
              })
            }
          >
            {kinds.map((kind) => (
              <option key={kind}>{kind}</option>
            ))}
          </select>
          {['DROPDOWN', 'RADIO'].includes(field.fieldType) ? (
            <input
              className="border p-2"
              value={(field.options || []).join(', ')}
              onChange={(e) =>
                update(index, {
                  options: e.target.value
                    .split(',')
                    .map((option) => option.trim())
                    .filter(Boolean)
                })
              }
              placeholder="Options, comma separated"
            />
          ) : (
            <input
              className="border p-2"
              value={field.placeholder || ''}
              onChange={(e) => update(index, { placeholder: e.target.value })}
              placeholder="Placeholder"
            />
          )}
          <label>
            <input
              type="checkbox"
              checked={field.isRequired}
              onChange={(e) => update(index, { isRequired: e.target.checked })}
            />{' '}
            Required
          </label>
          {['TEXT', 'NUMBER'].includes(field.fieldType) ? (
            <div className="flex gap-2">
              <input
                className="w-24 border p-2"
                type="number"
                placeholder="Min"
                value={field.validationRules?.min ?? ''}
                onChange={(e) =>
                  update(index, {
                    validationRules: {
                      ...field.validationRules,
                      min: e.target.value ? Number(e.target.value) : undefined
                    }
                  })
                }
              />
              <input
                className="w-24 border p-2"
                type="number"
                placeholder="Max"
                value={field.validationRules?.max ?? ''}
                onChange={(e) =>
                  update(index, {
                    validationRules: {
                      ...field.validationRules,
                      max: e.target.value ? Number(e.target.value) : undefined
                    }
                  })
                }
              />
              <input
                className="min-w-0 flex-1 border p-2"
                placeholder="Regex pattern"
                value={field.validationRules?.pattern || ''}
                onChange={(e) =>
                  update(index, {
                    validationRules: {
                      ...field.validationRules,
                      pattern: e.target.value || undefined
                    }
                  })
                }
              />
            </div>
          ) : null}
          <div className="space-x-2">
            <button type="button" onClick={() => move(index, -1)} disabled={index === 0}>
              Move up
            </button>
            <button
              type="button"
              onClick={() => move(index, 1)}
              disabled={index === fields.length - 1}
            >
              Move down
            </button>
          </div>
          <button
            type="button"
            className="text-red-700"
            onClick={() => setFields((current) => current.filter((_, item) => item !== index))}
          >
            Remove
          </button>
        </div>
      ))}
      <div className="space-x-2">
        <button
          type="button"
          className="rounded border px-3 py-2"
          onClick={() =>
            setFields((current) => [
              ...current,
              { label: '', fieldType: 'TEXT', isRequired: false, sortOrder: current.length }
            ])
          }
        >
          Add field
        </button>
        <button
          type="button"
          className="rounded bg-blue-600 px-3 py-2 text-white"
          onClick={() => void save()}
        >
          Save form
        </button>
        {message ? <span>{message}</span> : null}
      </div>
    </section>
  );
}
