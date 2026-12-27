import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { EmailWebhookController } from './email-webhook.controller';

@Module({
  imports: [StorageModule],
  controllers: [DashboardController, EmailWebhookController],
  providers: [DashboardService]
})
export class DashboardModule {}
