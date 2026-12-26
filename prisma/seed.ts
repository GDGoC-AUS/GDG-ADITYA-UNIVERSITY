import crypto from 'crypto';
import {
  ArticleStatus,
  ChapterTeamGroup,
  EventCapacityType,
  EventMode,
  EventStatus,
  PrismaClient,
  UserRole
} from '@prisma/client';

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

async function main() {
  console.log('Seeding GDG on Campus Aditya University database (idempotent)...');

  await prisma.systemHealth.create({ data: { status: 'UP' } }).catch(() => {});

  // 1. Seed initial Super Admin only if password is supplied (never hardcode prod secrets)
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@gdg-aditya.local').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || '';
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd && !adminPassword) {
    console.warn('Skipping admin user seed in production: SEED_ADMIN_PASSWORD is not set.');
  } else {
    const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (!existingAdmin) {
      await prisma.user.create({
        data: {
          email: adminEmail,
          name: 'GDG Chapter Administrator',
          role: UserRole.SUPER_ADMIN,
          emailVerified: true,
          college: 'Aditya University',
          passwordHash: adminPassword ? hashPassword(adminPassword) : null
        }
      });
      console.log(`Created SUPER_ADMIN account: ${adminEmail}`);
    }
  }

  // 2. Event Categories
  const categories = [
    { name: 'Workshop', slug: 'workshop', color: '#4285F4', sortOrder: 1 },
    { name: 'Tech Talk', slug: 'tech-talk', color: '#EA4335', sortOrder: 2 },
    { name: 'Hackathon', slug: 'hackathon', color: '#FBBC04', sortOrder: 3 },
    { name: 'Study Jam', slug: 'study-jam', color: '#34A853', sortOrder: 4 },
    { name: 'Meetup', slug: 'meetup', color: '#4285F4', sortOrder: 5 }
  ];

  const categoryMap = new Map<string, string>();
  for (const cat of categories) {
    const record = await prisma.eventCategory.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, color: cat.color, sortOrder: cat.sortOrder },
      create: cat
    });
    categoryMap.set(cat.slug, record.id);
  }

  // 3. Default Site Settings (editable via /admin/settings without code changes)
  const defaultSettings: Array<{ key: string; value: unknown; description: string }> = [
    {
      key: 'site_profile',
      description: 'Chapter identity and public contact metadata',
      value: {
        chapterName: 'Google Developer Groups on Campus',
        universityName: 'Aditya University',
        tagline: 'Building the future of technology together.',
        description:
          'Join our community of developers, designers, and innovators. Learn new technologies, collaborate on projects, attend workshops, and build meaningful connections.',
        email: 'gdg@adityauniversity.in',
        location: 'Aditya University, Surampalem, Andhra Pradesh',
        socials: {
          github: 'https://github.com',
          linkedin: 'https://linkedin.com',
          instagram: 'https://instagram.com',
          twitter: 'https://x.com',
          community: 'https://gdg.community.dev'
        }
      }
    },
    {
      key: 'collage_photos',
      description: 'Homepage two-column downward masonry collage photographs',
      value: [
        {
          url: '/placeholders/collage-workshop.svg',
          alt: 'GDG on Campus developer workshop placeholder — replace in Admin Settings',
          caption: 'Developer Workshop',
          aspect: 'landscape',
          column: 1
        },
        {
          url: '/placeholders/collage-group.svg',
          alt: 'GDG on Campus student community group placeholder — replace in Admin Settings',
          caption: 'Community Meetup',
          aspect: 'tall',
          column: 1
        },
        {
          url: '/placeholders/collage-coding.svg',
          alt: 'GDG on Campus collaborative coding session placeholder — replace in Admin Settings',
          caption: 'Coding Session',
          aspect: 'landscape',
          column: 1
        },
        {
          url: '/placeholders/collage-hackathon.svg',
          alt: 'GDG on Campus hackathon showcase placeholder — replace in Admin Settings',
          caption: 'Hackathon Sprint',
          aspect: 'landscape',
          column: 1
        },
        {
          url: '/placeholders/collage-speaker.svg',
          alt: 'GDG on Campus technical speaker session placeholder — replace in Admin Settings',
          caption: 'Tech Talk',
          aspect: 'tall',
          column: 2
        },
        {
          url: '/placeholders/collage-presentation.svg',
          alt: 'GDG on Campus technical presentation placeholder — replace in Admin Settings',
          caption: 'Live Demo & Slides',
          aspect: 'landscape',
          column: 2
        },
        {
          url: '/placeholders/collage-design.svg',
          alt: 'GDG on Campus design jam placeholder — replace in Admin Settings',
          caption: 'UI/UX Jam',
          aspect: 'tall',
          column: 2
        },
        {
          url: '/placeholders/collage-cloud.svg',
          alt: 'GDG on Campus Cloud Study Jam placeholder — replace in Admin Settings',
          caption: 'Cloud Study Jam',
          aspect: 'landscape',
          column: 2
        }
      ]
    },
    {
      key: 'faqs',
      description: 'Frequently asked questions displayed on the About page',
      value: [
        {
          question: 'Who can join GDG on Campus at Aditya University?',
          answer:
            'Every student across all departments and academic years who is curious about technology, software engineering, design, AI, cloud, or open source is welcome to join for free.'
        },
        {
          question: 'Do events require a fee or an account to register?',
          answer:
            'No. All chapter workshops, talks, and community events are completely free, and you can register directly using your name, email, department, and academic year without creating an account.'
        },
        {
          question: 'How can I contribute or join the organizing team?',
          answer:
            'We open applications for Technical, Design, Events, and Community teams each academic cycle. Keep an eye on our Announcements page and attend our meetups.'
        },
        {
          question: 'Can I showcase a student project on the website?',
          answer:
            'Yes! Reach out via the Contact page with your project summary, repository URL, and optional live demo link for the editorial team to review.'
        }
      ]
    }
  ];

  for (const setting of defaultSettings) {
    await prisma.siteSetting.upsert({
      where: { key: setting.key },
      update: {},
      create: {
        key: setting.key,
        description: setting.description,
        value: setting.value as never
      }
    });
  }

  // 4. Seed sample non-production showcase content ONLY when explicitly enabled
  if (!isProd && process.env.SEED_SAMPLE_CONTENT === 'true') {
    const owner = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (owner) {
      const existingEvent = await prisma.event.findUnique({
        where: { slug: 'gdg-campus-kickoff-sample' }
      });
      if (!existingEvent) {
        await prisma.event.create({
          data: {
            title: 'GDG on Campus Kickoff (Sample Event)',
            slug: 'gdg-campus-kickoff-sample',
            shortDescription:
              'Placeholder sample event — edit or replace from the Admin Dashboard.',
            description:
              'This is a clearly labeled sample event seeded for local development. Replace it with real chapter event details inside /admin/events.',
            eventType: 'Workshop',
            categoryId: categoryMap.get('workshop'),
            status: EventStatus.REGISTRATION_OPEN,
            mode: EventMode.OFFLINE,
            venueText: 'Campus Auditorium (Sample)',
            startDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
            endDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000),
            registrationOpenAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
            registrationCloseAt: new Date(Date.now() + 13 * 24 * 60 * 60 * 1000),
            capacity: 150,
            capacityType: EventCapacityType.PARTICIPANTS,
            waitlistEnabled: true,
            isFeatured: true,
            publishedAt: new Date(),
            organizerId: owner.id
          }
        });
      }

      const memberCount = await prisma.chapterMember.count();
      if (memberCount === 0) {
        await prisma.chapterMember.create({
          data: {
            name: 'Role Placeholder — Faculty Coordinator',
            role: 'Faculty Coordinator',
            teamGroup: ChapterTeamGroup.FACULTY,
            bio: 'Update this entry in /admin/team with the authorized faculty coordinator profile.',
            sortOrder: 1
          }
        });
      }

      const articleCount = await prisma.article.count();
      if (articleCount === 0) {
        await prisma.article.create({
          data: {
            title: 'Getting Started with GDG on Campus Aditya University',
            slug: 'getting-started-gdg-aditya',
            excerpt:
              'How our campus chapter runs hands-on workshops, study jams, and open-source project sprints.',
            content:
              'Welcome to GDG on Campus at Aditya University.\n\nThis starter article demonstrates our Markdown-friendly publishing flow. Editors can publish technical deep-dives, event recaps, and study guides directly from /admin/articles.\n\n## What to expect\n- Practical engineering workshops\n- Collaborative student projects\n- Speaker sessions and peer mentorship',
            category: 'Community',
            tags: ['gdg', 'campus', 'community'],
            status: ArticleStatus.PUBLISHED,
            authorName: 'GDG Editorial Team',
            authorId: owner.id,
            publishedAt: new Date()
          }
        });
      }
    }
  }

  console.log('Seed complete.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
