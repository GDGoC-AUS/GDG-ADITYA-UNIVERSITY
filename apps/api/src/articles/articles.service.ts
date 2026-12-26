import { Injectable, NotFoundException } from '@nestjs/common';
import { ArticleStatus } from '@prisma/client';
import { IsArray, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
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

@Injectable()
export class ArticlesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  async findPublic(params?: { category?: string; search?: string; limit?: number }) {
    const where: Record<string, unknown> = { status: ArticleStatus.PUBLISHED };
    if (params?.category) where.category = params.category;
    if (params?.search) {
      where.OR = [
        { title: { contains: params.search, mode: 'insensitive' } },
        { excerpt: { contains: params.search, mode: 'insensitive' } },
        { category: { contains: params.search, mode: 'insensitive' } }
      ];
    }
    return this.prisma.article.findMany({
      where: where as never,
      orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
      take: params?.limit ? Math.min(params.limit, 50) : 30,
      include: {
        author: { select: { id: true, name: true, profilePhoto: true } }
      }
    });
  }

  async findBySlug(slug: string) {
    const article = await this.prisma.article.findFirst({
      where: { slug, status: ArticleStatus.PUBLISHED },
      include: {
        author: { select: { id: true, name: true, profilePhoto: true, bio: true } }
      }
    });
    if (!article) throw new NotFoundException('Article not found');
    return article;
  }

  findAllAdmin() {
    return this.prisma.article.findMany({
      orderBy: [{ updatedAt: 'desc' }],
      include: {
        author: { select: { id: true, name: true, email: true } }
      }
    });
  }

  private async uniqueSlug(base: string, excludeId?: string): Promise<string> {
    let candidate = slugify(base) || 'article';
    let counter = 1;
    while (true) {
      const existing = await this.prisma.article.findUnique({
        where: { slug: candidate },
        select: { id: true }
      });
      if (!existing || existing.id === excludeId) return candidate;
      candidate = `${slugify(base)}-${counter++}`;
    }
  }

  async create(dto: UpsertArticleDto, authorId: string) {
    const slug = await this.uniqueSlug(dto.slug || dto.title);
    const status = dto.status ?? ArticleStatus.DRAFT;

    const article = await this.prisma.article.create({
      data: {
        title: dto.title.trim(),
        slug,
        excerpt: dto.excerpt?.trim() || null,
        content: dto.content,
        coverImage: dto.coverImage?.trim() || null,
        category: dto.category?.trim() || 'Engineering',
        tags: dto.tags ?? [],
        status,
        seoTitle: dto.seoTitle?.trim() || null,
        seoDescription: dto.seoDescription?.trim() || null,
        authorName: dto.authorName?.trim() || null,
        authorId,
        publishedAt: status === ArticleStatus.PUBLISHED ? new Date() : null
      }
    });

    await this.auditService.log({
      userId: authorId,
      action: status === ArticleStatus.PUBLISHED ? 'ARTICLE_PUBLISHED' : 'ARTICLE_CREATED',
      entityType: 'Article',
      entityId: article.id,
      metadata: { title: article.title }
    });

    return article;
  }

  async update(id: string, dto: Partial<UpsertArticleDto>, actorId: string) {
    const existing = await this.prisma.article.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Article not found');

    const slug =
      dto.slug || dto.title ? await this.uniqueSlug(dto.slug || dto.title || existing.slug, id) : undefined;
    const publishingNow =
      dto.status === ArticleStatus.PUBLISHED && existing.status !== ArticleStatus.PUBLISHED;

    const updated = await this.prisma.article.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(slug ? { slug } : {}),
        ...(dto.excerpt !== undefined ? { excerpt: dto.excerpt?.trim() || null } : {}),
        ...(dto.content !== undefined ? { content: dto.content } : {}),
        ...(dto.coverImage !== undefined ? { coverImage: dto.coverImage?.trim() || null } : {}),
        ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
        ...(dto.tags !== undefined ? { tags: dto.tags } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.seoTitle !== undefined ? { seoTitle: dto.seoTitle?.trim() || null } : {}),
        ...(dto.seoDescription !== undefined
          ? { seoDescription: dto.seoDescription?.trim() || null }
          : {}),
        ...(dto.authorName !== undefined ? { authorName: dto.authorName?.trim() || null } : {}),
        ...(publishingNow && !existing.publishedAt ? { publishedAt: new Date() } : {})
      }
    });

    await this.auditService.log({
      userId: actorId,
      action: publishingNow ? 'ARTICLE_PUBLISHED' : 'ARTICLE_UPDATED',
      entityType: 'Article',
      entityId: id
    });

    return updated;
  }

  async remove(id: string, actorId: string) {
    const existing = await this.prisma.article.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Article not found');
    await this.prisma.article.delete({ where: { id } });
    await this.auditService.log({
      userId: actorId,
      action: 'ARTICLE_DELETED',
      entityType: 'Article',
      entityId: id
    });
    return { success: true };
  }
}
