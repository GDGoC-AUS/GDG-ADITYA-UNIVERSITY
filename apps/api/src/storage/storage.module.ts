import { Module } from '@nestjs/common';
import { StorageService } from './storage.service';
import { ImageKitStorageService } from './imagekit-storage.service';
import { MediaController } from './media.controller';

@Module({
  controllers: [MediaController],
  providers: [StorageService, ImageKitStorageService],
  exports: [StorageService, ImageKitStorageService]
})
export class StorageModule { }

