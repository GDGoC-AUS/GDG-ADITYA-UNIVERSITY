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
    if (!file.name || file.size <= 0 || file.size > MAX_FILE_SIZE) {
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
    const extension = file.name.includes('.')
      ? file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
      : '';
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
    const extension = file.name.includes('.')
      ? file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
      : '';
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
}
