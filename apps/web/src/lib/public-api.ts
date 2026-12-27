import type { IArticle, IChapterMember, ICollagePhoto, IProject } from '@gdg/types';

export const INTERNAL_API_BASE =
  process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export const DEFAULT_COLLAGE_PHOTOS: ICollagePhoto[] = [
  {
    url: '/placeholders/collage-workshop.svg',
    alt: 'Developer workshop placeholder — replace via Admin Settings',
    caption: 'Developer Workshop',
    aspect: 'landscape',
    column: 1
  },
  {
    url: '/placeholders/collage-group.svg',
    alt: 'Community meetup group placeholder — replace via Admin Settings',
    caption: 'Community Meetup',
    aspect: 'tall',
    column: 1
  },
  {
    url: '/placeholders/collage-coding.svg',
    alt: 'Coding session placeholder — replace via Admin Settings',
    caption: 'Coding Session',
    aspect: 'landscape',
    column: 1
  },
  {
    url: '/placeholders/collage-hackathon.svg',
    alt: 'Hackathon sprint placeholder — replace via Admin Settings',
    caption: 'Hackathon Sprint',
    aspect: 'landscape',
    column: 1
  },
  {
    url: '/placeholders/collage-speaker.svg',
    alt: 'Technical speaker session placeholder — replace via Admin Settings',
    caption: 'Tech Talk',
    aspect: 'tall',
    column: 2
  },
  {
    url: '/placeholders/collage-presentation.svg',
    alt: 'Technical presentation placeholder — replace via Admin Settings',
    caption: 'Live Demo & Slides',
    aspect: 'landscape',
    column: 2
  },
  {
    url: '/placeholders/collage-design.svg',
    alt: 'UI/UX design jam placeholder — replace via Admin Settings',
    caption: 'UI/UX Design Jam',
    aspect: 'tall',
    column: 2
  },
  {
    url: '/placeholders/collage-cloud.svg',
    alt: 'Cloud Study Jam placeholder — replace via Admin Settings',
    caption: 'Cloud Study Jam',
    aspect: 'landscape',
    column: 2
  }
];

export const DEFAULT_FAQS = [
  {
    question: 'Who can join GDG on Campus at Aditya University?',
    answer:
      'Any student across any department or academic year who is interested in software engineering, cloud, AI, mobile, web, or product design can join for free.'
  },
  {
    question: 'Do events cost money or require creating an account?',
    answer:
      'No. All workshops, talks, and study jams are completely free, and you can register directly using your full name, email, department, and academic year.'
  },
  {
    question: 'How do I submit a student project for the showcase?',
    answer:
      'Send your project summary, repository URL, and optional live demo link through our Contact page and our editors will follow up.'
  },
  {
    question: 'How can I join the organizing team?',
    answer:
      'Keep an eye on our Announcements page and attend our chapter meetups. We recruit across Technical, Design, Events, and Community & Marketing teams.'
  }
];

export interface PublicEvent {
  id: string;
  title: string;
  slug: string;
  shortDescription?: string | null;
  description?: string | null;
  eventType: string;
  status: string;
  mode: 'ONLINE' | 'OFFLINE' | 'HYBRID';
  startDate?: string | null;
  endDate?: string | null;
  venueText?: string | null;
  waitlistEnabled?: boolean;
  registrationOpenAt?: string | null;
  registrationCloseAt?: string | null;
  capacity?: number | null;
  isFeatured?: boolean;
  coverImage?: string | null;
  bannerImage?: string | null;
  category?: { id: string; name: string; slug: string; color?: string | null } | null;
  venue?: {
    name: string;
    address?: string | null;
    building?: string | null;
    room?: string | null;
  } | null;
  schedules?: Array<{
    id: string;
    title: string;
    description?: string | null;
    startTime: string;
    endTime: string;
    location?: string | null;
  }>;
  eventSpeakers?: Array<{
    id: string;
    topic?: string | null;
    speaker: {
      name: string;
      photo?: string | null;
      designation?: string | null;
      company?: string | null;
      bio?: string | null;
    };
  }>;
  galleries?: Array<{
    id: string;
    title?: string | null;
    images: Array<{
      id: string;
      imageUrl: string;
      altText?: string | null;
      caption?: string | null;
    }>;
  }>;
  _count?: { registrations?: number };
}

