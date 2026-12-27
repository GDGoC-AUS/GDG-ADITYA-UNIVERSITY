import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { StorageService } from './storage.service';
import { S3StorageProvider } from './s3-storage.provider';
import { SupabaseStorageProvider } from './supabase-storage.provider';
import { StorageController } from './storage.controller';

@Module({
  imports: [AuthModule],
  controllers: [StorageController],
  providers: [S3StorageProvider, SupabaseStorageProvider, StorageService],
  exports: [StorageService]
})
export class StorageModule {}
