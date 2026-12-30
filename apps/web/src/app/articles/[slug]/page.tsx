import { DeferredContent } from '@/components/deferred-content';

export const metadata = {
  title: 'Article — GDG on Campus Aditya University'
};

export default function ArticleDetailPage() {
  return (
    <DeferredContent
      eyebrow="Chapter writing"
      title="Article unavailable"
      description="This article route is preserved from the historical site."
      requirement="Requires GET /api/articles/slug/:slug on the current backend branch."
      href="/articles"
    />
  );
}
