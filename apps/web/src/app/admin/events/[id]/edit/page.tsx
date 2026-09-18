'use client';
import { use, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import RegistrationFormBuilder from '@/components/events/RegistrationFormBuilder';

export default function EventEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [event, setEvent] = useState<any>(null);
  const [title, setTitle] = useState('');
  const [shortDesc, setShortDesc] = useState('');
  const [desc, setDesc] = useState('');
  const [mode, setMode] = useState('OFFLINE');
  const [capacity, setCapacity] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/events/${id}`, {
      headers: {
        Authorization: `Bearer ${localStorage.getItem('sessionToken') || localStorage.getItem('token') || ''}`
      }
    })
      .then(async (r) => {
        if (!r.ok) throw new Error('Not found');
        const d = await r.json();
        setEvent(d);
        setTitle(d.title);
        setShortDesc(d.shortDescription || '');
        setDesc(d.description || '');
        setMode(d.mode);
        setCapacity(String(d.capacity || ''));
      })
      .catch((e: any) => setError(e.message));
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem('sessionToken') || localStorage.getItem('token') || '';
      const res = await fetch(`/api/events/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title,
          shortDescription: shortDesc,
          description: desc,
          mode,
          capacity: Number(capacity) || undefined
        })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed');
      }
      router.push(`/admin/events/${id}`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading && !event) return <div>Loading...</div>;
  if (error) return <div>{error}</div>;
  if (!event) return <div>Event not found</div>;

  return (
    <div>
      <h1>Edit {event.title}</h1>
      {error && <div style={{ color: 'red' }}>{error}</div>}
      <form onSubmit={handleSubmit}>
        <div>
          <label>Title</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <label>Short Description</label>
          <input value={shortDesc} onChange={(e) => setShortDesc(e.target.value)} />
        </div>
        <div>
          <label>Description</label>
          <textarea value={desc} onChange={(e) => setDesc(e.target.value)} />
        </div>
        <div>
          <label>Mode</label>
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option>ONLINE</option>
            <option>OFFLINE</option>
            <option>HYBRID</option>
          </select>
        </div>
        <div>
          <label>Capacity</label>
          <input type="number" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
        </div>
        <button type="submit" disabled={loading}>
          {loading ? 'Saving...' : 'Save'}
        </button>
      </form>
      <RegistrationFormBuilder eventId={id} />
    </div>
  );
}
