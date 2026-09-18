import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { RolesGuard } from './roles.guard';
import { OtpService } from './otp.service';
import { EmailService } from './email.service';
import { SessionService } from './session.service';

@Module({
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, RolesGuard, OtpService, EmailService, SessionService],
  exports: [AuthService, JwtStrategy, RolesGuard, OtpService, EmailService]
})
export class AuthModule {}
