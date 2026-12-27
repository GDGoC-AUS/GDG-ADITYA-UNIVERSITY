import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { UserRole } from '@gdg/types';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuditService } from '../audit/audit.service';
import { type MediaVisibility, ImageKitStorageService } from './imagekit-storage.service';

@ApiTags('Media')
@Controller('media')
@UseGuards(AuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.EDITOR)
export class MediaController {
  constructor(
    private readonly imagekit: ImageKitStorageService,
    private readonly auditService: AuditService
  ) {}

  @Get('status')
  status() {
    return { provider: 'imagekit', configured: this.imagekit.isConfigured() };
  }

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 }
    })
  )
  async upload(
    @UploadedFile()
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer } | undefined,
    @Body('folder') folder: string | undefined,
    @Body('visibility') visibility: string | undefined,
    @CurrentUser('id') actorId: string
  ) {
    if (!file) {
      throw new BadRequestException('A file upload is required');
    }
    const vis: MediaVisibility = visibility === 'public' ? 'public' : 'private';
    const result = await this.imagekit.uploadBuffer({
      buffer: file.buffer,
      originalName: file.originalname,
      mimeType: file.mimetype,
      visibility: vis,
      folder: folder || 'documents'
    });
    await this.auditService.log({
      userId: actorId,
      action: 'MEDIA_UPLOADED',
      entityType: 'ImageKitFile',
      entityId: result.fileId || result.key,
      metadata: {
        provider: 'imagekit',
        fileId: result.fileId,
        key: result.key,
        url: result.url,
        visibility: vis,
        size: result.size,
        mimeType: result.mimeType
      }
    });
    return result;
  }

  @Get('signed-url')
  signedUrl(
    @Query('key') key: string,
    @Query('expiresIn') expiresIn?: string
  ) {
    const ttl = expiresIn ? parseInt(expiresIn, 10) : 300;
    const url = this.imagekit.getSignedDownloadUrl(key, Number.isFinite(ttl) ? ttl : 300);
    return { key, url };
  }

  @Delete()
  async remove(
    @Query('fileId') fileId: string | undefined,
    @Query('key') key: string | undefined,
    @CurrentUser('id') actorId: string,
    @CurrentUser('role') role: UserRole
  ) {
    if (!fileId && !key) {
      throw new BadRequestException('Provide either fileId or key to delete');
    }
    const normalizedKey = key?.trim().replace(/^\/+/, '');
    if (normalizedKey?.startsWith('private/backups/') && role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Only SUPER_ADMIN can delete database backups');
    }

    const res = fileId
      ? await this.imagekit.deleteByFileId(fileId)
      : await this.imagekit.deleteByKey(key as string);

    await this.auditService.log({
      userId: actorId,
      action: 'MEDIA_DELETED',
      entityType: 'ImageKitFile',
      entityId: res.fileId,
      metadata: { provider: 'imagekit', key: normalizedKey || null }
    });
    return res;
  }
}
