import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
  Optional
} from '@nestjs/common';
import {
  CertificateStatus,
  CertificateType,
  NotificationCategory,
  UserRole
} from '@gdg/types';
import { PostgresService } from '../database/postgres.service';
import { StorageService } from '../storage/storage.service';
import { PdfGeneratorService } from './pdf-generator.service';
import { NotificationsService } from '../notifications/notifications.service';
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
    private readonly db: PostgresService,
    private readonly storageService: StorageService,
    private readonly pdfGenerator: PdfGeneratorService,
    @Optional() private readonly notificationsService?: NotificationsService
  ) {}

  async assertCanManageEvent(eventId: string, userId: string, userRole: UserRole): Promise<any> {
    const rows = await this.db.sql<
      Array<{ id: string; title: string; slug: string; organizerId: string; status: string }>
    >`
      SELECT id, title, slug, organizer_id AS "organizerId", status
      FROM events WHERE id = ${eventId} LIMIT 1
    `;
    const event = rows[0];
    if (!event) throw new NotFoundException('Event not found');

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

  async createTemplate(
    eventId: string,
    dto: CreateCertificateTemplateDto,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);

    const [template] = await this.db.sql<Array<{ id: string; name: string; [k: string]: unknown }>>`
      INSERT INTO certificate_templates (
        id, event_id, name, description, template_data, created_at, updated_at
      )
      VALUES (
        gen_random_uuid(),
        ${eventId},
        ${dto.name.trim()},
        ${dto.description?.trim() || null},
        ${dto.templateData ? this.db.json(dto.templateData) : null},
        NOW(),
        NOW()
      )
      RETURNING id, event_id AS "eventId", name, description, template_data AS "templateData",
                created_at AS "createdAt", updated_at AS "updatedAt"
    `;

    await this.db.sql`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, occurred_at)
      VALUES (
        gen_random_uuid(), 'CERTIFICATE_TEMPLATE_CREATED', 'CertificateTemplate',
        ${template.id}, ${userId}, ${this.db.json({ eventId, name: template.name })}, NOW()
      )
    `;

    return template;
  }

  async getTemplates(eventId: string, userId: string, userRole: UserRole): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);
    return this.db.sql`
      SELECT id, event_id AS "eventId", name, description, template_data AS "templateData",
             created_at AS "createdAt", updated_at AS "updatedAt"
      FROM certificate_templates
      WHERE event_id = ${eventId}
      ORDER BY created_at DESC
    `;
  }

  async updateTemplate(
    eventId: string,
    templateId: string,
    dto: UpdateCertificateTemplateDto,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);

    const rows = await this.db.sql<Array<{ id: string; eventId: string }>>`
      SELECT id, event_id AS "eventId" FROM certificate_templates WHERE id = ${templateId} LIMIT 1
    `;
    if (!rows[0] || rows[0].eventId !== eventId) {
      throw new NotFoundException('Certificate template not found for this event');
    }

    const [updated] = await this.db.sql<Array<{ id: string; name: string; [k: string]: unknown }>>`
      UPDATE certificate_templates
      SET
        name = ${dto.name ? dto.name.trim() : this.db.sql`name`},
        description = ${dto.description !== undefined ? dto.description?.trim() || null : this.db.sql`description`},
        template_data = ${
          dto.templateData !== undefined
            ? dto.templateData
              ? this.db.json(dto.templateData)
              : null
            : this.db.sql`template_data`
        },
        updated_at = NOW()
      WHERE id = ${templateId}
      RETURNING id, event_id AS "eventId", name, description, template_data AS "templateData",
                created_at AS "createdAt", updated_at AS "updatedAt"
    `;

    await this.db.sql`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, occurred_at)
      VALUES (
        gen_random_uuid(), 'CERTIFICATE_TEMPLATE_UPDATED', 'CertificateTemplate',
        ${updated.id}, ${userId}, ${this.db.json({ eventId, name: updated.name })}, NOW()
      )
    `;
    return updated;
  }

  async deleteTemplate(
    eventId: string,
    templateId: string,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    await this.assertCanManageEvent(eventId, userId, userRole);

    const rows = await this.db.sql<Array<{ id: string; eventId: string; name: string }>>`
      SELECT id, event_id AS "eventId", name FROM certificate_templates WHERE id = ${templateId} LIMIT 1
    `;
    if (!rows[0] || rows[0].eventId !== eventId) {
      throw new NotFoundException('Certificate template not found for this event');
    }

    await this.db.sql`DELETE FROM certificate_templates WHERE id = ${templateId}`;
    await this.db.sql`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, occurred_at)
      VALUES (
        gen_random_uuid(), 'CERTIFICATE_TEMPLATE_DELETED', 'CertificateTemplate',
        ${templateId}, ${userId}, ${this.db.json({ eventId, name: rows[0].name })}, NOW()
      )
    `;
    return { success: true, message: 'Certificate template deleted successfully' };
  }

  async issueCertificates(
    eventId: string,
    dto: IssueCertificatesDto,
    actorUserId: string,
    userRole: UserRole
  ): Promise<any> {
    const event = await this.assertCanManageEvent(eventId, actorUserId, userRole);

    let templateData: Record<string, any> | undefined;
    if (dto.templateId) {
      const tplRows = await this.db.sql<
        Array<{ id: string; eventId: string; templateData: Record<string, any> | null }>
      >`
        SELECT id, event_id AS "eventId", template_data AS "templateData"
        FROM certificate_templates WHERE id = ${dto.templateId} LIMIT 1
      `;
      if (!tplRows[0] || tplRows[0].eventId !== eventId) {
        throw new BadRequestException('Template does not belong to this event');
      }
      templateData = tplRows[0].templateData || undefined;
    }

    const recipientUserIds = await this.resolveEligibleUserIds(eventId, dto.type, dto.userIds);
    if (!recipientUserIds || recipientUserIds.length === 0) {
      throw new BadRequestException(
        `No eligible users found for issuing ${dto.type} certificate in this event`
      );
    }

    const issuedCertificates: any[] = [];
    const skippedCertificates: string[] = [];

    for (const userId of recipientUserIds) {
      const userRows = await this.db.sql<Array<{ id: string; name: string; email: string }>>`
        SELECT id, name, email FROM users WHERE id = ${userId} LIMIT 1
      `;
      const user = userRows[0];
      if (!user) continue;

      const existingRows = await this.db.sql<Record<string, unknown>[]>`
        SELECT id, certificate_number AS "certificateNumber", verification_token AS "verificationToken",
               type, status, issued_at AS "issuedAt", pdf_url AS "pdfUrl", user_id AS "userId"
        FROM certificates
        WHERE event_id = ${eventId} AND user_id = ${user.id} AND type::text = ${dto.type}
        LIMIT 1
      `;
      if (existingRows[0]) {
        skippedCertificates.push(user.id);
        issuedCertificates.push({ ...existingRows[0], user });
        continue;
      }

      const verificationToken = crypto.randomBytes(32).toString('hex');
      const certRand = crypto.randomBytes(4).toString('hex').toUpperCase();
      const slugPrefix = (event.slug || 'EVENT')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 10);
      const certificateNumber = `CERT-${new Date().getFullYear()}-${slugPrefix}-${certRand}`;

      const cert = await this.db.withTransaction(async (tx) => {
        await tx`SELECT pg_advisory_xact_lock(hashtext(${`cert:${eventId}:${user.id}:${dto.type}`}))`;

        const checkInside = await tx<
          Array<{
            id: string;
            certificateNumber: string;
            verificationToken: string;
            type: string;
            status: string;
            issuedAt: Date;
            pdfUrl: string | null;
            userId: string;
          }>
        >`
          SELECT id, certificate_number AS "certificateNumber", verification_token AS "verificationToken",
                 type, status, issued_at AS "issuedAt", pdf_url AS "pdfUrl", user_id AS "userId"
          FROM certificates
          WHERE event_id = ${eventId} AND user_id = ${user.id} AND type::text = ${dto.type}
          LIMIT 1
        `;
        if (checkInside[0]) {
          return { ...checkInside[0], user };
        }

        const [created] = await tx<
          Array<{
            id: string;
            certificateNumber: string;
            verificationToken: string;
            type: string;
            status: string;
            issuedAt: Date;
            pdfUrl: string | null;
            userId: string;
          }>
        >`
          INSERT INTO certificates (
            id, event_id, user_id, template_id, type, status,
            certificate_number, verification_token, issued_at, created_at, updated_at
          )
          VALUES (
            gen_random_uuid(), ${eventId}, ${user.id}, ${dto.templateId || null},
            ${dto.type}, ${CertificateStatus.ISSUED},
            ${certificateNumber}, ${verificationToken}, NOW(), NOW(), NOW()
          )
          RETURNING id, certificate_number AS "certificateNumber", verification_token AS "verificationToken",
                    type, status, issued_at AS "issuedAt", pdf_url AS "pdfUrl", user_id AS "userId"
        `;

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
        } catch (err) {
          this.logger.warn(`PDF upload fallback for cert ${created.id}: ${err}`);
          pdfUrl = `/api/certificates/${created.id}/pdf`;
        }

        await tx`UPDATE certificates SET pdf_url = ${pdfUrl}, updated_at = NOW() WHERE id = ${created.id}`;
        return { ...created, pdfUrl, user };
      });

      issuedCertificates.push(cert);

      if (this.notificationsService && cert?.userId) {
        void this.notificationsService
          .send({
            userId: String(cert.userId),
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

    await this.db.sql`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, occurred_at)
      VALUES (
        gen_random_uuid(),
        ${recipientUserIds.length > 1 ? 'CERTIFICATES_BULK_ISSUED' : 'CERTIFICATE_ISSUED'},
        'Certificate',
        ${eventId},
        ${actorUserId},
        ${this.db.json({
          eventId,
          type: dto.type,
          issuedCount: issuedCertificates.length,
          skippedCount: skippedCertificates.length
        })},
        NOW()
      )
    `;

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
    if (explicitUserIds && explicitUserIds.length > 0) return explicitUserIds;

    switch (type) {
      case CertificateType.PARTICIPATION: {
        const rows = await this.db.sql<Array<{ userId: string }>>`
          SELECT user_id AS "userId" FROM registrations
          WHERE event_id = ${eventId} AND status::text = 'CONFIRMED' AND user_id IS NOT NULL
        `;
        return rows.map((r) => r.userId);
      }
      case CertificateType.WINNER: {
        const rows = await this.db.sql<Array<{ userId: string }>>`
          SELECT tm.user_id AS "userId"
          FROM event_results er
          JOIN team_members tm ON tm.team_id = er.team_id
          WHERE er.event_id = ${eventId} AND er.is_finalized = true AND er.rank = 1
        `;
        return rows.map((r) => r.userId);
      }
      case CertificateType.RUNNER_UP: {
        const rows = await this.db.sql<Array<{ userId: string }>>`
          SELECT DISTINCT tm.user_id AS "userId"
          FROM event_results er
          JOIN team_members tm ON tm.team_id = er.team_id
          WHERE er.event_id = ${eventId} AND er.is_finalized = true AND er.rank > 1
        `;
        return rows.map((r) => r.userId);
      }
      case CertificateType.JUDGE: {
        const rows = await this.db.sql<Array<{ userId: string }>>`
          SELECT user_id AS "userId" FROM judges WHERE event_id = ${eventId}
        `;
        return rows.map((r) => r.userId);
      }
      case CertificateType.ORGANIZER: {
        const rows = await this.db.sql<Array<{ organizerId: string }>>`
          SELECT organizer_id AS "organizerId" FROM events WHERE id = ${eventId} LIMIT 1
        `;
        return rows[0] ? [rows[0].organizerId] : [];
      }
      case CertificateType.SPEAKER: {
        const rows = await this.db.sql<Array<{ id: string }>>`
          SELECT DISTINCT u.id
          FROM event_speakers es
          JOIN speakers s ON s.id = es.speaker_id
          JOIN users u ON u.email = s.email
          WHERE es.event_id = ${eventId} AND s.email IS NOT NULL
        `;
        return rows.map((r) => r.id);
      }
      case CertificateType.MENTOR: {
        const rows = await this.db.sql<Array<{ id: string }>>`
          SELECT DISTINCT u.id
          FROM event_mentors em
          JOIN mentors m ON m.id = em.mentor_id
          JOIN users u ON u.email = m.email
          WHERE em.event_id = ${eventId} AND m.email IS NOT NULL
        `;
        return rows.map((r) => r.id);
      }
      default:
        return [];
    }
  }

  async revokeCertificate(
    certificateId: string,
    dto: RevokeCertificateDto,
    actorUserId: string,
    userRole: UserRole
  ): Promise<any> {
    const rows = await this.db.sql<
      Array<{ id: string; eventId: string; status: string; certificateNumber: string }>
    >`
      SELECT id, event_id AS "eventId", status, certificate_number AS "certificateNumber"
      FROM certificates WHERE id = ${certificateId} LIMIT 1
    `;
    const cert = rows[0];
    if (!cert) throw new NotFoundException('Certificate not found');

    await this.assertCanManageEvent(cert.eventId, actorUserId, userRole);
    if (cert.status === CertificateStatus.REVOKED) {
      throw new BadRequestException('Certificate is already revoked');
    }

    const [updated] = await this.db.sql`
      UPDATE certificates
      SET status = ${CertificateStatus.REVOKED}, revoked_at = NOW(), updated_at = NOW()
      WHERE id = ${certificateId}
      RETURNING id, event_id AS "eventId", user_id AS "userId", certificate_number AS "certificateNumber",
                verification_token AS "verificationToken", type, status, pdf_url AS "pdfUrl",
                issued_at AS "issuedAt", revoked_at AS "revokedAt", updated_at AS "updatedAt"
    `;

    await this.db.sql`
      INSERT INTO audit_logs (id, action, entity_type, entity_id, user_id, metadata, occurred_at)
      VALUES (
        gen_random_uuid(), 'CERTIFICATE_REVOKED', 'Certificate', ${certificateId}, ${actorUserId},
        ${this.db.json({
          eventId: cert.eventId,
          certificateNumber: cert.certificateNumber,
          reason: dto.reason?.trim() || 'Revoked by administrator'
        })},
        NOW()
      )
    `;

    return { success: true, message: 'Certificate revoked successfully', certificate: updated };
  }

  async verifyCertificateByToken(token: string): Promise<any> {
    if (!token || typeof token !== 'string') {
      return { isValid: false, message: 'Invalid verification token', certificate: null };
    }

    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        c.certificate_number AS "certificateNumber", c.type, c.status,
        c.issued_at AS "issuedAt", c.revoked_at AS "revokedAt", c.pdf_url AS "pdfUrl",
        u.name AS "recipientName", e.title AS "eventTitle"
      FROM certificates c
      LEFT JOIN users u ON u.id = c.user_id
      LEFT JOIN events e ON e.id = c.event_id
      WHERE c.verification_token = ${token.trim()}
      LIMIT 1
    `;
    const cert = rows[0];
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
          recipientName: cert.recipientName || 'Attendee',
          eventTitle: cert.eventTitle || 'Event',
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
        recipientName: cert.recipientName || 'Attendee',
        eventTitle: cert.eventTitle || 'Event',
        type: cert.type,
        status: CertificateStatus.ISSUED,
        issuedAt: cert.issuedAt,
        pdfUrl: cert.pdfUrl
      }
    };
  }

  async getMyCertificates(userId: string): Promise<any> {
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        c.id, c.certificate_number AS "certificateNumber", c.verification_token AS "verificationToken",
        c.type, c.status, c.issued_at AS "issuedAt", c.revoked_at AS "revokedAt", c.pdf_url AS "pdfUrl",
        e.id AS "event__id", e.title AS "event__title", e.slug AS "event__slug", e.cover_image AS "event__coverImage"
      FROM certificates c
      JOIN events e ON e.id = c.event_id
      WHERE c.user_id = ${userId}
      ORDER BY c.created_at DESC
    `;

    return rows.map((r) => ({
      id: r.id,
      certificateNumber: r.certificateNumber,
      verificationToken: r.verificationToken,
      type: r.type,
      status: r.status,
      issuedAt: r.issuedAt,
      revokedAt: r.revokedAt,
      pdfUrl: r.pdfUrl,
      event: {
        id: r.event__id,
        title: r.event__title,
        slug: r.event__slug,
        coverImage: r.event__coverImage
      }
    }));
  }

  async getEventCertificates(eventId: string, userId: string, userRole: UserRole): Promise<any> {
    const eventRows = await this.db.sql<Array<{ id: string; organizerId: string }>>`
      SELECT id, organizer_id AS "organizerId" FROM events WHERE id = ${eventId} LIMIT 1
    `;
    const event = eventRows[0];
    if (!event) throw new NotFoundException('Event not found');

    const isManager =
      userRole === UserRole.SUPER_ADMIN ||
      (userRole === UserRole.ORGANIZER && event.organizerId === userId);

    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        c.id, c.certificate_number AS "certificateNumber", c.verification_token AS "verificationToken",
        c.type, c.status, c.issued_at AS "issuedAt", c.revoked_at AS "revokedAt", c.pdf_url AS "pdfUrl",
        c.user_id AS "userId",
        u.name AS "user__name", u.email AS "user__email", u.profile_photo AS "user__profilePhoto"
      FROM certificates c
      JOIN users u ON u.id = c.user_id
      WHERE c.event_id = ${eventId}
        AND (${isManager} = true OR c.user_id = ${userId})
      ORDER BY c.created_at DESC
    `;

    return rows.map((r) => ({
      id: r.id,
      certificateNumber: r.certificateNumber,
      verificationToken: isManager || r.userId === userId ? r.verificationToken : null,
      type: r.type,
      status: r.status,
      issuedAt: r.issuedAt,
      revokedAt: r.revokedAt,
      pdfUrl: r.pdfUrl,
      user: {
        id: r.userId,
        name: r.user__name,
        email: r.user__email,
        profilePhoto: r.user__profilePhoto
      }
    }));
  }
}
