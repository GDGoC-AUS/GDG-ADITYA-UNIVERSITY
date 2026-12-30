import Link from 'next/link';
import { ArticlesEditorialBg } from '@/components/editorial/PageAmbientBackgrounds';
import StatusMark from '@/components/react-bits/StatusMark';

export const metadata = {
  title: 'Articles — GDG on Campus Aditya University',
  description: 'Technical notes, guides, and event recaps from GDG on Campus Aditya University.'
};

export default function ArticlesPage() {
  return (
    <div className="articles-page relative overflow-hidden">
      <ArticlesEditorialBg />

      <section className="intro-light-band relative z-10 bg-transparent border-b border-[rgba(27,28,30,0.08)]">
        <div className="intro-light-band__inner">
          <div>
            <p className="eyebrow">
              <span className="signal-dot" /> Chapter writing
            </p>
            <h1>
              Notes &amp;
              <br />
              <em>field guides.</em>
            </h1>
          </div>
          <p className="intro-light-band__lede">
            Guides, event recaps, and engineering essays from students at Aditya University.
          </p>
        </div>
      </section>

      <main className="deferred-page relative z-10" style={{ paddingTop: 56 }}>
        <div className="deferred-page__notice" role="status">
          <StatusMark
            status="pending"
            color="#34a853"
            size={18}
            label="Waiting for public articles endpoint"
          />
          <span>
            Requires <code>GET /api/articles?category=&amp;search=&amp;limit=</code> (documented in{' '}
            <code>docs/public-content-api-requirements.md</code>). No mock articles are shown.
          </span>
        </div>
        <Link className="button button--ink" href="/events">
          Explore live events <span aria-hidden="true">↗</span>
        </Link>
      </main>
    </div>
  );
}
