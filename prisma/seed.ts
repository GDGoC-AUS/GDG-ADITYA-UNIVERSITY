// =============================================================================
// GDG on Campus - Aditya University Event Management Platform
// Comprehensive Database Seed Script (Phase 2)
// =============================================================================

import {
  PrismaClient,
  UserRole,
  EventStatus,
  EventMode,
  EventCapacityType,
  RegistrationStatus,
  RegistrationFieldType,
  TeamMemberRole,
  InvitationStatus,
  PaymentStatus,
  TicketStatus,
  SponsorTier,
  CertificateType,
  CertificateStatus,
  NotificationCategory,
  AnnouncementStatus
} from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed for GDG on Campus Aditya University...');

  // 1. Clean existing records in reverse dependency order
  console.log('🧹 Cleaning existing records...');
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.notificationPreference.deleteMany();
  await prisma.announcement.deleteMany();
  await prisma.certificate.deleteMany();
  await prisma.certificateTemplate.deleteMany();
  await prisma.eventResult.deleteMany();
  await prisma.judgingScore.deleteMany();
  await prisma.judge.deleteMany();
  await prisma.judgingCriteria.deleteMany();
  await prisma.galleryImage.deleteMany();
  await prisma.eventGallery.deleteMany();
  await prisma.eventSponsor.deleteMany();
  await prisma.sponsor.deleteMany();
  await prisma.eventMentor.deleteMany();
  await prisma.mentor.deleteMany();
  await prisma.eventSpeaker.deleteMany();
  await prisma.speaker.deleteMany();
  await prisma.checkIn.deleteMany();
  await prisma.ticket.deleteMany();
  await prisma.paymentEvent.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.teamInvitation.deleteMany();
  await prisma.teamMember.deleteMany();
  await prisma.team.deleteMany();
  await prisma.registrationFile.deleteMany();
  await prisma.registrationAnswer.deleteMany();
  await prisma.registration.deleteMany();
  await prisma.registrationField.deleteMany();
  await prisma.registrationForm.deleteMany();
  await prisma.eventLink.deleteMany();
  await prisma.eventSchedule.deleteMany();
  await prisma.venue.deleteMany();
  await prisma.event.deleteMany();
  await prisma.user.deleteMany();
  await prisma.systemHealth.deleteMany();

  // 2. Seed System Health
  console.log('💚 Seeding SystemHealth...');
  await prisma.systemHealth.create({
    data: {
      status: 'UP',
      details: {
        version: '1.0.0',
        environment: 'development',
        database: 'PostgreSQL Supabase (Phase 2)'
      }
    }
  });

  // 3. Seed Users
  console.log('👤 Seeding Users...');
  const adminUser = await prisma.user.create({
    data: {
      email: 'admin.gdg@adityauniversity.in',
      fullName: 'Prof. Rajesh Kumar',
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
      phone: '+919876543210',
      college: 'Aditya University',
      department: 'Computer Science and Engineering',
      yearOfStudy: null,
      rollNumber: 'FAC-CSE-001',
      githubUrl: 'https://github.com/rajeshkumar-gdg',
      linkedinUrl: 'https://linkedin.com/in/rajeshkumar-aditya',
      bio: 'Faculty Advisor for Google Developer Groups on Campus - Aditya University.',
      role: UserRole.ADMIN,
      isActive: true,
      isProfileComplete: true
    }
  });

  const organizerLead = await prisma.user.create({
    data: {
      email: 'gdg.lead@adityauniversity.in',
      fullName: 'Sai Sairam Goli',
      avatarUrl: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150',
      phone: '+919876543211',
      college: 'Aditya University',
      department: 'Information Technology',
      yearOfStudy: 3,
      rollNumber: '22A91A1201',
      githubUrl: 'https://github.com/sai0564',
      linkedinUrl: 'https://linkedin.com/in/sai-sairam-goli',
      bio: 'GDG on Campus Organizer Lead & Full-Stack Architect.',
      role: UserRole.ORGANIZER,
      isActive: true,
      isProfileComplete: true
    }
  });

  const organizerTech = await prisma.user.create({
    data: {
      email: 'tech.lead@adityauniversity.in',
      fullName: 'Ananya Sharma',
      avatarUrl: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150',
      phone: '+919876543212',
      college: 'Aditya University',
      department: 'Artificial Intelligence & Data Science',
      yearOfStudy: 3,
      rollNumber: '22A91A5402',
      githubUrl: 'https://github.com/ananya-ai',
      linkedinUrl: 'https://linkedin.com/in/ananya-sharma-ai',
      bio: 'Tech Lead @ GDG Aditya University | Cloud & AI Enthusiast.',
      role: UserRole.ORGANIZER,
      isActive: true,
      isProfileComplete: true
    }
  });

  const participant1 = await prisma.user.create({
    data: {
      email: 'vikram.k@adityauniversity.in',
      fullName: 'Vikram Krishna',
      avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
      phone: '+919876543213',
      college: 'Aditya University',
      department: 'Computer Science and Engineering',
      yearOfStudy: 2,
      rollNumber: '23A91A0515',
      githubUrl: 'https://github.com/vikram-dev',
      linkedinUrl: 'https://linkedin.com/in/vikram-krishna',
      bio: 'Passionate frontend developer exploring Next.js and TypeScript.',
      role: UserRole.PARTICIPANT,
      isActive: true,
      isProfileComplete: true
    }
  });

  const participant2 = await prisma.user.create({
    data: {
      email: 'sneha.reddy@adityauniversity.in',
      fullName: 'Sneha Reddy',
      avatarUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150',
      phone: '+919876543214',
      college: 'Aditya University',
      department: 'Electronics & Communication',
      yearOfStudy: 2,
      rollNumber: '23A91A0420',
      githubUrl: 'https://github.com/sneha-reddy',
      linkedinUrl: 'https://linkedin.com/in/sneha-reddy-ec',
      bio: 'IoT and Embedded systems builder interested in Edge AI.',
      role: UserRole.PARTICIPANT,
      isActive: true,
      isProfileComplete: true
    }
  });

  const participant3 = await prisma.user.create({
    data: {
      email: 'rahul.v@adityauniversity.in',
      fullName: 'Rahul Varma',
      avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
      phone: '+919876543215',
      college: 'Aditya University',
      department: 'Computer Science and Engineering',
      yearOfStudy: 3,
      rollNumber: '22A91A0588',
      githubUrl: 'https://github.com/rahul-varma',
      linkedinUrl: 'https://linkedin.com/in/rahul-varma-dev',
      bio: 'Backend engineer exploring NestJS and cloud systems.',
      role: UserRole.PARTICIPANT,
      isActive: true,
      isProfileComplete: true
    }
  });

  // 4. Seed Venues
  console.log('🏛️ Seeding Venues...');
  const mainAuditorium = await prisma.venue.create({
    data: {
      name: 'Bill Gates Auditorium',
      address: 'Main Campus Building, Ground Floor, Aditya University, Surampalem, AP',
      mapUrl: 'https://maps.google.com/?q=Aditya+University+Surampalem',
      capacity: 800,
      notes: 'Equipped with dual 4K LED projectors, surround sound, and high-speed campus Wi-Fi.'
    }
  });

  const computingLab = await prisma.venue.create({
    data: {
      name: 'Ramanujan High-Performance Computing Lab',
      address: 'Cotton Bhavan, 2nd Floor, Lab 204, Aditya University, Surampalem, AP',
      mapUrl: 'https://maps.google.com/?q=Cotton+Bhavan+Aditya+University',
      capacity: 150,
      notes: '120 Workstations equipped with GPU compute support for hackathon sprints.'
    }
  });

  // 5. Seed Events
  console.log('🎉 Seeding Events...');
  const hackathonEvent = await prisma.event.create({
    data: {
      title: 'Aditya Hackverse 2026: 36-Hour National Hackathon',
      slug: 'aditya-hackverse-2026',
      tagline: 'Code the Future with Google Technologies & Generative AI',
      description: `Join us for the premier 36-hour hackathon hosted by GDG on Campus Aditya University! 
      Build groundbreaking solutions across AI/ML, Web3, Cloud, Green Tech, and Open Innovation.
      Network with Google Developer Experts, industry mentors, and win prizes worth ₹2,00,000!`,
      bannerUrl: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?w=1200',
      logoUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=200',
      mode: EventMode.HYBRID,
      status: EventStatus.REGISTRATION_OPEN,
      category: 'Hackathon',
      tags: ['Hackathon', 'AI', 'Cloud', 'Flutter', 'Web', 'Innovation'],
      isFeatured: true,
      isHackathon: true,
      isPaid: false,
      price: 0,
      currency: 'INR',
      capacityType: EventCapacityType.TEAMS,
      maxCapacity: 100,
      minTeamSize: 2,
      maxTeamSize: 4,
      registrationStartDate: new Date('2026-09-01T00:00:00Z'),
      registrationEndDate: new Date('2026-10-15T23:59:59Z'),
      eventStartDate: new Date('2026-10-20T09:00:00Z'),
      eventEndDate: new Date('2026-10-21T21:00:00Z'),
      publishedAt: new Date('2026-09-01T10:00:00Z'),
      createdById: organizerLead.id,
      venueId: mainAuditorium.id
    }
  });

  const workshopEvent = await prisma.event.create({
    data: {
      title: 'Google Cloud & Gemini GenAI Masterclass',
      slug: 'google-cloud-gemini-masterclass-2026',
      tagline: 'Hands-on Multi-modal Agentic AI Engineering',
      description: `A masterclass workshop diving deep into Vertex AI, Gemini models, vector databases, and modern full-stack integrations.`,
      bannerUrl: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1200',
      logoUrl: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=200',
      mode: EventMode.OFFLINE,
      status: EventStatus.REGISTRATION_OPEN,
      category: 'Workshop',
      tags: ['Google Cloud', 'Vertex AI', 'Gemini', 'Python', 'NestJS'],
      isFeatured: true,
      isHackathon: false,
      isPaid: false,
      price: 0,
      currency: 'INR',
      capacityType: EventCapacityType.PARTICIPANTS,
      maxCapacity: 150,
      registrationStartDate: new Date('2026-09-10T00:00:00Z'),
      registrationEndDate: new Date('2026-09-28T23:59:59Z'),
      eventStartDate: new Date('2026-09-30T10:00:00Z'),
      eventEndDate: new Date('2026-09-30T17:00:00Z'),
      publishedAt: new Date('2026-09-10T09:00:00Z'),
      createdById: organizerLead.id,
      venueId: computingLab.id
    }
  });

  // 6. Seed Schedules & Links
  console.log('📅 Seeding Schedules and Links...');
  await prisma.eventSchedule.createMany({
    data: [
      {
        eventId: hackathonEvent.id,
        title: 'Opening Ceremony & Keynote Address',
        description:
          'Welcome note by Faculty Advisor and Keynote on AI Architectures by Google Developer Expert.',
        startTime: new Date('2026-10-20T09:00:00Z'),
        endTime: new Date('2026-10-20T10:30:00Z'),
        speakerName: 'Prof. Rajesh Kumar & Dr. Alex Rivera',
        roomLocation: 'Bill Gates Auditorium',
        orderIndex: 1
      },
      {
        eventId: hackathonEvent.id,
        title: 'Hacking Phase 1: Problem Statements & Architecture',
        description:
          'Teams set up workspaces, finalize problem tracks, and begin architecture development.',
        startTime: new Date('2026-10-20T11:00:00Z'),
        endTime: new Date('2026-10-20T19:00:00Z'),
        roomLocation: 'Cotton Bhavan & Computing Lab',
        orderIndex: 2
      },
      {
        eventId: hackathonEvent.id,
        title: 'Midnight Mentorship & Checkpoint Round',
        description:
          'Industry mentors review progress, code structures, and offer technical feedback.',
        startTime: new Date('2026-10-20T23:00:00Z'),
        endTime: new Date('2026-10-21T02:00:00Z'),
        roomLocation: 'All Lab Bays',
        orderIndex: 3
      },
      {
        eventId: hackathonEvent.id,
        title: 'Final Judging & Live Pitch Presentations',
        description: 'Top 10 shortlisted teams pitch their projects before the judging panel.',
        startTime: new Date('2026-10-21T15:00:00Z'),
        endTime: new Date('2026-10-21T18:00:00Z'),
        roomLocation: 'Main Auditorium Stage',
        orderIndex: 4
      }
    ]
  });

  await prisma.eventLink.createMany({
    data: [
      {
        eventId: hackathonEvent.id,
        title: 'Discord Community & Support Server',
        url: 'https://discord.gg/gdg-aditya',
        icon: 'discord'
      },
      {
        eventId: hackathonEvent.id,
        title: 'Hackathon Rulebook & Guidelines',
        url: 'https://gdg-aditya.org/docs/hackverse-2026-rules.pdf',
        icon: 'file-text'
      }
    ]
  });

  // 7. Seed Custom Registration Form & Fields
  console.log('📝 Seeding Registration Form & Custom Fields...');
  const hackathonForm = await prisma.registrationForm.create({
    data: {
      eventId: hackathonEvent.id,
      title: 'Hackverse 2026 Registration Form',
      description: 'Please provide team information, experience level, and project track interest.'
    }
  });

  const fieldTrack = await prisma.registrationField.create({
    data: {
      formId: hackathonForm.id,
      label: 'Selected Innovation Track',
      fieldType: RegistrationFieldType.DROPDOWN,
      isRequired: true,
      options: [
        'AI & Multi-modal Agents',
        'Cloud & DevOps',
        'FinTech & Web3',
        'Smart Campus & IoT',
        'Open Track'
      ],
      orderIndex: 1
    }
  });

  const fieldResume = await prisma.registrationField.create({
    data: {
      formId: hackathonForm.id,
      label: 'Team Leader Resume / Portfolio (PDF)',
      fieldType: RegistrationFieldType.FILE_UPLOAD,
      isRequired: false,
      orderIndex: 2
    }
  });

  // 8. Seed Team, Members, and Invitations
  console.log('👥 Seeding Teams & Members...');
  const techTitansTeam = await prisma.team.create({
    data: {
      eventId: hackathonEvent.id,
      name: 'Tech Titans Aditya',
      code: 'TITAN26',
      avatarUrl: 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=150'
    }
  });

  await prisma.teamMember.create({
    data: {
      teamId: techTitansTeam.id,
      userId: participant1.id,
      role: TeamMemberRole.LEADER
    }
  });

  await prisma.teamMember.create({
    data: {
      teamId: techTitansTeam.id,
      userId: participant2.id,
      role: TeamMemberRole.MEMBER
    }
  });

  await prisma.teamInvitation.create({
    data: {
      teamId: techTitansTeam.id,
      invitedEmail: participant3.email,
      invitedByUserId: participant1.id,
      status: InvitationStatus.PENDING,
      token: 'INV-TITAN-2026-XYZ987',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    }
  });

  // 9. Seed Registrations, Answers, Files
  console.log('🎫 Seeding Registrations & Answers...');
  const reg1 = await prisma.registration.create({
    data: {
      eventId: hackathonEvent.id,
      userId: participant1.id,
      teamId: techTitansTeam.id,
      status: RegistrationStatus.CONFIRMED,
      notes: 'Leader of Tech Titans Aditya'
    }
  });

  const reg2 = await prisma.registration.create({
    data: {
      eventId: hackathonEvent.id,
      userId: participant2.id,
      teamId: techTitansTeam.id,
      status: RegistrationStatus.CONFIRMED,
      notes: 'Hardware & IoT specialist'
    }
  });

  await prisma.registrationAnswer.create({
    data: {
      registrationId: reg1.id,
      fieldId: fieldTrack.id,
      value: 'AI & Multi-modal Agents'
    }
  });

  await prisma.registrationFile.create({
    data: {
      registrationId: reg1.id,
      fieldId: fieldResume.id,
      fileName: 'Vikram_Krishna_Resume.pdf',
      fileUrl: 'https://supabase.storage.co/gdg-aditya/resumes/vikram_k.pdf',
      fileType: 'application/pdf',
      fileSize: 245120
    }
  });

  // 10. Seed Tickets & CheckIns
  console.log('🎟️ Seeding Tickets & Check-in data...');
  const ticket1 = await prisma.ticket.create({
    data: {
      ticketNumber: 'TKT-HV26-0001',
      registrationId: reg1.id,
      qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?data=TKT-HV26-0001',
      qrHash: 'a94a8fe5ccb19ba61c4c0873d391e987982fbbd3',
      status: TicketStatus.USED
    }
  });

  const ticket2 = await prisma.ticket.create({
    data: {
      ticketNumber: 'TKT-HV26-0002',
      registrationId: reg2.id,
      qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?data=TKT-HV26-0002',
      qrHash: 'b45c8fe5ccb19ba61c4c0873d391e987982fbbd4',
      status: TicketStatus.ACTIVE
    }
  });

  await prisma.checkIn.create({
    data: {
      ticketId: ticket1.id,
      scannedById: organizerLead.id,
      gateLocation: 'Gate A - Main Entrance Auditorium',
      notes: 'ID Card verified, swag kit and RFID badge provided.'
    }
  });

  // 11. Seed Payments & Payment Events
  console.log('💳 Seeding Payments...');
  const samplePayment = await prisma.payment.create({
    data: {
      registrationId: reg1.id,
      userId: participant1.id,
      orderId: 'order_GDG2026_001',
      paymentId: 'pay_GDG2026_001_RZP',
      signature: 'sig_mock_signature_gdg_2026',
      amount: 0,
      currency: 'INR',
      status: PaymentStatus.SUCCESS,
      paymentMethod: 'FREE_TIER',
      receiptUrl: 'https://receipts.gdg-aditya.org/rec_001.pdf'
    }
  });

  await prisma.paymentEvent.create({
    data: {
      paymentId: samplePayment.id,
      eventType: 'payment.captured',
      payload: {
        id: 'evt_sample_001',
        status: 'captured',
        amount: 0
      }
    }
  });

  // 12. Seed Speakers, Mentors, Sponsors
  console.log('🎤 Seeding Speakers, Mentors & Sponsors...');
  const speaker = await prisma.speaker.create({
    data: {
      fullName: 'Dr. Alex Rivera',
      designation: 'Staff Developer Advocate',
      organization: 'Google Cloud AI',
      bio: 'Author and speaker on Large Language Models, Agentic Architectures, and Cloud Native Scalability.',
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200',
      linkedinUrl: 'https://linkedin.com/in/alex-rivera-gde',
      githubUrl: 'https://github.com/alexrivera-ai',
      websiteUrl: 'https://alexrivera.dev'
    }
  });

  await prisma.eventSpeaker.create({
    data: {
      eventId: hackathonEvent.id,
      speakerId: speaker.id,
      topic: 'Keynote: Agentic Workflows with Gemini 2.0 and Cloud Run',
      orderIndex: 1
    }
  });

  const mentor = await prisma.mentor.create({
    data: {
      fullName: 'Priya Nambiar',
      designation: 'Principal Solutions Architect',
      organization: 'Tech Mahindra Cloud Labs',
      expertise: ['Cloud Architecture', 'NestJS', 'PostgreSQL Optimization', 'Kubernetes'],
      bio: '12+ years building enterprise SaaS, database architectures, and mentoring students.',
      avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200',
      linkedinUrl: 'https://linkedin.com/in/priyanambiar-tech',
      githubUrl: 'https://github.com/priya-architect'
    }
  });

  await prisma.eventMentor.create({
    data: {
      eventId: hackathonEvent.id,
      mentorId: mentor.id,
      track: 'Cloud & Scalability Track'
    }
  });

  const sponsorGoogle = await prisma.sponsor.create({
    data: {
      name: 'Google Developers',
      logoUrl: 'https://upload.wikimedia.org/wikipedia/commons/2/2f/Google_2015_logo.svg',
      websiteUrl: 'https://developers.google.com',
      description:
        'Official global technology partner supporting GDG community learning initiatives.'
    }
  });

  const sponsorAditya = await prisma.sponsor.create({
    data: {
      name: 'Aditya Educational Institutions',
      logoUrl: 'https://images.unsplash.com/photo-1599305445671-ac291c95aaa9?w=200',
      websiteUrl: 'https://adityauniversity.in',
      description: 'Institutional sponsor and campus infrastructure partner.'
    }
  });

  await prisma.eventSponsor.createMany({
    data: [
      {
        eventId: hackathonEvent.id,
        sponsorId: sponsorGoogle.id,
        tier: SponsorTier.TITLE,
        orderIndex: 1
      },
      {
        eventId: hackathonEvent.id,
        sponsorId: sponsorAditya.id,
        tier: SponsorTier.PLATINUM,
        orderIndex: 2
      }
    ]
  });

  // 13. Seed Event Gallery
  console.log('📸 Seeding Event Gallery...');
  const gallery = await prisma.eventGallery.create({
    data: {
      eventId: hackathonEvent.id,
      title: 'Aditya Hackverse Moments & Stage Highlights',
      description: 'Captured photographs from keynotes, team hack sprints, and winner celebrations.'
    }
  });

  await prisma.galleryImage.createMany({
    data: [
      {
        galleryId: gallery.id,
        imageUrl: 'https://images.unsplash.com/photo-1515187029135-18ee286d815b?w=800',
        thumbnailUrl: 'https://images.unsplash.com/photo-1515187029135-18ee286d815b?w=300',
        caption: 'Packed crowd at the Bill Gates Auditorium during the Opening Keynote.',
        orderIndex: 1
      },
      {
        galleryId: gallery.id,
        imageUrl: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=800',
        thumbnailUrl: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=300',
        caption: 'Team collaboration and brainstorming during midnight coding sprints.',
        orderIndex: 2
      }
    ]
  });

  // 14. Seed Hackathon Judging, Criteria, Scores & Results
  console.log('⚖️ Seeding Judging Criteria, Scores & Results...');
  const criteriaInnovation = await prisma.judgingCriteria.create({
    data: {
      eventId: hackathonEvent.id,
      name: 'Innovation & Originality',
      description: 'Uniqueness of the solution and novelty of technology integration.',
      maxScore: 25,
      weight: 1.0
    }
  });

  const criteriaExecution = await prisma.judgingCriteria.create({
    data: {
      eventId: hackathonEvent.id,
      name: 'Technical Execution & Architecture',
      description: 'Robustness of the codebase, API design, database schema, and testability.',
      maxScore: 25,
      weight: 1.0
    }
  });

  const criteriaUX = await prisma.judgingCriteria.create({
    data: {
      eventId: hackathonEvent.id,
      name: 'UI / UX Design & Polish',
      description: 'User experience, accessibility, aesthetic appeal, and responsiveness.',
      maxScore: 25,
      weight: 1.0
    }
  });

  const criteriaImpact = await prisma.judgingCriteria.create({
    data: {
      eventId: hackathonEvent.id,
      name: 'Real-World Impact & Feasibility',
      description: 'Viability of deployment, scalability, and target community value.',
      maxScore: 25,
      weight: 1.0
    }
  });

  const judgeRecord = await prisma.judge.create({
    data: {
      eventId: hackathonEvent.id,
      userId: adminUser.id,
      specialization: 'Enterprise Architecture & Cloud Systems'
    }
  });

  await prisma.judgingScore.createMany({
    data: [
      {
        judgeId: judgeRecord.id,
        teamId: techTitansTeam.id,
        criteriaId: criteriaInnovation.id,
        score: 24,
        feedback: 'Exceptional integration of multimodal agent pipelines.'
      },
      {
        judgeId: judgeRecord.id,
        teamId: techTitansTeam.id,
        criteriaId: criteriaExecution.id,
        score: 23,
        feedback: 'Clean Prisma database schema and solid NestJS microservices.'
      },
      {
        judgeId: judgeRecord.id,
        teamId: techTitansTeam.id,
        criteriaId: criteriaUX.id,
        score: 25,
        feedback: 'Stunning shadcn/ui interface with rich dark mode aesthetics.'
      },
      {
        judgeId: judgeRecord.id,
        teamId: techTitansTeam.id,
        criteriaId: criteriaImpact.id,
        score: 24,
        feedback: 'High commercial and campus utility.'
      }
    ]
  });

  await prisma.eventResult.create({
    data: {
      eventId: hackathonEvent.id,
      teamId: techTitansTeam.id,
      rank: 1,
      prizeTitle: 'Grand Champion - 1st Place',
      scoreSummary: {
        totalScore: 96,
        maxPossible: 100,
        unanimousChoice: true
      }
    }
  });

  // 15. Seed Certificate Templates & Issued Certificates
  console.log('📜 Seeding Certificate Templates & Issued Certificates...');
  const winnerTemplate = await prisma.certificateTemplate.create({
    data: {
      eventId: hackathonEvent.id,
      title: 'Hackverse 2026 Winner Certificate',
      type: CertificateType.WINNER,
      backgroundUrl: 'https://templates.gdg-aditya.org/cert-winner-2026.png',
      metadata: {
        signatories: [
          { name: 'Prof. Rajesh Kumar', role: 'Faculty Advisor' },
          { name: 'Sai Sairam Goli', role: 'GDG Organizer Lead' }
        ]
      }
    }
  });

  await prisma.certificate.create({
    data: {
      certificateNumber: 'CERT-HV26-WIN-001',
      templateId: winnerTemplate.id,
      eventId: hackathonEvent.id,
      userId: participant1.id,
      type: CertificateType.WINNER,
      status: CertificateStatus.ISSUED,
      recipientName: 'Vikram Krishna',
      recipientEmail: participant1.email,
      pdfUrl: 'https://certificates.gdg-aditya.org/CERT-HV26-WIN-001.pdf',
      verificationHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      issuedAt: new Date()
    }
  });

  // 16. Seed Notifications & Preferences
  console.log('🔔 Seeding Notifications & Preferences...');
  await prisma.notificationPreference.create({
    data: {
      userId: participant1.id,
      emailNotifications: true,
      pushNotifications: true,
      eventUpdates: true,
      hackathonAlerts: true,
      marketing: false
    }
  });

  await prisma.notification.create({
    data: {
      userId: participant1.id,
      title: 'Congratulations! Hackverse 2026 Grand Winner',
      body: 'Your team Tech Titans Aditya secured 1st place in Aditya Hackverse 2026! Your certificate is ready for download.',
      category: NotificationCategory.HACKATHONS,
      linkUrl: '/certificates/CERT-HV26-WIN-001',
      isRead: false
    }
  });

  // 17. Seed Announcements
  console.log('📢 Seeding Announcements...');
  await prisma.announcement.create({
    data: {
      title: 'Aditya Hackverse 2026 Official Registration Open!',
      slug: 'hackverse-2026-registration-open',
      summary:
        'Registrations are now live for the biggest collegiate hackathon at Aditya University.',
      content: `# Welcome to Aditya Hackverse 2026!
      
We are thrilled to announce that registration is officially open for **Aditya Hackverse 2026**! 
Assemble your dream team, choose from 5 exciting tracks, and compete for ₹2,00,000+ in prizes.

### Key Highlights:
- 36 Hours of Non-stop Coding
- Direct Mentorship from Google Developers
- Free Meals, Swag Packs & Badges
- Certificates for all verified participants

Register now on the GDG Aditya University Portal!`,
      coverImageUrl: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?w=1200',
      status: AnnouncementStatus.PUBLISHED,
      isPinned: true,
      publishedAt: new Date(),
      createdById: organizerLead.id
    }
  });

  // 18. Seed Audit Logs
  console.log('🛡️ Seeding Audit Logs...');
  await prisma.auditLog.createMany({
    data: [
      {
        userId: organizerLead.id,
        action: 'EVENT_PUBLISHED',
        entityType: 'Event',
        entityId: hackathonEvent.id,
        ipAddress: '127.0.0.1',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        details: {
          eventTitle: hackathonEvent.title,
          status: 'REGISTRATION_OPEN'
        }
      },
      {
        userId: adminUser.id,
        action: 'JUDGING_SCORE_SUBMITTED',
        entityType: 'JudgingScore',
        entityId: techTitansTeam.id,
        ipAddress: '127.0.0.1',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        details: {
          teamName: techTitansTeam.name,
          scoreSummary: { totalScore: 96 }
        }
      }
    ]
  });

  console.log('✅ Database seeding completed successfully with 30+ relational models!');
}

main()
  .catch((e) => {
    console.error('❌ Database seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
