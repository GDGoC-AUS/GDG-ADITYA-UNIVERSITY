import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Optional
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PostgresService } from '../database/postgres.service';
import { CreateEventDto, CreateEventLinkDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { EventMode, EventStatus, RegistrationStatus, UserRole } from '@gdg/types';
import { StorageService } from '../storage/storage.service';
import { EmailService } from '../auth/email.service';
import { renderSecurityNotificationEmail } from '../auth/email-templates';

const EVENT_COLS = `
  e.id, e.title, e.slug, e.description,
  e.short_description AS "shortDescription",
  e.event_type AS "eventType",
  e.status, e.mode,
  e.start_date AS "startDate",
  e.end_date AS "endDate",
  e.venue_text AS "venueText",
  e.registration_open_at AS "registrationOpenAt",
  e.registration_close_at AS "registrationCloseAt",
  e.capacity,
  e.capacity_type AS "capacityType",
  e.waitlist_enabled AS "waitlistEnabled",
  e.is_featured AS "isFeatured",
  e.published_at AS "publishedAt",
  e.cover_image AS "coverImage",
  e.banner_image AS "bannerImage",
  e.min_team_size AS "minTeamSize",
  e.max_team_size AS "maxTeamSize",
  e.archived_at AS "archivedAt",
  e.organizer_id AS "organizerId",
  e.venue_id AS "venueId",
  e.category_id AS "categoryId",
  e.created_at AS "createdAt",
  e.updated_at AS "updatedAt"
`;

@Injectable()
export class EventsService {
  constructor(
    private readonly db: PostgresService,
    @Optional() private readonly emailService?: EmailService
  ) {}

  private formatChangeDate(value: Date | string | null | undefined): string | undefined {
    if (!value) return undefined;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return undefined;
    return d.toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata'
    });
  }

  private normalizeIso(value: Date | string | null | undefined): string {
    if (!value) return '';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '' : d.toISOString();
  }

  private generateSlug(title: string): string {
    return title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 100);
  }

  private async ensureUniqueSlug(baseSlug: string, excludeId?: string): Promise<string> {
    let slug = baseSlug;
    let counter = 1;
    while (true) {
      const existing = await this.db.sql<Array<{ id: string }>>`
        SELECT id FROM events WHERE slug = ${slug} LIMIT 1
      `;
      if (!existing[0] || existing[0].id === excludeId) return slug;
      slug = `${baseSlug}-${counter++}`;
    }
  }

  private validateModeFields(
    _mode: string,
    _venueId: string | undefined,
    _venueText: string | undefined,
    _links: CreateEventLinkDto[]
  ): void {
    // Allow creating draft online/offline events before links/venues are finalized
  }

  private validateTeamSize(minTeamSize?: number, maxTeamSize?: number): void {
    if (minTeamSize && maxTeamSize && minTeamSize > maxTeamSize) {
      throw new BadRequestException('Minimum team size cannot exceed maximum team size');
    }
  }

  async assertCanManage(id: string, userId: string, userRole: UserRole): Promise<void> {
    const rows = await this.db.sql<Array<{ organizerId: string }>>`
      SELECT organizer_id AS "organizerId" FROM events WHERE id = ${id} LIMIT 1
    `;
    if (!rows[0]) throw new NotFoundException('Event not found');
    if (userRole !== UserRole.SUPER_ADMIN && rows[0].organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to manage this event');
    }
  }

  async setCoverImage(
    id: string,
    storagePath: string,
    userId: string,
    userRole: UserRole,
    storage: StorageService
  ): Promise<any> {
    await this.assertCanManage(id, userId, userRole);
    const storedFilename = storagePath.startsWith(`events/${id}/`)
      ? storagePath.slice(`events/${id}/`.length)
      : '';
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?:\.[a-z0-9]{1,10})?$/i.test(
        storedFilename
      )
    ) {
      throw new BadRequestException('Invalid event image path');
    }
    const [updated] = await this.db.sql`
      UPDATE events
      SET cover_image = ${storage.publicUrl('event-images', storagePath)}, updated_at = NOW()
      WHERE id = ${id}
      RETURNING ${this.db.sql.unsafe(EVENT_COLS.replaceAll('e.', ''))}
    `;
    return updated;
  }

  async create(dto: CreateEventDto, organizerId: string): Promise<any> {
    this.validateTeamSize(dto.minTeamSize, dto.maxTeamSize);
    const baseSlug = dto.slug || this.generateSlug(dto.title);
    const slug = await this.ensureUniqueSlug(baseSlug);
    this.validateModeFields(dto.mode, dto.venueId, dto.venueText, dto.links || []);

    return this.db.withTransaction(async (tx) => {
      const [created] = await tx<Record<string, unknown>[]>`
        INSERT INTO events (
          id, title, slug, short_description, description, event_type, mode, status,
          start_date, end_date, venue_text, category_id, waitlist_enabled,
          registration_open_at, registration_close_at, capacity, capacity_type,
          is_featured, cover_image, banner_image, min_team_size, max_team_size,
          organizer_id, venue_id, created_at, updated_at
        )
        VALUES (
          gen_random_uuid(),
          ${dto.title},
          ${slug},
          ${dto.shortDescription ?? null},
          ${dto.description ?? null},
          ${dto.eventType},
          ${dto.mode},
          ${EventStatus.DRAFT},
          ${dto.startDate ?? null},
          ${dto.endDate ?? null},
          ${dto.venueText?.trim() || null},
          ${dto.categoryId || null},
          ${dto.waitlistEnabled || false},
          ${dto.registrationOpenAt ?? null},
          ${dto.registrationCloseAt ?? null},
          ${dto.capacity ?? null},
          ${dto.capacityType || 'PARTICIPANTS'},
          ${dto.isFeatured || false},
          ${dto.coverImage ?? null},
          ${dto.bannerImage ?? null},
          ${dto.minTeamSize ?? null},
          ${dto.maxTeamSize ?? null},
          ${organizerId},
          ${dto.venueId || null},
          NOW(),
          NOW()
        )
        RETURNING ${tx.unsafe(EVENT_COLS.replaceAll('e.', ''))}
      `;

      if (dto.links && dto.links.length > 0) {
        for (let i = 0; i < dto.links.length; i++) {
          const link = dto.links[i];
          await tx`
            INSERT INTO event_links (id, event_id, label, url, type, sort_order, created_at)
            VALUES (gen_random_uuid(), ${String(created.id)}, ${link.label}, ${link.url}, ${link.type ?? null}, ${i}, NOW())
          `;
        }
      }

      const [organizer] =
        await tx`SELECT id, name, email, role FROM users WHERE id = ${organizerId} LIMIT 1`;
      const venue = created.venueId
        ? ((await tx`SELECT * FROM venues WHERE id = ${String(created.venueId)} LIMIT 1`)[0] ??
          null)
        : null;

      return { ...created, organizer: organizer ?? null, venue };
    });
  }

  async update(id: string, dto: UpdateEventDto, userId: string, userRole: UserRole): Promise<any> {
    const existingRows = await this.db.sql<
      Array<{
        id: string;
        title: string;
        slug: string;
        organizerId: string;
        status: EventStatus;
        mode: string | null;
        startDate: Date | null;
        endDate: Date | null;
        venueText: string | null;
        venueId: string | null;
        archivedAt: Date | null;
      }>
    >`
      SELECT
        id, title, slug, organizer_id AS "organizerId", status, mode,
        start_date AS "startDate", end_date AS "endDate",
        venue_text AS "venueText", venue_id AS "venueId", archived_at AS "archivedAt"
      FROM events
      WHERE id = ${id}
      LIMIT 1
    `;
    const existing = existingRows[0];
    if (!existing) throw new NotFoundException('Event not found');
    if (userRole !== UserRole.SUPER_ADMIN && existing.organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to edit this event');
    }

    if (
      dto.startDate &&
      dto.endDate &&
      new Date(dto.endDate).getTime() < new Date(dto.startDate).getTime()
    ) {
      throw new BadRequestException('Event end date must be after start date.');
    }

    if (dto.minTeamSize !== undefined || dto.maxTeamSize !== undefined) {
      this.validateTeamSize(dto.minTeamSize, dto.maxTeamSize);
    }

    let slug: string | undefined;
    if (dto.title || dto.slug) {
      const baseSlug = dto.slug || (dto.title ? this.generateSlug(dto.title) : undefined);
      if (baseSlug) slug = await this.ensureUniqueSlug(baseSlug, id);
    }

    const updated = await this.db.withTransaction(async (tx) => {
      const [row] = await tx<Record<string, unknown>[]>`
        UPDATE events
        SET
          title = ${dto.title ?? tx`title`},
          slug = ${slug ?? tx`slug`},
          short_description = ${dto.shortDescription !== undefined ? dto.shortDescription : tx`short_description`},
          description = ${dto.description !== undefined ? dto.description : tx`description`},
          event_type = ${dto.eventType ?? tx`event_type`},
          mode = ${dto.mode ?? tx`mode`},
          start_date = ${dto.startDate !== undefined ? dto.startDate : tx`start_date`},
          end_date = ${dto.endDate !== undefined ? dto.endDate : tx`end_date`},
          venue_text = ${dto.venueText !== undefined ? dto.venueText?.trim() || null : tx`venue_text`},
          category_id = ${dto.categoryId !== undefined ? dto.categoryId || null : tx`category_id`},
          waitlist_enabled = ${dto.waitlistEnabled !== undefined ? dto.waitlistEnabled : tx`waitlist_enabled`},
          registration_open_at = ${dto.registrationOpenAt !== undefined ? dto.registrationOpenAt : tx`registration_open_at`},
          registration_close_at = ${dto.registrationCloseAt !== undefined ? dto.registrationCloseAt : tx`registration_close_at`},
          capacity = ${dto.capacity !== undefined ? dto.capacity : tx`capacity`},
          capacity_type = ${dto.capacityType ?? tx`capacity_type`},
          is_featured = ${dto.isFeatured !== undefined ? dto.isFeatured : tx`is_featured`},
          cover_image = ${dto.coverImage !== undefined ? dto.coverImage?.trim() || null : tx`cover_image`},
          banner_image = ${dto.bannerImage !== undefined ? dto.bannerImage?.trim() || null : tx`banner_image`},
          min_team_size = ${dto.minTeamSize !== undefined ? dto.minTeamSize : tx`min_team_size`},
          max_team_size = ${dto.maxTeamSize !== undefined ? dto.maxTeamSize : tx`max_team_size`},
          venue_id = ${dto.venueId !== undefined ? dto.venueId : tx`venue_id`},
          updated_at = NOW()
        WHERE id = ${id}
        RETURNING ${tx.unsafe(EVENT_COLS.replaceAll('e.', ''))}
      `;

      // Detect meaningful public logistics changes and enqueue individual deduplicated notifications
      const notifyStatuses: EventStatus[] = [
        EventStatus.PUBLISHED,
        EventStatus.REGISTRATION_OPEN,
        EventStatus.REGISTRATION_CLOSED,
        EventStatus.ONGOING
      ];
      if (
        this.emailService &&
        typeof this.emailService.enqueue === 'function' &&
        !existing.archivedAt &&
        notifyStatuses.includes(existing.status)
      ) {
        const changes: Array<{ field: string; from?: string; to: string }> = [];
        const oldStartIso = this.normalizeIso(existing.startDate);
        const newStartIso = this.normalizeIso(row.startDate as Date | string | null);
        if (oldStartIso !== newStartIso) {
          changes.push({
            field: 'Start Date & Time',
            from: this.formatChangeDate(existing.startDate),
            to: this.formatChangeDate(row.startDate as Date | string | null) || 'To be announced'
          });
        }

        const oldEndIso = this.normalizeIso(existing.endDate);
        const newEndIso = this.normalizeIso(row.endDate as Date | string | null);
        if (oldEndIso !== newEndIso) {
          changes.push({
            field: 'End Date & Time',
            from: this.formatChangeDate(existing.endDate),
            to: this.formatChangeDate(row.endDate as Date | string | null) || 'To be announced'
          });
        }

        const oldVenueText = (existing.venueText || '').trim();
        const newVenueText = (typeof row.venueText === 'string' ? row.venueText : '').trim();
        const oldVenueId = existing.venueId || '';
        const newVenueId = typeof row.venueId === 'string' ? row.venueId : '';
        if (oldVenueText !== newVenueText || oldVenueId !== newVenueId) {
          const resolveVenueName = async (vid: string) => {
            if (!vid) return '';
            const vRows = await tx<Array<{ name: string }>>`
              SELECT name FROM venues WHERE id = ${vid} LIMIT 1
            `;
            return vRows[0]?.name || '';
          };
          const [oldVenueName, newVenueName] = await Promise.all([
            oldVenueId ? resolveVenueName(oldVenueId) : Promise.resolve(''),
            newVenueId ? resolveVenueName(newVenueId) : Promise.resolve('')
          ]);
          const oldDisplay = oldVenueText || oldVenueName || undefined;
          const newDisplay = newVenueText || newVenueName || 'To be announced';
          changes.push({ field: 'Venue', from: oldDisplay, to: newDisplay });
        }

        const oldMode = existing.mode || '';
        const newMode = typeof row.mode === 'string' ? row.mode : '';
        if (oldMode !== newMode) {
          changes.push({
            field: 'Event Mode',
            from: oldMode || undefined,
            to: newMode || 'Not specified'
          });
        }

        if (changes.length > 0) {
          const digest = crypto
            .createHash('sha256')
            .update(
              JSON.stringify({
                eventId: id,
                start: newStartIso,
                end: newEndIso,
                venueText: newVenueText,
                venueId: newVenueId,
                mode: newMode
              })
            )
            .digest('hex')
            .slice(0, 12);

          const activeRegs = await tx<
            Array<{ id: string; email: string | null; name: string | null }>
          >`
            SELECT
              r.id,
              COALESCE(r.email, u.email) AS email,
              COALESCE(r.full_name, u.name, 'Attendee') AS name
            FROM registrations r
            LEFT JOIN users u ON u.id = r.user_id
            WHERE r.event_id = ${id}
              AND r.status::text = ANY(${[
                RegistrationStatus.CONFIRMED,
                RegistrationStatus.PENDING,
                RegistrationStatus.WAITLISTED
              ]})
              AND COALESCE(r.email, u.email) IS NOT NULL
            ORDER BY r.created_at ASC
          `;

          for (const reg of activeRegs) {
            if (!reg.email) continue;
            await this.emailService.enqueue(
              this.emailService.buildEventUpdatedOptions({
                to: reg.email,
                name: reg.name || 'Attendee',
                eventTitle: String(row.title || existing.title),
                eventId: id,
                registrationId: reg.id,
                changeDigest: digest,
                changes,
                eventDate: (row.startDate as Date | string | null) ?? null,
                venue: newVenueText || undefined,
                eventMode: newMode || undefined,
                eventSlug: String(row.slug || existing.slug)
              }),
              tx
            );
          }
        }
      }

      return row;
    });

    if (this.emailService && typeof this.emailService.triggerOutboxFlush === 'function') {
      this.emailService.triggerOutboxFlush();
    }

    const [organizer, venueRows, links] = await Promise.all([
      this.db
        .sql`SELECT id, name, email, role FROM users WHERE id = ${String(updated.organizerId)} LIMIT 1`,
      updated.venueId
        ? this.db
            .sql`SELECT id, name, address, building, room, floor, directions, maps_url AS "mapsUrl", capacity FROM venues WHERE id = ${String(updated.venueId)} LIMIT 1`
        : Promise.resolve([]),
      this.db
        .sql`SELECT id, label, url, type, sort_order AS "sortOrder", event_id AS "eventId", created_at AS "createdAt" FROM event_links WHERE event_id = ${id} ORDER BY sort_order ASC`
    ]);

    return { ...updated, organizer: organizer[0] ?? null, venue: venueRows[0] ?? null, links };
  }

  private async loadGalleries(eventId: string) {
    const galleries = await this.db.sql<Array<{ id: string; [key: string]: unknown }>>`
      SELECT id, title, description, sort_order AS "sortOrder", event_id AS "eventId", created_at AS "createdAt", updated_at AS "updatedAt"
      FROM event_galleries
      WHERE event_id = ${eventId}
      ORDER BY sort_order ASC
    `;
    if (galleries.length === 0) return [];
    const galleryIds = galleries.map((g) => g.id);
    const images = await this.db.sql<Array<{ galleryId: string; [key: string]: unknown }>>`
      SELECT id, image_url AS "imageUrl", thumbnail_url AS "thumbnailUrl", alt_text AS "altText",
             caption, sort_order AS "sortOrder", width, height, file_size AS "fileSize",
             mime_type AS "mimeType", gallery_id AS "galleryId", created_at AS "createdAt"
      FROM gallery_images
      WHERE gallery_id = ANY(${galleryIds})
      ORDER BY sort_order ASC
    `;
    const byGallery = new Map<string, unknown[]>();
    for (const img of images) {
      const list = byGallery.get(img.galleryId) ?? [];
      list.push(img);
      byGallery.set(img.galleryId, list);
    }
    return galleries.map((g) => ({ ...g, images: byGallery.get(g.id) ?? [] }));
  }

  async findBySlug(slug: string): Promise<any> {
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT ${this.db.sql.unsafe(EVENT_COLS)}
      FROM events e
      WHERE e.slug = ${slug}
      LIMIT 1
    `;
    const event = rows[0];
    const allowedStatuses: EventStatus[] = [
      EventStatus.PUBLISHED,
      EventStatus.REGISTRATION_OPEN,
      EventStatus.REGISTRATION_CLOSED,
      EventStatus.ONGOING,
      EventStatus.COMPLETED
    ];
    if (!event || event.archivedAt || !allowedStatuses.includes(event.status as EventStatus)) {
      throw new NotFoundException('Event not found');
    }

    const eventId = String(event.id);
    const [
      organizerRows,
      venueRows,
      categoryRows,
      links,
      schedules,
      speakerRows,
      mentorRows,
      galleries,
      regCountRows
    ] = await Promise.all([
      this.db.sql`SELECT id, name FROM users WHERE id = ${String(event.organizerId)} LIMIT 1`,
      event.venueId
        ? this.db
            .sql`SELECT id, name, address, building, room, floor, directions, maps_url AS "mapsUrl", capacity FROM venues WHERE id = ${String(event.venueId)} LIMIT 1`
        : Promise.resolve([]),
      event.categoryId
        ? this.db
            .sql`SELECT id, name, slug, description, color, sort_order AS "sortOrder" FROM event_categories WHERE id = ${String(event.categoryId)} LIMIT 1`.catch(
            () => []
          )
        : Promise.resolve([]),
      this.db
        .sql`SELECT id, label, url, type, sort_order AS "sortOrder", event_id AS "eventId", created_at AS "createdAt" FROM event_links WHERE event_id = ${eventId} ORDER BY sort_order ASC`,
      this.db
        .sql`SELECT id, title, description, start_time AS "startTime", end_time AS "endTime", location, sort_order AS "sortOrder", event_id AS "eventId" FROM event_schedules WHERE event_id = ${eventId} ORDER BY start_time ASC`,
      this.db.sql`
          SELECT es.id, es.topic, es.sort_order AS "sortOrder", es.event_id AS "eventId", es.speaker_id AS "speakerId",
                 s.name, s.email, s.bio, s.photo, s.designation, s.company,
                 s.website_url AS "websiteUrl", s.linkedin_url AS "linkedinUrl", s.twitter_url AS "twitterUrl", s.github_url AS "githubUrl"
          FROM event_speakers es
          JOIN speakers s ON s.id = es.speaker_id
          WHERE es.event_id = ${eventId}
          ORDER BY es.sort_order ASC
        `,
      this.db.sql`
          SELECT em.id, em.sort_order AS "sortOrder", em.event_id AS "eventId", em.mentor_id AS "mentorId",
                 m.name, m.email, m.bio, m.photo, m.designation, m.company,
                 m.website_url AS "websiteUrl", m.linkedin_url AS "linkedinUrl", m.twitter_url AS "twitterUrl", m.github_url AS "githubUrl"
          FROM event_mentors em
          JOIN mentors m ON m.id = em.mentor_id
          WHERE em.event_id = ${eventId}
          ORDER BY em.sort_order ASC
        `,
      this.loadGalleries(eventId),
      this.db.sql<Array<{ count: number }>>`
          SELECT COUNT(*)::int AS count FROM registrations
          WHERE event_id = ${eventId} AND status::text = ANY(${['CONFIRMED', 'PENDING']})
        `
    ]);

    return {
      ...event,
      organizer: organizerRows[0] ?? null,
      venue: venueRows[0] ?? null,
      category: categoryRows[0] ?? null,
      links,
      schedules,
      eventSpeakers: speakerRows.map((s) => ({
        id: s.id,
        topic: s.topic,
        sortOrder: s.sortOrder,
        eventId: s.eventId,
        speakerId: s.speakerId,
        speaker: {
          id: s.speakerId,
          name: s.name,
          email: s.email,
          bio: s.bio,
          photo: s.photo,
          designation: s.designation,
          company: s.company,
          websiteUrl: s.websiteUrl,
          linkedinUrl: s.linkedinUrl,
          twitterUrl: s.twitterUrl,
          githubUrl: s.githubUrl
        }
      })),
      eventMentors: mentorRows.map((m) => ({
        id: m.id,
        sortOrder: m.sortOrder,
        eventId: m.eventId,
        mentorId: m.mentorId,
        mentor: {
          id: m.mentorId,
          name: m.name,
          email: m.email,
          bio: m.bio,
          photo: m.photo,
          designation: m.designation,
          company: m.company,
          websiteUrl: m.websiteUrl,
          linkedinUrl: m.linkedinUrl,
          twitterUrl: m.twitterUrl,
          githubUrl: m.githubUrl
        }
      })),
      galleries,
      _count: { registrations: regCountRows[0]?.count ?? 0 }
    };
  }

  async search(params: {
    search?: string;
    eventType?: string;
    mode?: string;
    status?: string;
    upcoming?: boolean;
    timeframe?: 'upcoming' | 'past';
    page?: number;
    limit?: number;
  }): Promise<any> {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(50, Math.max(1, params.limit || 20));
    const skip = (page - 1) * limit;

    if (params.mode && !Object.values(EventMode).includes(params.mode as EventMode)) {
      throw new BadRequestException('Invalid event mode');
    }
    if (params.status && !Object.values(EventStatus).includes(params.status as EventStatus)) {
      throw new BadRequestException('Invalid event status');
    }

    const pattern = params.search ? `%${params.search}%` : null;
    const eventType = params.eventType || null;
    const mode = params.mode || null;
    const timeframe =
      params.timeframe === 'past' || params.timeframe === 'upcoming'
        ? params.timeframe
        : params.upcoming
          ? 'upcoming'
          : null;

    const statuses = params.status
      ? [params.status]
      : timeframe === 'past'
        ? ['PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING', 'COMPLETED']
        : timeframe === 'upcoming'
          ? ['PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING']
          : ['PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING'];

    const isPast = timeframe === 'past';
    const isUpcoming = timeframe === 'upcoming';

    const orderBy = isPast
      ? this.db.sql`COALESCE(e.end_date, e.start_date, e.created_at) DESC`
      : this.db.sql`e.is_featured DESC, e.start_date ASC NULLS LAST, e.created_at DESC`;

    const [rows, countRows] = await Promise.all([
      this.db.sql<Record<string, unknown>[]>`
        SELECT
          e.id, e.title, e.slug, e.short_description AS "shortDescription",
          e.event_type AS "eventType", e.status, e.mode,
          e.start_date AS "startDate", e.end_date AS "endDate",
          e.venue_text AS "venueText", e.waitlist_enabled AS "waitlistEnabled",
          e.registration_open_at AS "registrationOpenAt",
          e.registration_close_at AS "registrationCloseAt",
          e.capacity, e.capacity_type AS "capacityType",
          e.is_featured AS "isFeatured", e.cover_image AS "coverImage",
          e.created_at AS "createdAt",
          v.name AS "venue__name", v.address AS "venue__address",
          (SELECT COUNT(*)::int FROM registrations r WHERE r.event_id = e.id AND r.status::text = ANY(${['CONFIRMED', 'PENDING']})) AS "regCount"
        FROM events e
        LEFT JOIN venues v ON v.id = e.venue_id
        WHERE e.archived_at IS NULL
          AND e.status::text = ANY(${statuses})
          AND (${pattern}::text IS NULL OR e.title ILIKE ${pattern} OR e.description ILIKE ${pattern})
          AND (${eventType}::text IS NULL OR e.event_type = ${eventType})
          AND (${mode}::text IS NULL OR e.mode::text = ${mode})
          AND (
            ${isPast} = false
            OR e.status::text = 'COMPLETED'
            OR (COALESCE(e.end_date, e.start_date) IS NOT NULL AND COALESCE(e.end_date, e.start_date) < NOW())
          )
          AND (
            ${isUpcoming} = false
            OR COALESCE(e.end_date, e.start_date) IS NULL
            OR COALESCE(e.end_date, e.start_date) >= NOW()
          )
        ORDER BY ${orderBy}
        OFFSET ${skip}
        LIMIT ${limit}
      `,
      this.db.sql<Array<{ count: number }>>`
        SELECT COUNT(*)::int AS count
        FROM events e
        WHERE e.archived_at IS NULL
          AND e.status::text = ANY(${statuses})
          AND (${pattern}::text IS NULL OR e.title ILIKE ${pattern} OR e.description ILIKE ${pattern})
          AND (${eventType}::text IS NULL OR e.event_type = ${eventType})
          AND (${mode}::text IS NULL OR e.mode::text = ${mode})
          AND (
            ${isPast} = false
            OR e.status::text = 'COMPLETED'
            OR (COALESCE(e.end_date, e.start_date) IS NOT NULL AND COALESCE(e.end_date, e.start_date) < NOW())
          )
          AND (
            ${isUpcoming} = false
            OR COALESCE(e.end_date, e.start_date) IS NULL
            OR COALESCE(e.end_date, e.start_date) >= NOW()
          )
      `
    ]);

    const total = countRows[0]?.count ?? 0;
    return {
      events: rows.map(({ venue__name, venue__address, regCount, ...rest }) => ({
        ...rest,
        category: null,
        venue: venue__name ? { name: venue__name, address: venue__address } : null,
        _count: { registrations: Number(regCount ?? 0) }
      })),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    };
  }

  async findForManagement(userId: string, userRole: UserRole): Promise<any[]> {
    const isAdmin = userRole === UserRole.SUPER_ADMIN;
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        ${this.db.sql.unsafe(EVENT_COLS)},
        v.id AS "venue__id", v.name AS "venue__name", v.address AS "venue__address",
        (SELECT COUNT(*)::int FROM registrations r WHERE r.event_id = e.id AND r.status::text = ANY(${['CONFIRMED', 'PENDING']})) AS "regCount",
        (SELECT COUNT(*)::int FROM teams t WHERE t.event_id = e.id) AS "teamCount"
      FROM events e
      LEFT JOIN venues v ON v.id = e.venue_id
      WHERE e.archived_at IS NULL
        AND (${isAdmin} = true OR e.organizer_id = ${userId})
      ORDER BY e.created_at DESC
    `;

    return rows.map(({ venue__id, venue__name, venue__address, regCount, teamCount, ...rest }) => ({
      ...rest,
      venue: venue__id ? { id: venue__id, name: venue__name, address: venue__address } : null,
      category: null,
      _count: { registrations: Number(regCount ?? 0), teams: Number(teamCount ?? 0) }
    }));
  }

  async findOneForManagement(id: string, userId: string, userRole: UserRole): Promise<any> {
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT ${this.db.sql.unsafe(EVENT_COLS)} FROM events e WHERE e.id = ${id} LIMIT 1
    `;
    const event = rows[0];
    if (!event) throw new NotFoundException('Event not found');
    if (userRole !== UserRole.SUPER_ADMIN && event.organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to access this event');
    }

    const [organizerRows, venueRows, links, formRows, galleries, regCountRows, teamCountRows] =
      await Promise.all([
        this.db
          .sql`SELECT id, name, email FROM users WHERE id = ${String(event.organizerId)} LIMIT 1`,
        event.venueId
          ? this.db
              .sql`SELECT id, name, address, building, room, floor, directions, maps_url AS "mapsUrl", capacity FROM venues WHERE id = ${String(event.venueId)} LIMIT 1`
          : Promise.resolve([]),
        this.db
          .sql`SELECT id, label, url, type, sort_order AS "sortOrder", event_id AS "eventId", created_at AS "createdAt" FROM event_links WHERE event_id = ${id} ORDER BY sort_order ASC`,
        this.db
          .sql`SELECT id, title, description, event_id AS "eventId", created_at AS "createdAt", updated_at AS "updatedAt" FROM registration_forms WHERE event_id = ${id} LIMIT 1`,
        this.loadGalleries(id),
        this.db.sql<
          Array<{ count: number }>
        >`SELECT COUNT(*)::int AS count FROM registrations WHERE event_id = ${id}`,
        this.db.sql<
          Array<{ count: number }>
        >`SELECT COUNT(*)::int AS count FROM teams WHERE event_id = ${id}`
      ]);

    let registrationForm: Record<string, unknown> | null = null;
    if (formRows[0]) {
      const fields = await this.db.sql`
        SELECT id, label, field_type AS "fieldType", placeholder, help_text AS "helpText",
               is_required AS "isRequired", options, validation_rules AS "validationRules",
               sort_order AS "sortOrder", form_id AS "formId"
        FROM registration_fields
        WHERE form_id = ${String(formRows[0].id)}
        ORDER BY sort_order ASC
      `;
      registrationForm = { ...formRows[0], fields };
    }

    return {
      ...event,
      organizer: organizerRows[0] ?? null,
      venue: venueRows[0] ?? null,
      links,
      registrationForm,
      galleries,
      _count: {
        registrations: regCountRows[0]?.count ?? 0,
        teams: teamCountRows[0]?.count ?? 0
      }
    };
  }

  async updateStatus(
    id: string,
    newStatus: EventStatus,
    userId: string,
    userRole: UserRole
  ): Promise<any> {
    const rows = await this.db.sql<
      Array<{
        id: string;
        title: string;
        organizerId: string;
        status: EventStatus;
        startDate: Date | null;
        venueText: string | null;
      }>
    >`
      SELECT id, title, organizer_id AS "organizerId", status,
             start_date AS "startDate", venue_text AS "venueText"
      FROM events
      WHERE id = ${id}
      LIMIT 1
    `;
    const event = rows[0];
    if (!event) throw new NotFoundException('Event not found');
    if (userRole !== UserRole.SUPER_ADMIN && event.organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to modify this event');
    }

    this.validateStatusTransition(event.status, newStatus);
    const setPublished =
      newStatus === EventStatus.PUBLISHED && event.status !== EventStatus.PUBLISHED;
    const isCancelling =
      newStatus === EventStatus.CANCELLED && event.status !== EventStatus.CANCELLED;

    const updated = await this.db.withTransaction(async (tx) => {
      const [row] = await tx<Record<string, unknown>[]>`
        UPDATE events
        SET
          status = ${newStatus},
          published_at = CASE WHEN ${setPublished} THEN NOW() ELSE published_at END,
          updated_at = NOW()
        WHERE id = ${id}
        RETURNING ${tx.unsafe(EVENT_COLS.replaceAll('e.', ''))}
      `;

      if (isCancelling && this.emailService && typeof this.emailService.enqueue === 'function') {
        const affectedRegs = await tx<
          Array<{ id: string; email: string | null; name: string | null }>
        >`
          SELECT
            r.id,
            COALESCE(r.email, u.email) AS email,
            COALESCE(r.full_name, u.name, 'Attendee') AS name
          FROM registrations r
          LEFT JOIN users u ON u.id = r.user_id
          WHERE r.event_id = ${id}
            AND r.status::text = ANY(${[
              RegistrationStatus.CONFIRMED,
              RegistrationStatus.PENDING,
              RegistrationStatus.WAITLISTED
            ]})
            AND COALESCE(r.email, u.email) IS NOT NULL
          ORDER BY r.created_at ASC
        `;

        // Individual transactional outbox rows per student — never CC/BCC
        for (const reg of affectedRegs) {
          if (!reg.email) continue;
          await this.emailService.enqueue(
            this.emailService.buildEventCancellationOptions({
              to: reg.email,
              name: reg.name || 'Attendee',
              eventTitle: event.title,
              eventId: id,
              registrationId: reg.id,
              eventDate: event.startDate,
              venue: event.venueText
            }),
            tx
          );
        }

        const adminInbox = this.emailService.getProviderSummary().adminEmail;
        if (adminInbox) {
          const renderedAdmin = renderSecurityNotificationEmail({
            eventTitle: `Event cancelled: ${event.title}`,
            details: `Event "${event.title}" has been cancelled. ${affectedRegs.length} active registration notification(s) have been queued individually.`
          });
          await this.emailService.enqueue(
            {
              to: adminInbox,
              subject: `[Event Cancelled] ${event.title}`,
              text: renderedAdmin.text,
              html: renderedAdmin.html,
              template: renderedAdmin.template,
              idempotencyKey: `event-cancel-admin:${id}`,
              payload: {
                eventTitle: event.title,
                eventId: id,
                notifiedCount: affectedRegs.length
              },
              relatedEntityType: 'Event',
              relatedEntityId: id
            },
            tx
          );
        }
      }

      return row;
    });

    if (
      isCancelling &&
      this.emailService &&
      typeof this.emailService.triggerOutboxFlush === 'function'
    ) {
      this.emailService.triggerOutboxFlush(50);
    }

    return updated;
  }

  private validateStatusTransition(currentStatus: EventStatus, newStatus: EventStatus): void {
    const validTransitions: Record<EventStatus, EventStatus[]> = {
      DRAFT: [EventStatus.PUBLISHED, EventStatus.CANCELLED],
      PUBLISHED: [EventStatus.REGISTRATION_OPEN, EventStatus.CANCELLED, EventStatus.DRAFT],
      REGISTRATION_OPEN: [
        EventStatus.REGISTRATION_CLOSED,
        EventStatus.ONGOING,
        EventStatus.CANCELLED
      ],
      REGISTRATION_CLOSED: [EventStatus.ONGOING, EventStatus.CANCELLED],
      ONGOING: [EventStatus.COMPLETED, EventStatus.CANCELLED],
      COMPLETED: [],
      CANCELLED: [EventStatus.DRAFT]
    };

    if (!validTransitions[currentStatus]?.includes(newStatus)) {
      throw new BadRequestException(
        `Invalid status transition from ${currentStatus} to ${newStatus}`
      );
    }
  }

  async remove(id: string, userId: string, userRole: UserRole): Promise<void> {
    const rows = await this.db.sql<Array<{ id: string; organizerId: string }>>`
      SELECT id, organizer_id AS "organizerId" FROM events WHERE id = ${id} LIMIT 1
    `;
    if (!rows[0]) throw new NotFoundException('Event not found');
    if (userRole !== UserRole.SUPER_ADMIN && rows[0].organizerId !== userId) {
      throw new ForbiddenException('You do not have permission to delete this event');
    }

    await this.db.sql`UPDATE events SET archived_at = NOW(), updated_at = NOW() WHERE id = ${id}`;
  }

  async addGalleryImage(
    eventId: string,
    payload: { imageUrl: string; altText?: string; caption?: string },
    userId: string,
    userRole: UserRole
  ) {
    await this.assertCanManage(eventId, userId, userRole);
    const trimmedUrl = (payload.imageUrl || '').trim();
    if (!trimmedUrl || !/^https?:\/\//i.test(trimmedUrl)) {
      throw new BadRequestException('A valid uploaded image URL is required');
    }

    const galleries = await this.db.sql<Array<{ id: string }>>`
      SELECT id FROM event_galleries WHERE event_id = ${eventId} ORDER BY sort_order ASC LIMIT 1
    `;
    let galleryId = galleries[0]?.id;
    if (!galleryId) {
      const [created] = await this.db.sql<Array<{ id: string }>>`
        INSERT INTO event_galleries (id, event_id, title, sort_order, created_at, updated_at)
        VALUES (gen_random_uuid(), ${eventId}, 'Event Gallery', 0, NOW(), NOW())
        RETURNING id
      `;
      galleryId = created.id;
    }

    const countRows = await this.db.sql<Array<{ count: number }>>`
      SELECT COUNT(*)::int AS count FROM gallery_images WHERE gallery_id = ${galleryId}
    `;
    const [img] = await this.db.sql`
      INSERT INTO gallery_images (
        id, gallery_id, image_url, alt_text, caption, sort_order, created_at
      )
      VALUES (
        gen_random_uuid(),
        ${galleryId},
        ${trimmedUrl},
        ${payload.altText?.trim() || null},
        ${payload.caption?.trim() || null},
        ${countRows[0]?.count ?? 0},
        NOW()
      )
      RETURNING id, gallery_id AS "galleryId", image_url AS "imageUrl", alt_text AS "altText", caption, sort_order AS "sortOrder", created_at AS "createdAt"
    `;
    return img;
  }

  async removeGalleryImage(eventId: string, imageId: string, userId: string, userRole: UserRole) {
    await this.assertCanManage(eventId, userId, userRole);
    const rows = await this.db.sql<Array<{ id: string }>>`
      SELECT gi.id
      FROM gallery_images gi
      JOIN event_galleries eg ON eg.id = gi.gallery_id
      WHERE gi.id = ${imageId} AND eg.event_id = ${eventId}
      LIMIT 1
    `;
    if (!rows[0]) throw new NotFoundException('Gallery image not found');
    await this.db.sql`DELETE FROM gallery_images WHERE id = ${imageId}`;
    return { deleted: true, id: imageId };
  }
}
