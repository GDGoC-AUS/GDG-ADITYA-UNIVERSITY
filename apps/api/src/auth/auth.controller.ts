import {
  Controller,
  Post,
  Body,
  UseGuards,
  Req,
  Res,
  HttpCode,
  HttpStatus,
  Get,
  UnauthorizedException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AuthService, AuthUser } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { AuthGuard } from './auth.guard';
import { CurrentUser } from './current-user.decorator';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  private readonly cookieName: string;
  private readonly cookieSecure: boolean;

  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService
  ) {
    this.cookieName = this.configService.get<string>('auth.cookieName', 'gdg_session');
    this.cookieSecure = this.configService.get<boolean>('auth.cookieSecure', false);
  }

  private setNoCacheHeaders(res: Response): void {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
  }

  private setSessionCookie(res: Response, rawToken: string, expiresAt: Date): void {
    this.setNoCacheHeaders(res);
    res.cookie(this.cookieName, rawToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.cookieSecure,
      path: '/',
      expires: expiresAt
    });
  }

  private clearSessionCookie(res: Response): void {
    this.setNoCacheHeaders(res);
    res.clearCookie(this.cookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.cookieSecure,
      path: '/'
    });
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login and establish HttpOnly session cookie' })
  @ApiResponse({ status: 200, description: 'Authenticated or OTP required' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async login(
    @Body() loginDto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ): Promise<{ requiresOtp: boolean; user: AuthUser }> {
    const result = await this.authService.login(loginDto.email, loginDto.password, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent']
    });

    this.setNoCacheHeaders(res);
    if (!result.requiresOtp && result.rawToken && result.expiresAt) {
      this.setSessionCookie(res, result.rawToken, result.expiresAt);
    }

    return {
      requiresOtp: result.requiresOtp,
      user: result.user
    };
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify OTP and establish HttpOnly session cookie' })
  async verifyOtp(
    @Body() verifyOtpDto: VerifyOtpDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ): Promise<{ user: AuthUser }> {
    const result = await this.authService.verifyOtp(verifyOtpDto.userId, verifyOtpDto.code, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent']
    });
    this.setSessionCookie(res, result.rawToken, result.expiresAt);
    return { user: result.user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Logout and invalidate session' })
  async logout(
    @Req() req: Request & { sessionToken?: string; user?: AuthUser },
    @Res({ passthrough: true }) res: Response
  ): Promise<{ message: string }> {
    const cookieToken = req.cookies?.[this.cookieName] as string | undefined;
    const token = req.sessionToken || cookieToken;
    if (token) {
      const user = await this.authService.validateSession(token).catch(() => null);
      await this.authService.logout(token, user?.id);
    }
    this.clearSessionCookie(res);
    return { message: 'Logged out successfully' };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Extend active session cookie' })
  async refresh(
    @Req() req: Request & { sessionToken?: string },
    @Res({ passthrough: true }) res: Response
  ): Promise<{ ok: boolean }> {
    if (!req.sessionToken) {
      throw new UnauthorizedException('No active session');
    }
    const refreshed = await this.authService.refreshSession(req.sessionToken);
    if (!refreshed) {
      this.clearSessionCookie(res);
      throw new UnauthorizedException('Session expired');
    }
    this.setSessionCookie(res, refreshed.rawToken, refreshed.expiresAt);
    return { ok: true };
  }

  @Get('me')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Get current authenticated user' })
  async getCurrentUser(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response
  ): Promise<AuthUser> {
    this.setNoCacheHeaders(res);
    return user;
  }
}
