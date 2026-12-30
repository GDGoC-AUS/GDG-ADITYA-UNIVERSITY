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
import { StorageService } from './storage.service';
import { MAX_STORAGE_FILE_BYTES, StorageScope } from './storage-provider.interface';

const ADMIN_ROLES = new Set<UserRole>([UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.EDITOR]);

@ApiTags('Storage')
@Controller('storage')
@UseGuards(AuthGuard, RolesGuard)
export class StorageController {
  constructor(
    private readonly storageService: StorageService,
    private readonly auditService: AuditService
  ) {}

  private parseScope(raw?: string): StorageScope {
    return raw === 'app_media' ? 'app_media' : 'user_private';
  }

  private assertObjectAccess(scope: StorageScope, path: string, userId: string, role: UserRole) {
    if (ADMIN_ROLES.has(role)) return;
    if (scope === 'app_media') {
      throw new ForbiddenException('Only organizers and admins can manage application media');
    }
    const normalized = this.storageService.sanitizePath(path);
    if (!normalized.startsWith(`users/${userId}/`)) {
      throw new ForbiddenException('You can only access your own private files');
    }
  }

  @Get('status')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ORGANIZER, UserRole.EDITOR)
  status() {
    return this.storageService.getStatus();
  }

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_STORAGE_FILE_BYTES }
    })
  )
  async upload(
    @UploadedFile()
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer } | undefined,
    @Body('scope') rawScope: string | undefined,
    @Body('folder') folder: string | undefined,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole
  ) {
    if (!file) {
      throw new BadRequestException('A file upload is required');
    }
    const scope = this.parseScope(rawScope);
    if (scope === 'app_media' && !ADMIN_ROLES.has(role)) {
      throw new ForbiddenException(
        'Only organizers and admins can upload public application media'
      );
    }

    const targetFolder =
      scope === 'user_private' && !ADMIN_ROLES.has(role)
        ? `users/${userId}`
        : folder || (scope === 'app_media' ? 'events' : `users/${userId}`);

    const result = await this.storageService.uploadBuffer({
      scope,
      folder: targetFolder,
      originalName: file.originalname,
      mimeType: file.mimetype,
      buffer: file.buffer
    });

    await this.auditService.log({
      userId,
      action: 'STORAGE_FILE_UPLOADED',
      entityType: 'StorageObject',
      entityId: result.path,
      metadata: {
        provider: result.provider,
        bucket: result.bucket,
        scope,
        size: result.size,
        mimeType: result.mimeType
      }
    });

    return result;
  }

  @Get('signed-url')
  async signedUrl(
    @Query('scope') rawScope: string | undefined,
    @Query('path') path: string,
    @Query('expiresIn') expiresIn: string | undefined,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole
  ) {
    const scope = this.parseScope(rawScope);
    this.assertObjectAccess(scope, path, userId, role);
    const ttl = expiresIn ? parseInt(expiresIn, 10) : 300;
    const url = await this.storageService.getSignedDownloadUrl(
      scope,
      path,
      Number.isFinite(ttl) ? ttl : 300
    );
    return { scope, path, url };
  }

  @Get('metadata')
  async metadata(
    @Query('scope') rawScope: string | undefined,
    @Query('path') path: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole
  ) {
    const scope = this.parseScope(rawScope);
    this.assertObjectAccess(scope, path, userId, role);
    return this.storageService.getMetadata(scope, path);
  }

  @Delete()
  async remove(
    @Query('scope') rawScope: string | undefined,
    @Query('path') path: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole
  ) {
    const scope = this.parseScope(rawScope);
    this.assertObjectAccess(scope, path, userId, role);
    const res = await this.storageService.deleteFile(scope, path);

    await this.auditService.log({
      userId,
      action: 'STORAGE_FILE_DELETED',
      entityType: 'StorageObject',
      entityId: res.path,
      metadata: { scope, path: res.path }
    });
    return res;
  }
}
