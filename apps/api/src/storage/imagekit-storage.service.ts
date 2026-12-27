import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ImageKit, toFile } from '@imagekit/nodejs';
import * as crypto from 'crypto';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf'
};

const ALLOWED_FOLDERS = new Set([
  'events',
  'collage',
  'team',
  'projects',
  'articles',
  'documents',
  'backups'
]);

export type MediaVisibility = 'public' | 'private';

/**
 * Verify file magic bytes match the declared MIME type to reject spoofed uploads.
 * SVG uploads are intentionally disallowed to prevent stored XSS.
 */
export function verifyMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (!buffer || buffer.length < 12) return false;
  switch (mimeType) {
    case 'image/jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/png':
      return (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47
      );
    case 'image/gif':
      return buffer.subarray(0, 4).toString('ascii') === 'GIF8';
    case 'image/webp':
      return (
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'application/pdf':
      return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    default:
      return false;
  }
}

export function hasControlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function validateObjectKey(key: string): string {
  if (!key || typeof key !== 'string') {
    throw new BadRequestException('Object key is required');
  }
  const normalized = key.trim().replace(/^\/+/, '');
  if (
    !normalized ||
    normalized.includes('..') ||
    normalized.includes('\\') ||
    hasControlCharacters(normalized)
  ) {
    throw new BadRequestException('Invalid object key');
  }
  if (!normalized.startsWith('public/') && !normalized.startsWith('private/')) {
    throw new BadRequestException('Object key must begin with public/ or private/');
  }
  return normalized;
}

export function validateFileId(fileId: string): string {
  if (!fileId || typeof fileId !== 'string') {
    throw new BadRequestException('fileId is required');
  }
  const trimmed = fileId.trim();
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(trimmed)) {
    throw new BadRequestException('Invalid ImageKit fileId');
  }
  return trimmed;
}

@Injectable()
export class ImageKitStorageService {
  private readonly logger = new Logger(ImageKitStorageService.name);
  private readonly client: ImageKit | null;
  private readonly publicKey: string | undefined;
  private readonly urlEndpoint: string | undefined;

  constructor(private readonly configService: ConfigService) {
    this.publicKey = this.configService.get<string>('imagekit.publicKey');
    const privateKey = this.configService.get<string>('imagekit.privateKey');
    const rawEndpoint = this.configService.get<string>('imagekit.urlEndpoint');
    this.urlEndpoint = rawEndpoint ? rawEndpoint.replace(/\/+$/, '') : undefined;

    if (this.publicKey && privateKey && this.urlEndpoint) {
      this.client = new ImageKit({ privateKey });
    } else {
      this.client = null;
    }
  }

  isConfigured(): boolean {
    return Boolean(this.client && this.publicKey && this.urlEndpoint);
  }

  private requireClient(): { client: ImageKit; urlEndpoint: string } {
    if (!this.client || !this.urlEndpoint) {
      throw new ServiceUnavailableException(
        'ImageKit storage is not configured on the backend'
      );
    }
    return { client: this.client, urlEndpoint: this.urlEndpoint };
  }

  validateUpload(input: {
    originalName: string;
    mimeType: string;
    size: number;
    buffer?: Buffer;
    folder?: string;
  }): { extension: string; safeFolder: string } {
    if (
      !input.originalName ||
      input.originalName.includes('/') ||
      input.originalName.includes('\\') ||
      input.originalName.includes('..') ||
      hasControlCharacters(input.originalName)
    ) {
      throw new BadRequestException('Invalid filename');
    }

    const extension = ALLOWED_MIME_EXTENSIONS[input.mimeType];
    if (!extension) {
      throw new BadRequestException(
        'Unsupported file type. Allowed: JPEG, PNG, WebP, GIF, and PDF.'
      );
    }

    const maxBytes = input.mimeType === 'application/pdf' ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
    if (!Number.isFinite(input.size) || input.size <= 0 || input.size > maxBytes) {
      throw new BadRequestException(
        `File size must be between 1 byte and ${maxBytes / (1024 * 1024)} MB`
      );
    }

    if (input.buffer && !verifyMagicBytes(input.buffer, input.mimeType)) {
      throw new BadRequestException('File contents do not match the declared file type');
    }

    const safeFolder =
      input.folder && ALLOWED_FOLDERS.has(input.folder) ? input.folder : 'documents';
    return { extension, safeFolder };
  }

