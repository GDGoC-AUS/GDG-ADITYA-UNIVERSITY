import {
  Controller,
  Post,
  Body,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  Get
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AuthService, AuthUser } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { AuthGuard } from './auth.guard';
import { CurrentUser } from './current-user.decorator';

class LoginResponse {
  requiresOtp!: boolean;
  sessionToken?: string;
  user?: {
    id: string;
    email: string;
    name: string;
    role: string;
    emailVerified: boolean;
  };
}

class UserProfile {
  id!: string;
  email!: string;
  name!: string;
  role!: string;
  emailVerified!: boolean;
  profilePhoto: string | null = null;
  bio: string | null = null;
  phone: string | null = null;
  college: string | null = null;
  graduationYear: number | null = null;
  githubUrl: string | null = null;
  linkedinUrl: string | null = null;
  twitterUrl: string | null = null;
  websiteUrl: string | null = null;
}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with email and password' })
  @ApiResponse({ status: 200, description: 'Login successful or OTP required' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async login(@Body() loginDto: LoginDto): Promise<LoginResponse> {
    const result = await this.authService.login(loginDto.email, loginDto.password);

    return {
      requiresOtp: result.requiresOtp,
      sessionToken: result.sessionToken,
      user: result.user
        ? {
            id: result.user.id,
            email: result.user.email,
            name: result.user.name,
            role: result.user.role,
            emailVerified: result.user.emailVerified
          }
        : undefined
    };
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify OTP for admin/organizer login' })
  @ApiResponse({ status: 200, description: 'OTP verified, session created' })
  @ApiResponse({ status: 401, description: 'Invalid or expired OTP' })
  async verifyOtp(
    @Body() verifyOtpDto: VerifyOtpDto
  ): Promise<{ sessionToken: string; user: AuthUser }> {
    return this.authService.verifyOtp(verifyOtpDto.userId, verifyOtpDto.code);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout and invalidate session' })
  @ApiResponse({ status: 200, description: 'Logged out successfully' })
  async logout(@Request() req: { sessionToken: string }): Promise<{ message: string }> {
    await this.authService.logout(req.sessionToken);
    return { message: 'Logged out successfully' };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh session token' })
  @ApiResponse({ status: 200, description: 'Token refreshed' })
  @ApiResponse({ status: 401, description: 'Invalid session' })
  async refresh(
    @Body() refreshTokenDto: RefreshTokenDto
  ): Promise<{ sessionToken: string } | null> {
    const sessionToken = await this.authService.refreshSession(refreshTokenDto.sessionToken);

    if (!sessionToken) {
      return null;
    }

    return { sessionToken };
  }

  @Get('me')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current authenticated user' })
  @ApiResponse({ status: 200, description: 'Current user profile' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getCurrentUser(@CurrentUser() user: AuthUser): Promise<UserProfile> {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerified,
      profilePhoto: null,
      bio: null,
      phone: null,
      college: null,
      graduationYear: null,
      githubUrl: null,
      linkedinUrl: null,
      twitterUrl: null,
      websiteUrl: null
    };
  }
}
