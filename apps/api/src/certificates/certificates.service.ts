import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Logger,
  Optional
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { PdfGeneratorService } from './pdf-generator.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CertificateType,
  CertificateStatus,
  UserRole,
  Prisma,
  NotificationCategory
} from '@prisma/client';
import {
  CreateCertificateTemplateDto,
  UpdateCertificateTemplateDto,
  IssueCertificatesDto,
  RevokeCertificateDto
} from './dto/certificates.dto';
import * as crypto from 'crypto';

@Injectable()
export class CertificatesService {
  private readonly logger = new Logger(CertificatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly pdfGenerator: PdfGeneratorService,
    @Optional() private readonly notificationsService?: NotificationsService
  ) {}

  /**
   * Helper to verify if user has permission to manage certificates for an event.
   */
  async assertCanManageEvent(eventId: string, userId: string, userRole: UserRole): Promise<any> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        title: true,
        slug: true,
        organizerId: true,
        status: true
      }
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    if (
      userRole !== UserRole.SUPER_ADMIN &&
      (userRole !== UserRole.ORGANIZER || event.organizerId !== userId)
    ) {
      throw new ForbiddenException(
        'You do not have permission to manage certificates for this event'
      );
    }

    return event;
  }

  // ===========================================================================
  // TEMPLATE MANAGEMENT
  // ===========================================================================

  async createTemplate(
    eventId: string,
    dto: CreateCertificateTemplateDto,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);

    const template = await this.prisma.certificateTemplate.create({
      data: {
        eventId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        templateData: dto.templateData
          ? (dto.templateData as Prisma.InputJsonValue)
          : Prisma.JsonNull
      }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'CERTIFICATE_TEMPLATE_CREATED',
        entityType: 'CertificateTemplate',
        entityId: template.id,
        userId,
        metadata: {
          eventId,
          name: template.name
        }
      }
    });

    return template;
  }

  async getTemplates(eventId: string, userId: string, userRole: UserRole): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);

    return this.prisma.certificateTemplate.findMany({
      where: { eventId },
      orderBy: { createdAt: 'desc' }
    });
  }

  async updateTemplate(
    eventId: string,
    templateId: string,
    dto: UpdateCertificateTemplateDto,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);

    const template = await this.prisma.certificateTemplate.findUnique({
      where: { id: templateId }
    });

    if (!template || template.eventId !== eventId) {
      throw new NotFoundException('Certificate template not found for this event');
    }

    const updated = await this.prisma.certificateTemplate.update({
      where: { id: templateId },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.templateData !== undefined
          ? {
              templateData: dto.templateData
                ? (dto.templateData as Prisma.InputJsonValue)
                : Prisma.JsonNull
            }
          : {})
      }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'CERTIFICATE_TEMPLATE_UPDATED',
        entityType: 'CertificateTemplate',
        entityId: updated.id,
        userId,
        metadata: {
          eventId,
          name: updated.name
        }
      }
    });

    return updated;
  }

  async deleteTemplate(
    eventId: string,
    templateId: string,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);

    const template = await this.prisma.certificateTemplate.findUnique({
      where: { id: templateId }
    });

    if (!template || template.eventId !== eventId) {
      throw new NotFoundException('Certificate template not found for this event');
    }

    await this.prisma.certificateTemplate.delete({
      where: { id: templateId }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'CERTIFICATE_TEMPLATE_DELETED',
        entityType: 'CertificateTemplate',
        entityId: templateId,
        userId,
        metadata: {
          eventId,
          name: template.name
        }
      }
    });

    return { success: true, message: 'Certificate template deleted successfully' };
  }

  // ===========================================================================
  // CERTIFICATE ISSUANCE & ELIGIBILITY RESOLUTION
  // ===========================================================================

  async issueCertificates(
    eventId: string,
    dto: IssueCertificatesDto,
    actorUserId: string,
    userRole: UserRole
  ): Promise<any> {
    const event = await this.assertCanManageEvent(eventId, actorUserId, userRole);

    let templateData: Record<string, any> | undefined = undefined;
    if (dto.templateId) {
      const template = await this.prisma.certificateTemplate.findUnique({
        where: { id: dto.templateId }
      });
      if (!template || template.eventId !== eventId) {
        throw new BadRequestException('Template does not belong to this event');
      }
      templateData = (template.templateData as Record<string, any>) || undefined;
    }

    // Resolve eligible recipient user IDs based on CertificateType
    const recipientUserIds = await this.resolveEligibleUserIds(eventId, dto.type, dto.userIds);

    if (!recipientUserIds || recipientUserIds.length === 0) {
      throw new BadRequestException(
        `No eligible users found for issuing ${dto.type} certificate in this event`
      );
    }

    const issuedCertificates: any[] = [];
    const skippedCertificates: string[] = [];

    for (const userId of recipientUserIds) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, email: true }
      });
      if (!user) continue;

      // Check existing certificate (idempotency check)
      const existing = await this.prisma.certificate.findUnique({
        where: {
          eventId_userId_type: {
            eventId,
            userId: user.id,
            type: dto.type
          }
        },
        include: {
          user: { select: { id: true, name: true, email: true } },
          event: { select: { id: true, title: true } }
        }
      });

      if (existing) {
        skippedCertificates.push(user.id);
        issuedCertificates.push(existing);
        continue;
      }

      // Generate cryptographically safe token & number
      const verificationToken = crypto.randomBytes(32).toString('hex');
      const certRand = crypto.randomBytes(4).toString('hex').toUpperCase();
      const slugPrefix = (event.slug || 'EVENT')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 10);
      const certificateNumber = `CERT-${new Date().getFullYear()}-${slugPrefix}-${certRand}`;

      // Transaction with advisory locking to handle concurrent issuance safely
      const cert = await this.prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`cert:${eventId}:${user.id}:${dto.type}`}))`;

          const checkInside = await tx.certificate.findUnique({
            where: {
              eventId_userId_type: {
                eventId,
                userId: user.id,
                type: dto.type
              }
            },
            include: {
              user: { select: { id: true, name: true, email: true } },
              event: { select: { id: true, title: true } }
            }
          });

          if (checkInside) {
            return checkInside;
          }

          const created = await tx.certificate.create({
            data: {
              eventId,
              userId: user.id,
              templateId: dto.templateId || null,
              type: dto.type,
              status: CertificateStatus.ISSUED,
              certificateNumber,
              verificationToken,
              issuedAt: new Date()
            },
            include: {
              user: { select: { id: true, name: true, email: true } },
              event: { select: { id: true, title: true } }
            }
          });

          // Generate PDF Buffer
          let pdfUrl: string | null = null;
          try {
            const pdfBuffer = await this.pdfGenerator.generateCertificatePdf({
              recipientName: user.name,
              eventTitle: event.title,
              certificateType: dto.type,
              certificateNumber: created.certificateNumber,
              issueDate: created.issuedAt || new Date(),
              templateData
            });

            pdfUrl = await this.storageService.uploadCertificatePdfBuffer(
              eventId,
              created.id,
              pdfBuffer
            );

            await tx.certificate.update({
              where: { id: created.id },
              data: { pdfUrl }
            });
            created.pdfUrl = pdfUrl;
          } catch (err) {
            this.logger.warn(`PDF upload fallback for cert ${created.id}: ${err}`);
            pdfUrl = `/api/certificates/${created.id}/pdf`;
            await tx.certificate.update({
              where: { id: created.id },
              data: { pdfUrl }
            });
            created.pdfUrl = pdfUrl;
          }

          return created;
        },
        {
          isolationLevel: 'ReadCommitted' as unknown as never,
          timeout: 10000
        }
      );

      issuedCertificates.push(cert);

      if (this.notificationsService && cert?.userId) {
        void this.notificationsService
          .send({
            userId: cert.userId,
            title: 'Certificate Issued',
            message: `Your ${cert.type} certificate for ${event.title} has been issued.`,
            category: NotificationCategory.EVENTS,
            eventId,
            actionUrl: `/certificates/${cert.id}`
          })
          .catch((err) =>
            this.logger.warn(`Failed to send certificate issuance notification: ${err.message}`)
          );
      }
    }

    await this.prisma.auditLog.create({
      data: {
        action: recipientUserIds.length > 1 ? 'CERTIFICATES_BULK_ISSUED' : 'CERTIFICATE_ISSUED',
        entityType: 'Certificate',
        entityId: eventId,
        userId: actorUserId,
        metadata: {
          eventId,
          type: dto.type,
          issuedCount: issuedCertificates.length,
          skippedCount: skippedCertificates.length
        }
      }
    });

    return {
      success: true,
      message: `Issued ${issuedCertificates.length} certificates for ${dto.type}`,
      totalIssued: issuedCertificates.length,
      skippedDuplicates: skippedCertificates.length,
      certificates: issuedCertificates.map((c) => ({
        id: c.id,
        certificateNumber: c.certificateNumber,
        verificationToken: c.verificationToken,
        type: c.type,
        status: c.status,
        issuedAt: c.issuedAt,
        pdfUrl: c.pdfUrl,
        user: c.user
      }))
    };
  }

  private async resolveEligibleUserIds(
    eventId: string,
    type: CertificateType,
    explicitUserIds?: string[]
  ): Promise<string[]> {
    if (explicitUserIds && explicitUserIds.length > 0) {
      return explicitUserIds;
    }

    switch (type) {
      case CertificateType.PARTICIPATION: {
        const registrations = await this.prisma.registration.findMany({
          where: {
            eventId,
            status: 'CONFIRMED',
            userId: { not: null }
          },
          select: { userId: true }
        });
        return registrations.map((r) => r.userId).filter((id): id is string => Boolean(id));
      }

      case CertificateType.WINNER: {
        const winningResult = await this.prisma.eventResult.findFirst({
          where: { eventId, isFinalized: true, rank: 1 },
          include: {
            team: {
              include: {
                members: { select: { userId: true } }
              }
            }
          }
        });
        if (!winningResult || !winningResult.team) return [];
        return winningResult.team.members.map((m) => m.userId);
      }

      case CertificateType.RUNNER_UP: {
        const runnerUpResults = await this.prisma.eventResult.findMany({
          where: { eventId, isFinalized: true, rank: { gt: 1 } },
          include: {
            team: {
              include: {
                members: { select: { userId: true } }
              }
            }
          }
        });
        const ids: string[] = [];
        for (const res of runnerUpResults) {
          if (res.team?.members) {
            ids.push(...res.team.members.map((m) => m.userId));
          }
        }
        return Array.from(new Set(ids));
      }

      case CertificateType.JUDGE: {
        const judges = await this.prisma.judge.findMany({
          where: { eventId },
          select: { userId: true }
        });
        return judges.map((j) => j.userId);
      }

      case CertificateType.ORGANIZER: {
        const event = await this.prisma.event.findUnique({
          where: { id: eventId },
          select: { organizerId: true }
        });
        return event ? [event.organizerId] : [];
      }

      case CertificateType.SPEAKER: {
        const eventSpeakers = await this.prisma.eventSpeaker.findMany({
          where: { eventId },
          include: { speaker: { select: { email: true } } }
        });
        const emails = eventSpeakers
          .map((es) => es.speaker?.email)
          .filter((e): e is string => Boolean(e));
        if (emails.length === 0) return [];

        const users = await this.prisma.user.findMany({
          where: { email: { in: emails } },
          select: { id: true }
        });
        return users.map((u) => u.id);
      }

      case CertificateType.MENTOR: {
        const eventMentors = await this.prisma.eventMentor.findMany({
          where: { eventId },
          include: { mentor: { select: { email: true } } }
        });
        const emails = eventMentors
          .map((em) => em.mentor?.email)
          .filter((e): e is string => Boolean(e));
        if (emails.length === 0) return [];

        const users = await this.prisma.user.findMany({
          where: { email: { in: emails } },
          select: { id: true }
        });
        return users.map((u) => u.id);
      }

      case CertificateType.VOLUNTEER:
      case CertificateType.SPECIAL:
      default:
        return [];
    }
  }

  // ===========================================================================
  // REVOCATION & VERIFICATION
  // ===========================================================================

  async revokeCertificate(
    certificateId: string,
    dto: RevokeCertificateDto,
    actorUserId: string,
    userRole: UserRole
  ): Promise<any> {
    const cert = await this.prisma.certificate.findUnique({
      where: { id: certificateId }
    });

    if (!cert) {
      throw new NotFoundException('Certificate not found');
    }

    await this.assertCanManageEvent(cert.eventId, actorUserId, userRole);

    if (cert.status === CertificateStatus.REVOKED) {
      throw new BadRequestException('Certificate is already revoked');
    }

    const updated = await this.prisma.certificate.update({
      where: { id: certificateId },
      data: {
        status: CertificateStatus.REVOKED,
        revokedAt: new Date()
      }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'CERTIFICATE_REVOKED',
        entityType: 'Certificate',
        entityId: certificateId,
        userId: actorUserId,
        metadata: {
          eventId: cert.eventId,
          certificateNumber: cert.certificateNumber,
          reason: dto.reason?.trim() || 'Revoked by administrator'
        }
      }
    });

    return {
      success: true,
      message: 'Certificate revoked successfully',
      certificate: updated
    };
  }

  async verifyCertificateByToken(token: string): Promise<any> {
    if (!token || typeof token !== 'string') {
      return {
        isValid: false,
        message: 'Invalid verification token',
        certificate: null
      };
    }

    const cert = await this.prisma.certificate.findUnique({
      where: { verificationToken: token.trim() },
      include: {
        user: { select: { name: true } },
        event: { select: { title: true } }
      }
    });

    if (!cert) {
      return {
        isValid: false,
        message: 'Invalid or non-existent verification token',
        certificate: null
      };
    }

    if (cert.status === CertificateStatus.REVOKED) {
      return {
        isValid: false,
        status: 'REVOKED',
        message: 'This certificate has been revoked and is no longer valid',
        certificate: {
          certificateNumber: cert.certificateNumber,
          recipientName: cert.user?.name || 'Attendee',
          eventTitle: cert.event?.title || 'Event',
          type: cert.type,
          status: CertificateStatus.REVOKED,
          issuedAt: cert.issuedAt,
          revokedAt: cert.revokedAt
        }
      };
    }

    return {
      isValid: true,
      status: 'ISSUED',
      message: 'Certificate is valid and authentic',
      certificate: {
        certificateNumber: cert.certificateNumber,
        recipientName: cert.user?.name || 'Attendee',
        eventTitle: cert.event?.title || 'Event',
        type: cert.type,
        status: CertificateStatus.ISSUED,
        issuedAt: cert.issuedAt,
        pdfUrl: cert.pdfUrl
      }
    };
  }

  async getMyCertificates(userId: string): Promise<any> {
    const certs = await this.prisma.certificate.findMany({
      where: { userId },
      include: {
        event: {
          select: { id: true, title: true, slug: true, coverImage: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return certs.map((c) => ({
      id: c.id,
      certificateNumber: c.certificateNumber,
      verificationToken: c.verificationToken,
      type: c.type,
      status: c.status,
      issuedAt: c.issuedAt,
      revokedAt: c.revokedAt,
      pdfUrl: c.pdfUrl,
      event: c.event
    }));
  }

  async getEventCertificates(eventId: string, userId: string, userRole: UserRole): Promise<any> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId }
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    const isManager =
      userRole === UserRole.SUPER_ADMIN ||
      (userRole === UserRole.ORGANIZER && event.organizerId === userId);

    const certs = await this.prisma.certificate.findMany({
      where: {
        eventId,
        ...(isManager ? {} : { userId })
      },
      include: {
        user: { select: { id: true, name: true, email: true, profilePhoto: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    return certs.map((c) => ({
      id: c.id,
      certificateNumber: c.certificateNumber,
      verificationToken: isManager || c.userId === userId ? c.verificationToken : null,
      type: c.type,
      status: c.status,
      issuedAt: c.issuedAt,
      revokedAt: c.revokedAt,
      pdfUrl: c.pdfUrl,
      user: c.user
    }));
  }
}
