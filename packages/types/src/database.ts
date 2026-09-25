// =============================================================================
// GDG on Campus - Aditya University Event Management Platform
// Shared Database Enums and Entity Types
// =============================================================================

export enum UserRole {
  PARTICIPANT = 'PARTICIPANT',
  ADMIN = 'ADMIN',
  ORGANIZER = 'ORGANIZER'
}

// IMPORTANT: EventStatus intentionally mirrors the Prisma-generated enum
// (`$Enums.EventStatus` from @prisma/client) using the same const-object +
// string-literal-union shape Prisma emits. TypeScript string enums are nominal:
// a real `enum` here would reject Prisma-loaded values (e.g. `event.status`)
// wherever the shared `EventStatus` type is expected, even with identical
// members. Keep this declaration structurally identical to prisma/schema.prisma.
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

export enum PaymentStatus {
  CREATED = 'CREATED',
  PAYMENT_PENDING = 'PAYMENT_PENDING',
  SUCCESS = 'SUCCESS',
  FAILED = 'FAILED',
  REFUND_PENDING = 'REFUND_PENDING',
  REFUNDED = 'REFUNDED'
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

// -----------------------------------------------------------------------------
// Core Domain Models Representation
// -----------------------------------------------------------------------------

export interface IUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  phone: string | null;
  college: string;
  department: string | null;
  yearOfStudy: number | null;
  rollNumber: string | null;
  githubUrl: string | null;
  linkedinUrl: string | null;
  bio: string | null;
  role: UserRole;
  isActive: boolean;
  isProfileComplete: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
  deletedAt: Date | string | null;
}

export interface IEvent {
  id: string;
  title: string;
  slug: string;
  tagline: string | null;
  description: string;
  bannerUrl: string | null;
  logoUrl: string | null;
  mode: EventMode;
  status: EventStatus;
  category: string;
  tags: string[];
  isFeatured: boolean;
  isHackathon: boolean;
  isPaid: boolean;
  price: number;
  currency: string;
  capacityType: EventCapacityType;
  maxCapacity: number | null;
  minTeamSize: number | null;
  maxTeamSize: number | null;
  registrationStartDate: Date | string;
  registrationEndDate: Date | string;
  eventStartDate: Date | string;
  eventEndDate: Date | string;
  publishedAt: Date | string | null;
  createdById: string;
  createdAt: Date | string;
  updatedAt: Date | string;
  deletedAt: Date | string | null;
}

export interface IRegistration {
  id: string;
  eventId: string;
  userId: string;
  teamId: string | null;
  status: RegistrationStatus;
  notes: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface ITeam {
  id: string;
  eventId: string;
  name: string;
  code: string;
  avatarUrl: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface IPayment {
  id: string;
  registrationId: string;
  eventId?: string;
  userId: string;
  orderId?: string;
  gatewayOrderId?: string | null;
  paymentId?: string | null;
  gatewayPaymentId?: string | null;
  signature?: string | null;
  gatewaySignature?: string | null;
  idempotencyKey?: string | null;
  amount: number | string;
  currency: string;
  status: PaymentStatus;
  gateway?: string;
  failureReason?: string | null;
  failureCode?: string | null;
  gatewayResponse?: Record<string, unknown> | null;
  refundId?: string | null;
  refundedAt?: Date | string | null;
  paidAt?: Date | string | null;
  paymentMethod?: string | null;
  receiptUrl?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface ITicket {
  id: string;
  ticketNumber: string;
  registrationId: string;
  userId?: string;
  qrToken?: string;
  qrCodeUrl?: string;
  qrHash?: string;
  status: TicketStatus;
  issuedAt: Date | string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface ICheckIn {
  id: string;
  ticketId: string;
  scannedById: string;
  scannedAt: Date | string;
  gateLocation: string | null;
  notes: string | null;
}

export interface ISpeaker {
  id: string;
  fullName: string;
  designation: string;
  organization: string;
  bio: string | null;
  avatarUrl: string | null;
  linkedinUrl: string | null;
  twitterUrl: string | null;
  githubUrl: string | null;
  websiteUrl: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface IMentor {
  id: string;
  fullName: string;
  designation: string;
  organization: string;
  expertise: string[];
  bio: string | null;
  avatarUrl: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface ISponsor {
  id: string;
  name: string;
  logoUrl: string;
  websiteUrl: string;
  description: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface ICertificate {
  id: string;
  certificateNumber: string;
  templateId: string;
  eventId: string;
  userId: string;
  type: CertificateType;
  status: CertificateStatus;
  recipientName: string;
  recipientEmail: string;
  pdfUrl: string | null;
  imageUrl: string | null;
  verificationHash: string;
  issuedAt: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface INotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  category: NotificationCategory;
  linkUrl: string | null;
  isRead: boolean;
  readAt: Date | string | null;
  createdAt: Date | string;
}

export interface IAnnouncement {
  id: string;
  title: string;
  slug: string;
  summary: string;
  content: string;
  coverImageUrl: string | null;
  status: AnnouncementStatus;
  isPinned: boolean;
  publishedAt: Date | string | null;
  createdById: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface IAuditLog {
  id: string;
  userId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  ipAddress: string | null;
  userAgent: string | null;
  details: Record<string, unknown> | null;
  createdAt: Date | string;
}
