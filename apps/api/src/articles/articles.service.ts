import { Injectable, NotFoundException } from '@nestjs/common';
import { ArticleStatus } from '@gdg/types';
import { IsArray, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PostgresService } from '../database/postgres.service';
import { AuditService } from '../audit/audit.service';

export class UpsertArticleDto {
  @IsString()
  @MaxLength(220)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(220)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  excerpt?: string;

  @IsString()
  content!: string;

  @IsOptional()
  @IsString()
  coverImage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsEnum(ArticleStatus)
  status?: ArticleStatus;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  seoTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(320)
  seoDescription?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  authorName?: string;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

const ARTICLE_SELECT = `
  a.id,
  a.title,
  a.slug,
  a.excerpt,
  a.content,
  a.cover_image AS "coverImage",
  a.category,
  a.tags,
  a.status,
  a.seo_title AS "seoTitle",
  a.seo_description AS "seoDescription",
  a.author_name AS "authorName",
  a.published_at AS "publishedAt",
  a.author_id AS "authorId",
  a.created_at AS "createdAt",
  a.updated_at AS "updatedAt"
`;

function mapArticleWithAuthor(r: Record<string, unknown>) {
  const { author__id, author__name, author__email, author__profilePhoto, author__bio, ...rest } = r;
  return {
    ...rest,
    author: author__id
      ? {
          id: author__id,
          name: author__name,
          ...(author__email !== undefined ? { email: author__email } : {}),
          ...(author__profilePhoto !== undefined ? { profilePhoto: author__profilePhoto } : {}),
          ...(author__bio !== undefined ? { bio: author__bio } : {})
        }
      : null
  };
}

@Injectable()
export class ArticlesService {
  constructor(
    private readonly db: PostgresService,
    private readonly auditService: AuditService
  ) {}

  async findPublic(params?: { category?: string; search?: string; limit?: number }) {
    const limit = params?.limit ? Math.min(params.limit, 50) : 30;
    const category = params?.category || null;
    const pattern = params?.search ? `%${params.search}%` : null;

    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        a.id, a.title, a.slug, a.excerpt, a.content,
        a.cover_image AS "coverImage", a.category, a.tags, a.status,
        a.seo_title AS "seoTitle", a.seo_description AS "seoDescription",
        a.author_name AS "authorName", a.published_at AS "publishedAt",
        a.author_id AS "authorId", a.created_at AS "createdAt", a.updated_at AS "updatedAt",
        u.id AS "author__id", u.name AS "author__name", u.profile_photo AS "author__profilePhoto"
      FROM articles a
      LEFT JOIN users u ON u.id = a.author_id
      WHERE a.status::text = ${ArticleStatus.PUBLISHED}
        AND (${category}::text IS NULL OR a.category = ${category})
        AND (
          ${pattern}::text IS NULL
          OR a.title ILIKE ${pattern}
          OR a.excerpt ILIKE ${pattern}
          OR a.category ILIKE ${pattern}
        )
      ORDER BY a.published_at DESC NULLS LAST, a.created_at DESC
      LIMIT ${limit}
    `;
    return rows.map(mapArticleWithAuthor);
  }

  async findBySlug(slug: string) {
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        a.id, a.title, a.slug, a.excerpt, a.content,
        a.cover_image AS "coverImage", a.category, a.tags, a.status,
        a.seo_title AS "seoTitle", a.seo_description AS "seoDescription",
        a.author_name AS "authorName", a.published_at AS "publishedAt",
        a.author_id AS "authorId", a.created_at AS "createdAt", a.updated_at AS "updatedAt",
        u.id AS "author__id", u.name AS "author__name", u.profile_photo AS "author__profilePhoto", u.bio AS "author__bio"
      FROM articles a
      LEFT JOIN users u ON u.id = a.author_id
      WHERE a.slug = ${slug} AND a.status::text = ${ArticleStatus.PUBLISHED}
      LIMIT 1
    `;
    if (!rows[0]) throw new NotFoundException('Article not found');
    return mapArticleWithAuthor(rows[0]);
  }

  async findAllAdmin() {
    const rows = await this.db.sql<Record<string, unknown>[]>`
      SELECT
        a.id, a.title, a.slug, a.excerpt, a.content,
        a.cover_image AS "coverImage", a.category, a.tags, a.status,
        a.seo_title AS "seoTitle", a.seo_description AS "seoDescription",
        a.author_name AS "authorName", a.published_at AS "publishedAt",
        a.author_id AS "authorId", a.created_at AS "createdAt", a.updated_at AS "updatedAt",
        u.id AS "author__id", u.name AS "author__name", u.email AS "author__email"
      FROM articles a
      LEFT JOIN users u ON u.id = a.author_id
      ORDER BY a.updated_at DESC
    `;
    return rows.map(mapArticleWithAuthor);
  }

