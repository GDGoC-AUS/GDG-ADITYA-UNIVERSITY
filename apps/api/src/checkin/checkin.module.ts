import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { CheckinController } from './checkin.controller';
import { CheckinService } from './checkin.service';

import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [DatabaseModule, AuthModule, NotificationsModule],
  controllers: [CheckinController],
  providers: [CheckinService],
  exports: [CheckinService]
})
export class CheckinModule {}
