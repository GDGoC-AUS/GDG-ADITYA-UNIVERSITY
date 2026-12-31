import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { EmailWebhookController } from './email-webhook.controller';
import { EmailWorkerController } from './email-worker.controller';

@Module({
  imports: [StorageModule],
  controllers: [DashboardController, EmailWebhookController, EmailWorkerController],
  providers: [DashboardService]
})
export class DashboardModule {}
