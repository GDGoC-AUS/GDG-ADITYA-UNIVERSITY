// =============================================================================
// GDG on Campus - Aditya University Community Platform
// Shared Database Enums and Entity Types
// =============================================================================

export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ORGANIZER = 'ORGANIZER',
  EDITOR = 'EDITOR',
  PARTICIPANT = 'PARTICIPANT'
}

// Mirrors the PostgreSQL EventStatus enum values.
export const EventStatus = {
  DRAFT: 'DRAFT',
  PUBLISHED: 'PUBLISHED',
  REGISTRATION_OPEN: 'REGISTRATION_OPEN',
  REGISTRATION_CLOSED: 'REGISTRATION_CLOSED',
  ONGOING: 'ONGOING',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED'
} as const;

export type EventStatus = (typeof EventStatus)[keyof typeof EventStatus];

export enum EventMode {
  ONLINE = 'ONLINE',
  OFFLINE = 'OFFLINE',
  HYBRID = 'HYBRID'
}

export enum EventCapacityType {
  PARTICIPANTS = 'PARTICIPANTS',
  TEAMS = 'TEAMS'
}

export enum RegistrationStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  WAITLISTED = 'WAITLISTED',
  CANCELLED = 'CANCELLED',
  REJECTED = 'REJECTED'
}

export enum RegistrationFieldType {
  TEXT = 'TEXT',
  NUMBER = 'NUMBER',
  DROPDOWN = 'DROPDOWN',
  CHECKBOX = 'CHECKBOX',
  RADIO = 'RADIO',
  FILE_UPLOAD = 'FILE_UPLOAD'
}

export enum TeamMemberRole {
  LEADER = 'LEADER',
  MEMBER = 'MEMBER'
}

export enum InvitationStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  DECLINED = 'DECLINED',
  EXPIRED = 'EXPIRED'
}

export enum ChapterTeamGroup {
  FACULTY = 'FACULTY',
  ORGANIZERS = 'ORGANIZERS',
  TECHNICAL = 'TECHNICAL',
  DESIGN = 'DESIGN',
  EVENTS = 'EVENTS',
  COMMUNITY = 'COMMUNITY'
}

export enum TicketStatus {
  ACTIVE = 'ACTIVE',
  USED = 'USED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED'
}

export enum SponsorTier {
  TITLE = 'TITLE',
  PLATINUM = 'PLATINUM',
  GOLD = 'GOLD',
  SILVER = 'SILVER',
  BRONZE = 'BRONZE',
  COMMUNITY = 'COMMUNITY'
}

export enum CertificateType {
  PARTICIPATION = 'PARTICIPATION',
  WINNER = 'WINNER',
  RUNNER_UP = 'RUNNER_UP',
  SPEAKER = 'SPEAKER',
  MENTOR = 'MENTOR',
  ORGANIZER = 'ORGANIZER',
  VOLUNTEER = 'VOLUNTEER',
  JUDGE = 'JUDGE',
  SPECIAL = 'SPECIAL'
}

export enum CertificateStatus {
  PENDING = 'PENDING',
  ISSUED = 'ISSUED',
  REVOKED = 'REVOKED'
}

export enum NotificationCategory {
  EVENTS = 'EVENTS',
  HACKATHONS = 'HACKATHONS',
  ANNOUNCEMENTS = 'ANNOUNCEMENTS',
  NEWSLETTERS = 'NEWSLETTERS',
  REMINDERS = 'REMINDERS'
}

export enum AnnouncementStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED'
}

export enum ArticleStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED'
}

export enum ContactMessageStatus {
  NEW = 'NEW',
  READ = 'READ',
  REPLIED = 'REPLIED',
  ARCHIVED = 'ARCHIVED'
}

export enum EmailStatus {
  PENDING = 'PENDING',
  QUEUED = 'QUEUED',
  PROCESSING = 'PROCESSING',
  SENT = 'SENT',
  DELIVERED = 'DELIVERED',
  DELAYED = 'DELAYED',
  FAILED = 'FAILED',
  BOUNCED = 'BOUNCED',
  COMPLAINED = 'COMPLAINED',
  DEAD_LETTER = 'DEAD_LETTER'
}

export type EmailDeliveryStatus =
  | 'queued'
  | 'pending'
  | 'accepted'
  | 'sent'
  | 'delivered'
  | 'delayed'
  | 'bounced'
  | 'complained'
  | 'failed';

export type EmailErrorKind = 'TRANSIENT' | 'PERMANENT';

export interface IAuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  emailVerified: boolean;
  profilePhoto?: string | null;
}

export interface IEventCategory {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  color?: string | null;
  sortOrder: number;
}

export interface IChapterMember {
  id: string;
  name: string;
  role: string;
  teamGroup: ChapterTeamGroup;
  bio?: string | null;
  photoUrl?: string | null;
  githubUrl?: string | null;
  linkedinUrl?: string | null;
  twitterUrl?: string | null;
  websiteUrl?: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface IProject {
  id: string;
  name: string;
  slug: string;
  description: string;
  coverImage?: string | null;
  technologies: string[];
  teamMembers: string[];
  githubUrl?: string | null;
  liveDemoUrl?: string | null;
  isFeatured: boolean;
  isPublished: boolean;
  sortOrder: number;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface IArticle {
  id: string;
  title: string;
  slug: string;
  excerpt?: string | null;
  content: string;
  coverImage?: string | null;
  category: string;
  tags: string[];
  status: ArticleStatus;
  seoTitle?: string | null;
  seoDescription?: string | null;
  authorName?: string | null;
  publishedAt?: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface IContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: ContactMessageStatus;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface ICollagePhoto {
  url: string;
  alt: string;
  caption?: string;
  aspect?: 'landscape' | 'tall' | 'square';
  column?: 1 | 2;
}
