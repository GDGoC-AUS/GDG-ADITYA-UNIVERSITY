import { Injectable } from '@nestjs/common';
import { EventStatus, RegistrationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../auth/email.service';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly emailService: EmailService
  ) {}

  async getOverview() {
    const now = new Date();
    const publishedStatuses: EventStatus[] = [
      EventStatus.PUBLISHED,
      EventStatus.REGISTRATION_OPEN,
      EventStatus.REGISTRATION_CLOSED,
      EventStatus.ONGOING,
      EventStatus.COMPLETED
    ];

    const [
      totalPublishedEvents,
      upcomingEvents,
      totalRegistrations,
      confirmedRegistrations,
      waitlistedRegistrations,
      checkedInCount,
      teamCount,
      projectCount,
      articleCount,
      unreadMessages,
      recentRegistrations,
      recentActivity,
      eventsSummary
    ] = await Promise.all([
      this.prisma.event.count({
        where: { archivedAt: null, status: { in: publishedStatuses } }
      }),
      this.prisma.event.count({
        where: {
          archivedAt: null,
          status: { in: [EventStatus.PUBLISHED, EventStatus.REGISTRATION_OPEN, EventStatus.ONGOING] },
          OR: [{ startDate: { gte: now } }, { startDate: null }]
        }
      }),
      this.prisma.registration.count({
        where: { status: { not: RegistrationStatus.CANCELLED } }
      }),
      this.prisma.registration.count({
        where: { status: RegistrationStatus.CONFIRMED }
      }),
      this.prisma.registration.count({
        where: { status: RegistrationStatus.WAITLISTED }
      }),
      this.prisma.registration.count({
        where: { checkedInAt: { not: null } }
      }),
      this.prisma.chapterMember.count({ where: { isActive: true } }),
      this.prisma.project.count({ where: { isPublished: true } }),
      this.prisma.article.count(),
      this.prisma.contactMessage.count({ where: { status: 'NEW' } }),
      this.prisma.registration.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          registrationNumber: true,
          fullName: true,
          email: true,
          department: true,
          academicYear: true,
          status: true,
          checkedInAt: true,
          createdAt: true,
          event: { select: { id: true, title: true, slug: true } },
          user: { select: { name: true, email: true } }
        }
      }),
      this.auditService.recent(12),
      this.prisma.event.findMany({
        where: { archivedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: {
          id: true,
          title: true,
          capacity: true,
          status: true,
          _count: {
            select: {
              registrations: { where: { status: { in: [RegistrationStatus.CONFIRMED, RegistrationStatus.PENDING] } } }
            }
          }
        }
      })
    ]);

    return {
      metrics: {
        totalPublishedEvents,
        upcomingEvents,
        totalRegistrations,
        confirmedRegistrations,
        waitlistedRegistrations,
        checkedInCount,
        teamCount,
        projectCount,
        articleCount,
        unreadMessages
      },
      recentRegistrations: recentRegistrations.map((r) => ({
        id: r.id,
        registrationNumber: r.registrationNumber,
        name: r.fullName || r.user?.name || 'Attendee',
        email: r.email || r.user?.email || '',
        department: r.department,
        academicYear: r.academicYear,
        status: r.status,
        checkedInAt: r.checkedInAt,
        createdAt: r.createdAt,
        event: r.event
      })),
      recentActivity,
      registrationByEvent: eventsSummary.map((e) => ({
        id: e.id,
        title: e.title,
        status: e.status,
        capacity: e.capacity,
        registered: e._count.registrations
      }))
    };
  }

  getEmailLogs() {
    return this.prisma.emailDeliveryLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50
    });
  }

  retryFailedEmails() {
    return this.emailService.retryFailed(25);
  }
}
