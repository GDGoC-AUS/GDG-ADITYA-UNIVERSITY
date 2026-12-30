import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { VisitorsController } from './visitors.controller';
import { VisitorsService } from './visitors.service';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [AnalyticsController, VisitorsController],
  providers: [AnalyticsService, VisitorsService],
  exports: [AnalyticsService, VisitorsService]
})
export class AnalyticsModule {}