  private async uniqueSlug(base: string, excludeId?: string): Promise<string> {
    const normalized = slugify(base) || 'article';
    let candidate = normalized;
    let counter = 1;
    while (true) {
      const existing = await this.db.sql<Array<{ id: string }>>`
        SELECT id FROM articles WHERE slug = ${candidate} LIMIT 1
      `;
      if (!existing[0] || existing[0].id === excludeId) return candidate;
      candidate = `${normalized}-${counter++}`;
    }
  }

  async create(dto: UpsertArticleDto, authorId: string) {
    const slug = await this.uniqueSlug(dto.slug || dto.title);
    const status = dto.status ?? ArticleStatus.DRAFT;

    const [article] = await this.db.sql<Record<string, unknown>[]>`
      INSERT INTO articles (
        id, title, slug, excerpt, content, cover_image, category, tags,
        status, seo_title, seo_description, author_name, author_id,
        published_at, created_at, updated_at
      )
      VALUES (
        gen_random_uuid(),
        ${dto.title.trim()},
        ${slug},
        ${dto.excerpt?.trim() || null},
        ${dto.content},
        ${dto.coverImage?.trim() || null},
        ${dto.category?.trim() || 'Engineering'},
        ${dto.tags ?? []},
        ${status},
        ${dto.seoTitle?.trim() || null},
        ${dto.seoDescription?.trim() || null},
        ${dto.authorName?.trim() || null},
        ${authorId},
        ${status === ArticleStatus.PUBLISHED ? new Date() : null},
        NOW(),
        NOW()
      )
      RETURNING ${this.db.sql.unsafe(ARTICLE_SELECT.replaceAll('a.', ''))}
    `;

    await this.auditService.log({
      userId: authorId,
      action: status === ArticleStatus.PUBLISHED ? 'ARTICLE_PUBLISHED' : 'ARTICLE_CREATED',
      entityType: 'Article',
      entityId: String(article.id),
      metadata: { title: article.title }
    });

    return article;
  }

  async update(id: string, dto: Partial<UpsertArticleDto>, actorId: string) {
    const existingRows = await this.db.sql<
      Array<{ id: string; slug: string; status: string; publishedAt: Date | null }>
    >`
      SELECT id, slug, status, published_at AS "publishedAt" FROM articles WHERE id = ${id} LIMIT 1
    `;
    const existing = existingRows[0];
    if (!existing) throw new NotFoundException('Article not found');

    const slug =
      dto.slug || dto.title
        ? await this.uniqueSlug(dto.slug || dto.title || existing.slug, id)
        : undefined;
    const publishingNow =
      dto.status === ArticleStatus.PUBLISHED && existing.status !== ArticleStatus.PUBLISHED;

    const [updated] = await this.db.sql<Record<string, unknown>[]>`
      UPDATE articles
      SET
        title = ${dto.title !== undefined ? dto.title.trim() : this.db.sql`title`},
        slug = ${slug ?? this.db.sql`slug`},
        excerpt = ${dto.excerpt !== undefined ? dto.excerpt?.trim() || null : this.db.sql`excerpt`},
        content = ${dto.content !== undefined ? dto.content : this.db.sql`content`},
        cover_image = ${dto.coverImage !== undefined ? dto.coverImage?.trim() || null : this.db.sql`cover_image`},
        category = ${dto.category !== undefined ? dto.category.trim() : this.db.sql`category`},
        tags = ${dto.tags !== undefined ? dto.tags : this.db.sql`tags`},
        status = ${dto.status !== undefined ? dto.status : this.db.sql`status`},
        seo_title = ${dto.seoTitle !== undefined ? dto.seoTitle?.trim() || null : this.db.sql`seo_title`},
        seo_description = ${dto.seoDescription !== undefined ? dto.seoDescription?.trim() || null : this.db.sql`seo_description`},
        author_name = ${dto.authorName !== undefined ? dto.authorName?.trim() || null : this.db.sql`author_name`},
        published_at = CASE WHEN ${publishingNow && !existing.publishedAt} THEN NOW() ELSE published_at END,
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING ${this.db.sql.unsafe(ARTICLE_SELECT.replaceAll('a.', ''))}
    `;

    await this.auditService.log({
      userId: actorId,
      action: publishingNow ? 'ARTICLE_PUBLISHED' : 'ARTICLE_UPDATED',
      entityType: 'Article',
      entityId: id
    });

    return updated;
  }

  async remove(id: string, actorId: string) {
    const existing = await this.db.sql`SELECT id FROM articles WHERE id = ${id} LIMIT 1`;
    if (existing.length === 0) throw new NotFoundException('Article not found');
    await this.db.sql`DELETE FROM articles WHERE id = ${id}`;
    await this.auditService.log({
      userId: actorId,
      action: 'ARTICLE_DELETED',
      entityType: 'Article',
      entityId: id
    });
    return { success: true };
  }
}