  async uploadBuffer(params: {
    buffer: Buffer;
    originalName: string;
    mimeType: string;
    visibility: MediaVisibility;
    folder: string;
  }): Promise<{
    fileId: string;
    key: string;
    filePath: string;
    visibility: MediaVisibility;
    size: number;
    mimeType: string;
    url: string | null;
  }> {
    const { extension, safeFolder } = this.validateUpload({
      originalName: params.originalName,
      mimeType: params.mimeType,
      size: params.buffer.length,
      buffer: params.buffer,
      folder: params.folder
    });

    if (safeFolder === 'backups' && params.visibility !== 'private') {
      throw new BadRequestException('Backups must always be stored under private/ visibility');
    }

    const { client } = this.requireClient();
    const fileName = `${crypto.randomUUID()}${extension}`;
    const folderPath = `/${params.visibility}/${safeFolder}`;
    const uploadable = await toFile(params.buffer, fileName, { type: params.mimeType });

    const uploaded = await client.files.upload({
      file: uploadable,
      fileName,
      folder: folderPath,
      useUniqueFileName: false,
      isPrivateFile: params.visibility === 'private',
      responseFields: ['isPrivateFile', 'metadata']
    });

    const normalizedPath = (uploaded.filePath || `${folderPath}/${fileName}`).replace(/^\/+/, '');
    const publicUrl = params.visibility === 'public' ? uploaded.url || null : null;

    this.logger.log(
      `Uploaded ${params.visibility} asset to ImageKit (${safeFolder}, ${params.buffer.length} bytes)`
    );

    return {
      fileId: uploaded.fileId || '',
      key: normalizedPath,
      filePath: uploaded.filePath || `/${normalizedPath}`,
      visibility: params.visibility,
      size: uploaded.size ?? params.buffer.length,
      mimeType: params.mimeType,
      url: publicUrl
    };
  }

  getSignedDownloadUrl(key: string, expiresInSeconds = 300): string {
    const safeKey = validateObjectKey(key);
    const { client, urlEndpoint } = this.requireClient();
    const boundedTtl = Math.min(Math.max(expiresInSeconds, 60), 3600);
    return client.helper.buildSrc({
      src: `/${safeKey}`,
      urlEndpoint,
      signed: true,
      expiresIn: boundedTtl
    });
  }

  async deleteByFileId(fileId: string): Promise<{ deleted: true; fileId: string }> {
    const safeId = validateFileId(fileId);
    const { client } = this.requireClient();
    await client.files.delete(safeId);
    this.logger.log(`Deleted asset from ImageKit (fileId=${safeId})`);
    return { deleted: true, fileId: safeId };
  }

  async deleteByKey(key: string): Promise<{ deleted: true; fileId: string; key: string }> {
    const safeKey = validateObjectKey(key);
    const { client } = this.requireClient();

    const segments = safeKey.split('/');
    const fileName = (segments.pop() || '').replace(/["\\]/g, '');
    const folder = `/${segments.join('/')}`;
    const matches = await client.assets.list({
      path: folder,
      searchQuery: `name="${fileName}"`,
      limit: 1
    });

    const hit = Array.isArray(matches) ? matches.find((item: { type?: string }) => item.type === 'file') : undefined;
    if (!hit || !('fileId' in hit) || !hit.fileId) {
      throw new NotFoundException('Asset not found in ImageKit');
    }

    await client.files.delete(hit.fileId);
    this.logger.log(`Deleted asset from ImageKit (${safeKey})`);
    return { deleted: true, fileId: hit.fileId, key: safeKey };
  }
}
