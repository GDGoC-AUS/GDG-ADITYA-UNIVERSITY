import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { JudgingController } from './judging.controller';
import { JudgingService } from './judging.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [JudgingController],
  providers: [JudgingService],
  exports: [JudgingService]
})
export class JudgingModule {}
