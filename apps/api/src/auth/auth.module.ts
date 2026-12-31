import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthGuard } from './auth.guard';
import { RolesGuard } from './roles.guard';
import { OtpService } from './otp.service';
import { EmailService } from './email.service';
import { EmailWorkerService } from './email-worker.service';
import { SessionService } from './session.service';

@Global()
@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthGuard,
    RolesGuard,
    OtpService,
    EmailService,
    EmailWorkerService,
    SessionService
  ],
  exports: [
    AuthService,
    AuthGuard,
    RolesGuard,
    OtpService,
    EmailService,
    EmailWorkerService,
    SessionService
  ]
})
export class AuthModule {}
