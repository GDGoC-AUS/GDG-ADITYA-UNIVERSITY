import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const REGISTRATION_BUCKET = 'registration-files';
const EVENT_IMAGE_BUCKET = 'event-images';

@Injectable()
export class StorageService {
  private readonly client: SupabaseClient | null;

  constructor(config: ConfigService) {
    const url = config.get<string>('supabase.url');
    const key = config.get<string>('supabase.serviceRoleKey');
    this.client = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  }

  private getClient(): SupabaseClient {
    if (!this.client) {
      throw new ServiceUnavailableException('File storage is not configured');
    }
    return this.client;
  }

  private validateFile(
    file: { name: string; type: string; size: number },
    imageOnly = false
  ): void {
    if (
      typeof file.name !== 'string' ||
      !file.name ||
      file.name.includes('/') ||
      file.name.includes('\\') ||
      typeof file.type !== 'string' ||
      !Number.isFinite(file.size) ||
      file.size <= 0 ||
      file.size > MAX_FILE_SIZE
    ) {
      throw new BadRequestException('Files must be between 1 byte and 10 MB');
    }
    if (imageOnly && !file.type.startsWith('image/')) {
      throw new BadRequestException('Only image files are allowed');
    }
  }

  async createRegistrationUpload(
    registrationId: string,
    fieldId: string,
    file: { name: string; type: string; size: number }
  ): Promise<{ path: string; signedUrl: string; token: string }> {
    this.validateFile(file);
    const extensionMatch = file.name.match(/\.([a-z0-9]{1,10})$/i);
    const extension = extensionMatch ? `.${extensionMatch[1].toLowerCase()}` : '';
    const path = `registrations/${registrationId}/${fieldId}/${crypto.randomUUID()}${extension}`;
    const { data, error } = await this.getClient()
      .storage.from(REGISTRATION_BUCKET)
      .createSignedUploadUrl(path, { upsert: false });
    if (error || !data)
      throw new BadRequestException(error?.message || 'Unable to create an upload URL');
    return { path, signedUrl: data.signedUrl, token: data.token };
  }

  async createEventImageUpload(
    eventId: string,
    file: { name: string; type: string; size: number }
  ): Promise<{ path: string; signedUrl: string; token: string }> {
    this.validateFile(file, true);
    const extensionMatch = file.name.match(/\.([a-z0-9]{1,10})$/i);
    const extension = extensionMatch ? `.${extensionMatch[1].toLowerCase()}` : '';
    const path = `events/${eventId}/${crypto.randomUUID()}${extension}`;
    const { data, error } = await this.getClient()
      .storage.from(EVENT_IMAGE_BUCKET)
      .createSignedUploadUrl(path, { upsert: false });
    if (error || !data)
      throw new BadRequestException(error?.message || 'Unable to create an upload URL');
    return { path, signedUrl: data.signedUrl, token: data.token };
  }

  publicUrl(bucket: string, path: string): string {
    const { data } = this.getClient().storage.from(bucket).getPublicUrl(path);
    return data.publicUrl;
  }

  async uploadCertificatePdfBuffer(
    eventId: string,
    certificateId: string,
    pdfBuffer: Buffer
  ): Promise<string> {
    const path = `certificates/${eventId}/${certificateId}.pdf`;
    if (!this.client) {
      return `/api/certificates/${certificateId}/pdf`;
    }
    try {
      const { error } = await this.client.storage
        .from(REGISTRATION_BUCKET)
        .upload(path, pdfBuffer, {
          contentType: 'application/pdf',
          upsert: true
        });

      if (error) {
        return `/api/certificates/${certificateId}/pdf`;
      }
      return this.publicUrl(REGISTRATION_BUCKET, path);
    } catch {
      return `/api/certificates/${certificateId}/pdf`;
    }
  }
}
