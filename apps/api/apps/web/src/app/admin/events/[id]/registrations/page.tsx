import { useState, useEffect } from 'react';
export default function RegsPage({ params }: { params: { id: string } }) {
  const [items, set] = useState<any[]>([]);
  useEffect(() => {
    fetch(`/api/registrations/event/${params.id}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }
    })
      .then((r) => (r.ok ? r.json() : []))
      .then(set);
  }, [params.id]);
  return (
    <div>
      <h2>Registrations for event ${params.id}</h2>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td>{i.participant?.name || '-'}</td>
              <td>{i.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
