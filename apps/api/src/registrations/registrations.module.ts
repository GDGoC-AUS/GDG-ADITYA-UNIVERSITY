import { Module } from '@nestjs/common';
import { RegistrationsController } from './registrations.controller';
import { RegistrationsService } from './registrations.service';
import { RegistrationFormsService } from './registration-forms.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { EventsModule } from '../events/events.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [PrismaModule, AuthModule, EventsModule, StorageModule],
  controllers: [RegistrationsController],
  providers: [RegistrationsService, RegistrationFormsService],
  exports: [RegistrationsService, RegistrationFormsService]
})
export class RegistrationsModule {}
