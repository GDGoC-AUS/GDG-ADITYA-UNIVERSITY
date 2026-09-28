'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { fetchMyCertificates, getSessionToken } from '@/lib/api';

type Certificate = {
  id: string;
  certificateNumber: string;
  token: string;
  issuedAt: string;
  pdfUrl?: string | null;
  registration?: {
    event?: {
      title: string;
      slug: string;
    };
  };
};

export default function DashboardCertificatesPage() {
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const token = getSessionToken();
    if (!token) {
      setError('Please sign in to view your certificates.');
      setLoading(false);
      return;
    }
    try {
      const data = await fetchMyCertificates(token);
      setCertificates((data as Certificate[]) || []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load certificates.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl p-8 text-center text-gray-400">
        <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
        <p className="mt-4">Loading your certificates…</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6 md:p-8">
      <div>
        <h1 className="text-3xl font-bold text-white">My Certificates</h1>
        <p className="mt-1 text-sm text-gray-400">
          View and download your official GDG event participation certificates.
        </p>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400">
          {error}
        </div>
      ) : null}

      {!certificates.length ? (
        <div className="rounded-xl border border-dashed border-gray-800 p-8 text-center text-gray-400">
          <p>No certificates issued yet.</p>
          <p className="mt-1 text-xs text-gray-500">
            Certificates are issued by event organizers after event completion.
          </p>
          <Link
            href="/events"
            className="mt-4 inline-block rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500"
          >
            Browse Events
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {certificates.map((cert) => (
            <div
              key={cert.id}
              className="flex flex-col justify-between rounded-xl border border-gray-800 bg-[#151b2e] p-5 space-y-4"
            >
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400">
                  Participation Certificate
                </span>
                <h3 className="text-lg font-bold text-white mt-1">
                  {cert.registration?.event?.title || 'GDG Event'}
                </h3>
                <p className="text-xs text-gray-400 mt-1">
                  Certificate #:{' '}
                  <span className="font-mono text-gray-300">{cert.certificateNumber}</span>
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Issued: {new Date(cert.issuedAt).toLocaleDateString()}
                </p>
              </div>

              <div className="flex gap-2">
                <Link
                  href={`/api/certificates/verify/${cert.token}`}
                  target="_blank"
                  className="flex-1 rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-center text-xs font-medium text-gray-200 hover:bg-gray-700"
                >
                  Verify Online
                </Link>
                {cert.pdfUrl ? (
                  <a
                    href={cert.pdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-center text-xs font-bold text-white hover:bg-blue-500"
                  >
                    Download PDF
                  </a>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
