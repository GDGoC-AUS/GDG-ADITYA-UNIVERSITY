import { Module } from '@nestjs/common';
import { RegistrationsController } from './registrations.controller';
import { RegistrationsService } from './registrations.service';
import { RegistrationFormsService } from './registration-forms.service';
import { PublicRegistrationsService } from './public-registrations.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [NotificationsModule, StorageModule],
  controllers: [RegistrationsController],
  providers: [RegistrationsService, RegistrationFormsService, PublicRegistrationsService],
  exports: [RegistrationsService, RegistrationFormsService, PublicRegistrationsService]
})
export class RegistrationsModule {}
