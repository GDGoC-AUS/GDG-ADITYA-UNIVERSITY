import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import configuration from './config/configuration';
import { validate } from './config/env.validation';
import { HealthModule } from './health/health.module';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { EventsModule } from './events/events.module';
import { RegistrationsModule } from './registrations/registrations.module';
import { TeamsModule } from './teams/teams.module';
import { VenuesModule } from './venues/venues.module';
import { StorageModule } from './storage/storage.module';
import { TicketsModule } from './tickets/tickets.module';
import { PaymentsModule } from './payments/payments.module';
import { CheckinModule } from './checkin/checkin.module';
import { JudgingModule } from './judging/judging.module';
import { CertificatesModule } from './certificates/certificates.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AnnouncementsModule } from './announcements/announcements.module';
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validate
    }),
    PrismaModule,
    HealthModule,
    AuthModule,
    EventsModule,
    RegistrationsModule,
    TeamsModule,
    VenuesModule,
    StorageModule,
    TicketsModule,
    PaymentsModule,
    CheckinModule,
    JudgingModule,
    CertificatesModule,
    NotificationsModule,
    AnnouncementsModule
  ]
})
export class AppModule {}
