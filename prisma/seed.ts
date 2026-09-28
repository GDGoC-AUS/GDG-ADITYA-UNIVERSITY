import {
  EventCapacityType,
  EventMode,
  EventStatus,
  InvitationStatus,
  PrismaClient,
  RegistrationFieldType,
  RegistrationStatus,
  TeamMemberRole,
  UserRole
} from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding GDG on Campus Aditya University...');

  await prisma.teamInvitation.deleteMany();
  await prisma.teamMember.deleteMany();
  await prisma.team.deleteMany();
  await prisma.registrationAnswer.deleteMany();
  await prisma.registrationFile.deleteMany();
  await prisma.registration.deleteMany();
  await prisma.registrationField.deleteMany();
  await prisma.registrationForm.deleteMany();
  await prisma.eventLink.deleteMany();
  await prisma.eventSchedule.deleteMany();
  await prisma.event.deleteMany();
  await prisma.venue.deleteMany();
  await prisma.systemHealth.deleteMany();
  await prisma.user.deleteMany();

  await prisma.systemHealth.create({ data: { status: 'UP' } });

  const admin = await prisma.user.create({
    data: {
      email: 'admin.gdg@adityauniversity.in',
      name: 'Prof. Rajesh Kumar',
      role: UserRole.ADMIN,
      emailVerified: true,
      college: 'Aditya University',
      bio: 'Faculty Advisor for GDG on Campus Aditya University.'
    }
  });
  const organizer = await prisma.user.create({
    data: {
      email: 'gdg.lead@adityauniversity.in',
      name: 'Sai Sairam Goli',
      role: UserRole.ORGANIZER,
      emailVerified: true,
      college: 'Aditya University',
      githubUrl: 'https://github.com/sai0564'
    }
  });
  const participant = await prisma.user.create({
    data: {
      email: 'vikram.k@adityauniversity.in',
      name: 'Vikram Krishna',
      role: UserRole.PARTICIPANT,
      emailVerified: true,
      college: 'Aditya University'
    }
  });
  const invitee = await prisma.user.create({
    data: {
      email: 'sneha.reddy@adityauniversity.in',
      name: 'Sneha Reddy',
      role: UserRole.PARTICIPANT,
      emailVerified: true,
      college: 'Aditya University'
    }
  });

  const auditorium = await prisma.venue.create({
    data: {
      name: 'Bill Gates Auditorium',
      address: 'Main Campus, Aditya University, Surampalem, AP',
      mapsUrl: 'https://maps.google.com/?q=Aditya+University+Surampalem',
      capacity: 800
    }
  });
  const lab = await prisma.venue.create({
    data: {
      name: 'Ramanujan Computing Lab',
      address: 'Cotton Bhavan, Aditya University, Surampalem, AP',
      mapsUrl: 'https://maps.google.com/?q=Cotton+Bhavan+Aditya+University',
      capacity: 150
    }
  });

  const hackathon = await prisma.event.create({
    data: {
      title: 'Aditya Hackverse 2026',
      slug: 'aditya-hackverse-2026',
      shortDescription: 'A 36-hour national hackathon for builders and innovators.',
      description: 'Build solutions across AI, cloud, web, and open innovation.',
      eventType: 'HACKATHON',
      mode: EventMode.HYBRID,
      status: EventStatus.REGISTRATION_OPEN,
      registrationOpenAt: new Date('2026-09-01T00:00:00Z'),
      registrationCloseAt: new Date('2026-10-15T23:59:59Z'),
      capacity: 100,
      capacityType: EventCapacityType.TEAMS,
      minTeamSize: 2,
      maxTeamSize: 4,
      isFeatured: true,
      coverImage: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?w=1200',
      organizerId: organizer.id,
      venueId: auditorium.id
    }
  });
  const workshop = await prisma.event.create({
    data: {
      title: 'Google Cloud and Gemini Masterclass',
      slug: 'google-cloud-gemini-masterclass-2026',
      shortDescription: 'Hands-on multi-modal agentic AI engineering.',
      description: 'A practical workshop covering Vertex AI, Gemini, and cloud integrations.',
      eventType: 'WORKSHOP',
      mode: EventMode.OFFLINE,
      status: EventStatus.REGISTRATION_OPEN,
      registrationOpenAt: new Date('2026-09-10T00:00:00Z'),
      registrationCloseAt: new Date('2026-09-28T23:59:59Z'),
      capacity: 150,
      capacityType: EventCapacityType.PARTICIPANTS,
      isFeatured: true,
      coverImage: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1200',
      organizerId: organizer.id,
      venueId: lab.id
    }
  });

  await prisma.eventSchedule.createMany({
    data: [
      {
        eventId: hackathon.id,
        title: 'Opening Ceremony',
        description: 'Welcome and keynote.',
        startTime: new Date('2026-10-20T09:00:00Z'),
        endTime: new Date('2026-10-20T10:30:00Z'),
        location: 'Bill Gates Auditorium',
        sortOrder: 1
      },
      {
        eventId: workshop.id,
        title: 'Gemini and Vertex AI Lab',
        description: 'Guided hands-on session.',
        startTime: new Date('2026-09-30T10:00:00Z'),
        endTime: new Date('2026-09-30T17:00:00Z'),
        location: 'Ramanujan Computing Lab',
        sortOrder: 1
      }
    ]
  });
  await prisma.eventLink.createMany({
    data: [
      {
        eventId: hackathon.id,
        label: 'Community server',
        url: 'https://discord.gg/gdg-aditya',
        type: 'community',
        sortOrder: 1
      },
      {
        eventId: workshop.id,
        label: 'Workshop resources',
        url: 'https://cloud.google.com/vertex-ai',
        type: 'resource',
        sortOrder: 1
      }
    ]
  });

  const form = await prisma.registrationForm.create({
    data: {
      eventId: hackathon.id,
      title: 'Hackverse Registration Form',
      description: 'Tell us about your team and project.'
    }
  });
  const trackField = await prisma.registrationField.create({
    data: {
      formId: form.id,
      label: 'Innovation track',
      fieldType: RegistrationFieldType.DROPDOWN,
      isRequired: true,
      options: ['AI', 'Cloud', 'Web', 'Open Innovation'],
      sortOrder: 1
    }
  });
  await prisma.registrationField.create({
    data: {
      formId: form.id,
      label: 'Project summary',
      fieldType: RegistrationFieldType.TEXT,
      isRequired: true,
      sortOrder: 2
    }
  });

  const team = await prisma.team.create({
    data: {
      eventId: hackathon.id,
      name: 'Cloud Catalysts',
      description: 'Building an accessible campus assistant.',
      members: { create: { userId: participant.id, role: TeamMemberRole.LEADER } }
    }
  });
  await prisma.teamInvitation.create({
    data: {
      teamId: team.id,
      senderId: participant.id,
      recipientId: invitee.id,
      status: InvitationStatus.PENDING,
      message: 'Join us for Hackverse 2026.'
    }
  });

  const registration = await prisma.registration.create({
    data: {
      eventId: hackathon.id,
      userId: participant.id,
      teamId: team.id,
      status: RegistrationStatus.CONFIRMED,
      registrationNumber: 'ADITYA-000001',
      confirmedAt: new Date(),
      answers: { create: { fieldId: trackField.id, value: 'Cloud' } }
    }
  });

    console.log(`Seeded ${admin.email}, ${organizer.email}, ${registration.registrationNumber}.`);

    // Run initial admin bootstrap if configured in environment
    try {
      const { bootstrapInitialAdmin } = await import('./bootstrap-admin');
      await bootstrapInitialAdmin();
    } catch {
      // Ignore if bootstrap helper is separate
    }
  }

  main()
    .catch((error) => {
      console.error('Database seeding failed:', error);
      process.exitCode = 1;
    })
    .finally(async () => prisma.$disconnect());
