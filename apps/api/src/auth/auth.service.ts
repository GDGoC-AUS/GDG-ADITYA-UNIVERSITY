import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole } from '@gdg/types';
import { OtpService } from './otp.service';
import { SessionService } from './session.service';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  emailVerified: boolean;
}

export interface LoginResult {
  requiresOtp: boolean;
  sessionToken?: string;
  user?: AuthUser;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private supabase!: SupabaseClient;

  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
    private otpService: OtpService,
    private sessionService: SessionService
  ) {
    const supabaseUrl = this.configService.get<string>('supabase.url');
    const supabaseKey = this.configService.get<string>('supabase.serviceRoleKey');

    if (supabaseUrl && supabaseKey) {
      this.supabase = createClient(supabaseUrl, supabaseKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      });
    }
  }

  /**
   * Initiate login for a user. Returns whether OTP is required.
   * For participants: email/password login via Supabase
   * For admin/organizer: email/password + OTP required
   */
  async login(email: string, password: string): Promise<LoginResult> {
    if (!this.supabase) {
      throw new UnauthorizedException('Authentication service not configured');
    }

    // Authenticate with Supabase
    const { data, error } = await this.supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error || !data.user) {
      this.logger.warn(`Login failed for ${email}: ${error?.message}`);
      throw new UnauthorizedException('Invalid credentials');
    }

    // Fetch user from our database
    const user = await this.prisma.user.findUnique({
      where: { email: data.user.email! }
    });

    if (!user) {
      throw new UnauthorizedException('User not found in system');
    }

    if (user.archivedAt) {
      throw new UnauthorizedException('Account has been deactivated');
    }

    // Update last login
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() }
    });

    const authUser: AuthUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role as UserRole,
      emailVerified: user.emailVerified
    };

    // Admin/Organizer require OTP verification
    if (user.role === 'ADMIN' || user.role === 'ORGANIZER') {
      // Generate and send OTP
      await this.otpService.generateAndSend(user.id, user.email, user.name);

      return {
        requiresOtp: true,
        user: authUser
      };
    }

    // Participants get session directly
    const sessionToken = await this.sessionService.createSession(
      user.id,
      data.session?.access_token || ''
    );

    return {
      requiresOtp: false,
      sessionToken,
      user: authUser
    };
  }

  /**
   * Verify OTP for admin/organizer login
   */
  async verifyOtp(userId: string, code: string): Promise<{ sessionToken: string; user: AuthUser }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId }
    });

    if (!user || user.archivedAt || (user.role !== 'ADMIN' && user.role !== 'ORGANIZER')) {
      throw new UnauthorizedException('Invalid OTP verification request');
    }

    const valid = await this.otpService.verify(userId, code);

    if (!valid) {
      throw new UnauthorizedException('Invalid or expired OTP');
    }

    const sessionToken = await this.sessionService.createSession(userId, '');

    return {
      sessionToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role as UserRole,
        emailVerified: user.emailVerified
      }
    };
  }

  /**
   * Validate a session token and return the user
   */
  async validateSession(sessionToken: string): Promise<AuthUser | null> {
    const session = await this.sessionService.validate(sessionToken);

    if (!session) {
      return null;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: session.userId }
    });

    if (!user || user.archivedAt) {
      return null;
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role as UserRole,
      emailVerified: user.emailVerified
    };
  }

  /**
   * Logout - invalidate session
   */
  async logout(sessionToken: string): Promise<void> {
    await this.sessionService.invalidate(sessionToken);
  }

  /**
   * Refresh session token
   */
  async refreshSession(sessionToken: string): Promise<string | null> {
    return this.sessionService.refresh(sessionToken);
  }
}
