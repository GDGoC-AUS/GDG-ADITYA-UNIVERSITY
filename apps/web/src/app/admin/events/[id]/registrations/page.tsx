'use client';

import { use, useEffect, useState } from 'react';
import { downloadRegistrationExport, fetchEventRegistrations, getSessionToken } from '@/lib/api';

type Registration = {
  id: string;
  registrationNumber: string;
  status: string;
  createdAt: string;
  user?: { name: string; email: string };
  team?: { name: string } | null;
  answers?: { value?: string; field?: { label: string } }[];
};

export default function EventRegistrationsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [items, setItems] = useState<Registration[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    void fetchEventRegistrations(id, getSessionToken())
      .then((data) => setItems(data as Registration[]))
      .catch((cause) =>
        setError(cause instanceof Error ? cause.message : 'Unable to load registrations.')
      );
  }, [id]);
  async function download(format: '' | 'xlsx' | 'pdf') {
    try {
      const blob = await downloadRegistrationExport(id, format, getSessionToken());
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `registrations.${format || 'csv'}`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to download export.');
    }
  }
  if (error) return <main className="p-8 text-red-700">{error}</main>;
  return (
    <main className="mx-auto max-w-7xl space-y-6 p-8">
      {' '}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Registrations</h1>
        <div className="space-x-2">
          <button onClick={() => void download('')}>CSV</button>
          <button onClick={() => void download('xlsx')}>Excel</button>
          <button onClick={() => void download('pdf')}>PDF</button>
        </div>
      </div>
      {!items.length ? (
        <p>No registrations yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr>
                <th className="border p-2">Number</th>
                <th className="border p-2">Participant</th>
                <th className="border p-2">Team</th>
                <th className="border p-2">Status</th>
                <th className="border p-2">Answers</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="border p-2">{item.registrationNumber}</td>
                  <td className="border p-2">
                    {item.user?.name}
                    <br />
                    <small>{item.user?.email}</small>
                  </td>
                  <td className="border p-2">{item.team?.name || '—'}</td>
                  <td className="border p-2">{item.status}</td>
                  <td className="border p-2">
                    {item.answers
                      ?.map((answer) => `${answer.field?.label}: ${answer.value || ''}`)
                      .join('; ') || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
