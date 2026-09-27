import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { CheckinController } from './checkin.controller';
import { CheckinService } from './checkin.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [CheckinController],
  providers: [CheckinService],
  exports: [CheckinService]
})
export class CheckinModule {}