export interface PublicAnnouncement {
  id: string;
  title: string;
  content: string;
  isPinned: boolean;
  publishedAt?: string | null;
  createdAt: string;
  author?: { id: string; name: string } | null;
  event?: { id: string; title: string; slug: string } | null;
}

export interface PublicSiteProfile {
  chapterName: string;
  universityName: string;
  tagline: string;
  description: string;
  email: string;
  location: string;
  socials?: {
    github?: string;
    linkedin?: string;
    instagram?: string;
    twitter?: string;
    community?: string;
  };
}

export const DEFAULT_SITE_PROFILE: PublicSiteProfile = {
  chapterName: 'Google Developer Groups on Campus',
  universityName: 'Aditya University',
  tagline: 'Building the future of technology together.',
  description:
    'Join our community of developers, designers, and innovators. Learn new technologies, collaborate on projects, attend workshops, and build meaningful connections.',
  email: 'gdgaus.support@gmail.com',
  location: 'Aditya University, Surampalem, Andhra Pradesh',
  socials: {
    community: 'https://gdg.community.dev',
    github: 'https://github.com',
    linkedin: 'https://linkedin.com',
    instagram: 'https://instagram.com'
  }
};

async function safeGet<T>(path: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(`${INTERNAL_API_BASE}/api/v1${path}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

export async function getPublicSettings(): Promise<{
  siteProfile: PublicSiteProfile;
  collagePhotos: ICollagePhoto[];
  faqs: Array<{ question: string; answer: string }>;
}> {
  const raw = await safeGet<Record<string, unknown>>('/settings/public', {});
  const siteProfile =
    raw.site_profile && typeof raw.site_profile === 'object'
      ? { ...DEFAULT_SITE_PROFILE, ...(raw.site_profile as Partial<PublicSiteProfile>) }
      : DEFAULT_SITE_PROFILE;
  const collagePhotos = Array.isArray(raw.collage_photos)
    ? (raw.collage_photos as ICollagePhoto[]).filter(
        (item) => item && typeof item.url === 'string' && item.url.trim().length > 0
      )
    : [];
  const faqs =
    Array.isArray(raw.faqs) && raw.faqs.length > 0
      ? (raw.faqs as Array<{ question: string; answer: string }>)
      : DEFAULT_FAQS;
  return { siteProfile, collagePhotos, faqs };
}

export async function getPublicEvents(params?: {
  search?: string;
  eventType?: string;
  status?: string;
  timeframe?: 'upcoming' | 'past';
  limit?: number;
}): Promise<PublicEvent[]> {
  const sp = new URLSearchParams();
  if (params?.search) sp.set('search', params.search);
  if (params?.eventType) sp.set('eventType', params.eventType);
  if (params?.status) sp.set('status', params.status);
  if (params?.timeframe) sp.set('timeframe', params.timeframe);
  if (params?.limit) sp.set('limit', String(params.limit));
  const qs = sp.toString() ? `?${sp.toString()}` : '';
  const data = await safeGet<{ events: PublicEvent[] }>(`/events${qs}`, { events: [] });
  return data.events || [];
}

export async function getPublicEventBySlug(slug: string): Promise<PublicEvent | null> {
  try {
    const res = await fetch(`${INTERNAL_API_BASE}/api/v1/events/slug/${encodeURIComponent(slug)}`, {
      cache: 'no-store'
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicEvent;
  } catch {
    return null;
  }
}

export async function getPublicTeamMembers(): Promise<IChapterMember[]> {
  return safeGet<IChapterMember[]>('/team-members', []);
}

export async function getPublicProjects(featured?: boolean): Promise<IProject[]> {
  return safeGet<IProject[]>(`/projects${featured ? '?featured=true' : ''}`, []);
}

export async function getPublicArticles(limit?: number): Promise<IArticle[]> {
  return safeGet<IArticle[]>(`/articles${limit ? `?limit=${limit}` : ''}`, []);
}

export async function getPublicArticleBySlug(slug: string): Promise<IArticle | null> {
  return safeGet<IArticle | null>(`/articles/slug/${encodeURIComponent(slug)}`, null);
}

export async function getPublicAnnouncements(): Promise<PublicAnnouncement[]> {
  return safeGet<PublicAnnouncement[]>('/announcements', []);
}
