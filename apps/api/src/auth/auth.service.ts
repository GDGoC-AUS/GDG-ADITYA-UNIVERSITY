import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
  Logger
} from '@nestjs/common';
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
    const supabaseUrl =
      this.configService.get<string>('supabase.url') || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
      this.configService.get<string>('supabase.serviceRoleKey') ||
      this.configService.get<string>('supabase.anonKey') ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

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

  /**
   * Authenticate a user via Supabase OAuth access token.
   * Creates or fetches the Prisma User and creates an application session.
   */
  async oauthLogin(accessToken: string): Promise<LoginResult> {
    if (!this.supabase) {
      throw new UnauthorizedException('Authentication service not configured');
    }

    const { data, error } = await this.supabase.auth.getUser(accessToken);

    if (error || !data.user || !data.user.email) {
      this.logger.warn(`OAuth verification failed: ${error?.message}`);
      throw new UnauthorizedException('Invalid OAuth token');
    }

    const email = data.user.email;
    const name =
      data.user.user_metadata?.full_name || data.user.user_metadata?.name || email.split('@')[0];

    // Find or create user in Prisma database
    let user = await this.prisma.user.findUnique({
      where: { email }
    });

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email,
          name,
          role: 'PARTICIPANT',
          emailVerified: true
        }
      });
    }

    if (user.archivedAt) {
      throw new UnauthorizedException('Account has been deactivated');
    }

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

    const sessionToken = await this.sessionService.createSession(user.id, accessToken);

    return {
      requiresOtp: false,
      sessionToken,
      user: authUser
    };
  }

  /**
   * List all organizers and administrators (Admin only)
   */
  async listOrganizers(): Promise<any[]> {
    return this.prisma.user.findMany({
      where: {
        role: { in: [UserRole.ORGANIZER, UserRole.ADMIN] },
        archivedAt: null
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        emailVerified: true,
        createdAt: true,
        lastLoginAt: true
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  /**
   * Add or upgrade a user to ORGANIZER role (Admin only)
   */
  async addOrganizer(email: string, name?: string): Promise<any> {
    const cleanEmail = email.trim().toLowerCase();
    let user = await this.prisma.user.findUnique({
      where: { email: cleanEmail }
    });

    if (user) {
      if (user.role === UserRole.ADMIN) {
        return user;
      }
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          role: UserRole.ORGANIZER,
          ...(name ? { name } : {})
        }
      });
    } else {
      user = await this.prisma.user.create({
        data: {
          email: cleanEmail,
          name: name?.trim() || cleanEmail.split('@')[0],
          role: UserRole.ORGANIZER,
          emailVerified: true
        }
      });
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerified
    };
  }

  /**
   * Remove organizer role (demote to PARTICIPANT)
   */
  async removeOrganizer(userId: string, currentAdminId: string): Promise<{ message: string }> {
    if (userId === currentAdminId) {
      throw new UnauthorizedException('Cannot demote your own account');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId }
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (user.role === UserRole.ADMIN) {
      throw new UnauthorizedException('Cannot demote an Administrator through organizer management');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { role: UserRole.PARTICIPANT }
    });

    try {
      await this.prisma.auditLog.create({
        data: {
          action: 'REMOVE_ORGANIZER',
          entityType: 'USER',
          entityId: userId,
          userId: currentAdminId,
          metadata: { email: user.email, name: user.name }
        }
      });
    } catch {
      // Ignore audit log error
    }

    return { message: 'Organizer role removed successfully' };
  }

  /**
   * Public participant signup (strictly PARTICIPANT role)
   */
  async signup(email: string, password: string, name: string): Promise<LoginResult> {
    if (!this.supabase) {
      throw new UnauthorizedException('Authentication service not configured');
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    const existing = await this.prisma.user.findUnique({
      where: { email: cleanEmail }
    });

    if (existing) {
      throw new ConflictException('An account with this email address already exists');
    }

    const { data, error } = await this.supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: { name: cleanName, full_name: cleanName }
      }
    });

    if (error) {
      this.logger.warn(`Signup failed in Supabase for ${cleanEmail}: ${error.message}`);
      throw new BadRequestException(error.message || 'Unable to create user account');
    }

    const user = await this.prisma.user.create({
      data: {
        email: cleanEmail,
        name: cleanName,
        role: UserRole.PARTICIPANT,
        emailVerified: true
      }
    });

    const authUser: AuthUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role as UserRole,
      emailVerified: user.emailVerified
    };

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
   * List all administrators (Admin only)
   */
  async listAdmins(): Promise<any[]> {
    return this.prisma.user.findMany({
      where: {
        role: UserRole.ADMIN,
        archivedAt: null
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        emailVerified: true,
        createdAt: true,
        lastLoginAt: true
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  /**
   * Add a new administrator (Admin only)
   */
  async addAdmin(email: string, password: string, name: string, currentAdminId: string): Promise<any> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    if (!cleanEmail || !password || password.length < 6) {
      throw new BadRequestException('Valid email and password (min 6 characters) are required');
    }

    // 1. Ensure Supabase Auth record exists
    if (this.supabase) {
      try {
        const { error: signUpErr } = await this.supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { name: cleanName, full_name: cleanName }
          }
        });
        if (signUpErr && !signUpErr.message.toLowerCase().includes('already registered')) {
          this.logger.warn(`Notice on Supabase signup for admin ${cleanEmail}: ${signUpErr.message}`);
        }
      } catch (err) {
        this.logger.warn(`Supabase admin creation note: ${err}`);
      }
    }

    // 2. Find or create user in Prisma database
    let user = await this.prisma.user.findUnique({
      where: { email: cleanEmail }
    });

    if (user) {
      if (user.role === UserRole.ADMIN) {
        throw new ConflictException('This user is already an Administrator');
      }
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          role: UserRole.ADMIN,
          name: cleanName,
          emailVerified: true
        }
      });
    } else {
      user = await this.prisma.user.create({
        data: {
          email: cleanEmail,
          name: cleanName,
          role: UserRole.ADMIN,
          emailVerified: true
        }
      });
    }

    // 3. Write immutable audit log
    try {
      await this.prisma.auditLog.create({
        data: {
          action: 'CREATE_ADMIN',
          entityType: 'USER',
          entityId: user.id,
          userId: currentAdminId,
          metadata: { email: cleanEmail, name: cleanName }
        }
      });
    } catch (auditErr) {
      this.logger.warn(`Audit log write failed: ${auditErr}`);
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerified
    };
  }

  /**
   * Remove administrator role (demote to PARTICIPANT)
   */
  async removeAdmin(targetAdminId: string, currentAdminId: string): Promise<{ message: string }> {
    if (targetAdminId === currentAdminId) {
      throw new BadRequestException('You cannot revoke your own administrator account');
    }

    const adminCount = await this.prisma.user.count({
      where: {
        role: UserRole.ADMIN,
        archivedAt: null
      }
    });

    if (adminCount <= 1) {
      throw new BadRequestException('Cannot revoke the final remaining administrator account');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: targetAdminId }
    });

    if (!user || user.role !== UserRole.ADMIN) {
      throw new BadRequestException('Target user is not an active Administrator');
    }

    await this.prisma.user.update({
      where: { id: targetAdminId },
      data: { role: UserRole.PARTICIPANT }
    });

    try {
      await this.prisma.auditLog.create({
        data: {
          action: 'REMOVE_ADMIN',
          entityType: 'USER',
          entityId: targetAdminId,
          userId: currentAdminId,
          metadata: { email: user.email, name: user.name }
        }
      });
    } catch (auditErr) {
      this.logger.warn(`Audit log write failed: ${auditErr}`);
    }

    return { message: 'Administrator role revoked successfully' };
  }
}
