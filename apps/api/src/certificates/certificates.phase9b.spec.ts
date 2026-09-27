import { Test } from '@nestjs/testing';
import { CertificatesService } from './certificates.service';
import { PdfGeneratorService } from './pdf-generator.service';
import { StorageService } from '../storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CertificateType, CertificateStatus, UserRole } from '@prisma/client';

describe('Phase 9B — Certificates Unit & Security Suite', () => {
  let certificatesService: CertificatesService;
  let prisma: any;
  let storageService: any;
  let pdfGenerator: any;

  const mockEventId = 'event-techfest-2026';
  const mockOrganizerId = 'organizer-user-1';
  const mockAdminId = 'admin-user-1';
  const mockUserId1 = 'user-participant-1';
  const mockUserId2 = 'user-participant-2';
  const mockJudgeUserId = 'user-judge-1';
  const mockTeamId = 'team-winning-1';

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn().mockImplementation((fn: any) => {
        if (Array.isArray(fn)) {
          return Promise.all(fn);
        }
        return fn(prisma);
      }),
      $executeRaw: jest.fn().mockResolvedValue(1),
      event: {
        findUnique: jest.fn()
      },
      user: {
        findUnique: jest.fn(),
        findMany: jest.fn()
      },
      registration: {
        findMany: jest.fn()
      },
      team: {
        findUnique: jest.fn()
      },
      eventResult: {
        findFirst: jest.fn(),
        findMany: jest.fn()
      },
      judge: {
        findMany: jest.fn()
      },
      eventSpeaker: {
        findMany: jest.fn()
      },
      eventMentor: {
        findMany: jest.fn()
      },
      certificateTemplate: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn()
      },
      certificate: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn()
      },
      auditLog: {
        create: jest.fn()
      }
    };

    storageService = {
      uploadCertificatePdfBuffer: jest
        .fn()
        .mockResolvedValue('https://storage.test/certificates/cert-1.pdf')
    };

    pdfGenerator = {
      generateCertificatePdf: jest.fn().mockResolvedValue(Buffer.from('%PDF-mock-bytes'))
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        CertificatesService,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: storageService },
        { provide: PdfGeneratorService, useValue: pdfGenerator }
      ]
    }).compile();

    certificatesService = moduleRef.get<CertificatesService>(CertificatesService);
  });

  describe('1. Authorization & Template CRUD', () => {
    it('allows event organizer to manage templates', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        title: 'Tech Fest',
        organizerId: mockOrganizerId
      });

      const res = await certificatesService.assertCanManageEvent(
        mockEventId,
        mockOrganizerId,
        UserRole.ORGANIZER
      );
      expect(res.id).toBe(mockEventId);
    });

    it('denies organizer of another event', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        organizerId: mockOrganizerId
      });

      await expect(
        certificatesService.assertCanManageEvent(mockEventId, 'other-organizer', UserRole.ORGANIZER)
      ).rejects.toThrow(ForbiddenException);
    });

    it('creates a valid certificate template', async () => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        organizerId: mockOrganizerId
      });
      prisma.certificateTemplate.create.mockResolvedValue({
        id: 'tmpl-1',
        eventId: mockEventId,
        name: 'Participation Template',
        description: 'Standard Certificate',
        templateData: { primaryColor: '#1a73e8' }
      });

      const res = await certificatesService.createTemplate(
        mockEventId,
        {
          name: 'Participation Template',
          description: 'Standard Certificate',
          templateData: { primaryColor: '#1a73e8' }
        },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(res.name).toBe('Participation Template');
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'CERTIFICATE_TEMPLATE_CREATED' })
        })
      );
    });
  });

  describe('2. Certificate Eligibility & Issuance', () => {
    beforeEach(() => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        title: 'Tech Fest 2026',
        slug: 'techfest2026',
        organizerId: mockOrganizerId
      });
    });

    it('issues PARTICIPATION certificates to confirmed registered users', async () => {
      prisma.registration.findMany.mockResolvedValue([{ userId: mockUserId1 }]);
      prisma.user.findUnique.mockResolvedValue({
        id: mockUserId1,
        name: 'Alice Participant',
        email: 'alice@test.com'
      });
      prisma.certificate.findUnique.mockResolvedValue(null);
      prisma.certificate.create.mockImplementation(({ data }: any) =>
        Promise.resolve({
          id: 'cert-part-1',
          ...data,
          user: { id: mockUserId1, name: 'Alice Participant', email: 'alice@test.com' },
          event: { id: mockEventId, title: 'Tech Fest 2026' }
        })
      );
      prisma.certificate.update.mockImplementation(({ data }: any) =>
        Promise.resolve({
          id: 'cert-part-1',
          pdfUrl: data.pdfUrl,
          user: { id: mockUserId1, name: 'Alice Participant', email: 'alice@test.com' },
          event: { id: mockEventId, title: 'Tech Fest 2026' }
        })
      );

      const res = await certificatesService.issueCertificates(
        mockEventId,
        { type: CertificateType.PARTICIPATION },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(res.totalIssued).toBe(1);
      expect(res.certificates[0].type).toBe(CertificateType.PARTICIPATION);
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'CERTIFICATE_ISSUED' })
        })
      );
    });

    it('issues WINNER certificates to team members of rank 1 finalized team', async () => {
      prisma.eventResult.findFirst.mockResolvedValue({
        id: 'res-win-1',
        eventId: mockEventId,
        rank: 1,
        isFinalized: true,
        team: {
          id: mockTeamId,
          name: 'Winner Team',
          members: [{ userId: mockUserId1 }, { userId: mockUserId2 }]
        }
      });
      prisma.user.findUnique.mockImplementation(({ where }: any) => {
        if (where.id === mockUserId1)
          return Promise.resolve({ id: mockUserId1, name: 'Member One', email: 'm1@test.com' });
        return Promise.resolve({ id: mockUserId2, name: 'Member Two', email: 'm2@test.com' });
      });
      prisma.certificate.findUnique.mockResolvedValue(null);
      prisma.certificate.create.mockImplementation(({ data }: any) =>
        Promise.resolve({
          id: 'cert-win-' + data.userId,
          ...data,
          user: { id: data.userId, name: 'Member Name', email: 'm@test.com' },
          event: { id: mockEventId, title: 'Tech Fest 2026' }
        })
      );
      prisma.certificate.update.mockImplementation(({ data }: any) =>
        Promise.resolve({
          id: 'cert-win-updated',
          pdfUrl: data.pdfUrl
        })
      );

      const res = await certificatesService.issueCertificates(
        mockEventId,
        { type: CertificateType.WINNER },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(res.totalIssued).toBe(2);
      expect(res.certificates[0].type).toBe(CertificateType.WINNER);
    });

    it('issues JUDGE certificate to assigned judge', async () => {
      prisma.judge.findMany.mockResolvedValue([{ userId: mockJudgeUserId }]);
      prisma.user.findUnique.mockResolvedValue({
        id: mockJudgeUserId,
        name: 'Judge Smith',
        email: 'judge@test.com'
      });
      prisma.certificate.findUnique.mockResolvedValue(null);
      prisma.certificate.create.mockImplementation(({ data }: any) =>
        Promise.resolve({
          id: 'cert-judge-1',
          ...data,
          user: { id: mockJudgeUserId, name: 'Judge Smith', email: 'judge@test.com' },
          event: { id: mockEventId, title: 'Tech Fest 2026' }
        })
      );

      const res = await certificatesService.issueCertificates(
        mockEventId,
        { type: CertificateType.JUDGE },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(res.totalIssued).toBe(1);
      expect(res.certificates[0].type).toBe(CertificateType.JUDGE);
    });

    it('skips creation if certificate already exists (idempotent)', async () => {
      prisma.registration.findMany.mockResolvedValue([{ userId: mockUserId1 }]);
      prisma.user.findUnique.mockResolvedValue({
        id: mockUserId1,
        name: 'Alice Participant',
        email: 'alice@test.com'
      });
      prisma.certificate.findUnique.mockResolvedValue({
        id: 'existing-cert-1',
        eventId: mockEventId,
        userId: mockUserId1,
        type: CertificateType.PARTICIPATION,
        certificateNumber: 'CERT-2026-EX-001',
        status: CertificateStatus.ISSUED,
        user: { id: mockUserId1, name: 'Alice Participant', email: 'alice@test.com' },
        event: { id: mockEventId, title: 'Tech Fest 2026' }
      });

      const res = await certificatesService.issueCertificates(
        mockEventId,
        { type: CertificateType.PARTICIPATION },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(res.skippedDuplicates).toBe(1);
      expect(res.certificates[0].id).toBe('existing-cert-1');
    });
  });

  describe('3. Revocation & Public Verification', () => {
    beforeEach(() => {
      prisma.event.findUnique.mockResolvedValue({
        id: mockEventId,
        organizerId: mockOrganizerId
      });
    });

    it('revokes an issued certificate', async () => {
      prisma.certificate.findUnique.mockResolvedValue({
        id: 'cert-revoke-1',
        eventId: mockEventId,
        status: CertificateStatus.ISSUED,
        certificateNumber: 'CERT-2026-REV-001'
      });
      prisma.certificate.update.mockResolvedValue({
        id: 'cert-revoke-1',
        status: CertificateStatus.REVOKED,
        revokedAt: new Date()
      });

      const res = await certificatesService.revokeCertificate(
        'cert-revoke-1',
        { reason: 'Fraudulent entry' },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(res.success).toBe(true);
      expect(res.certificate.status).toBe(CertificateStatus.REVOKED);
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: 'CERTIFICATE_REVOKED' })
        })
      );
    });

    it('verifies a valid certificate token without exposing secrets/emails', async () => {
      prisma.certificate.findUnique.mockResolvedValue({
        id: 'cert-v-1',
        verificationToken: 'valid-token-123',
        certificateNumber: 'CERT-2026-VAL-001',
        type: CertificateType.PARTICIPATION,
        status: CertificateStatus.ISSUED,
        issuedAt: new Date(),
        pdfUrl: 'https://storage.test/cert.pdf',
        user: { name: 'Alice Participant', email: 'alice@test.com', id: 'secret-uid' },
        event: { title: 'Tech Fest 2026' }
      });

      const res = await certificatesService.verifyCertificateByToken('valid-token-123');

      expect(res.isValid).toBe(true);
      expect(res.certificate.recipientName).toBe('Alice Participant');
      expect(res.certificate.eventTitle).toBe('Tech Fest 2026');
      expect(res.certificate.certificateNumber).toBe('CERT-2026-VAL-001');
      // Verify no sensitive email or user ID returned
      expect((res.certificate as any).email).toBeUndefined();
      expect((res.certificate as any).userId).toBeUndefined();
    });

    it('returns invalid response for non-existent token', async () => {
      prisma.certificate.findUnique.mockResolvedValue(null);

      const res = await certificatesService.verifyCertificateByToken('invalid-token');

      expect(res.isValid).toBe(false);
      expect(res.certificate).toBeNull();
    });

    it('clearly indicates REVOKED for revoked certificate token', async () => {
      prisma.certificate.findUnique.mockResolvedValue({
        id: 'cert-revoked-token',
        verificationToken: 'revoked-token-123',
        certificateNumber: 'CERT-2026-REV-002',
        type: CertificateType.PARTICIPATION,
        status: CertificateStatus.REVOKED,
        issuedAt: new Date(),
        revokedAt: new Date(),
        user: { name: 'Bob Revoked' },
        event: { title: 'Tech Fest 2026' }
      });

      const res = await certificatesService.verifyCertificateByToken('revoked-token-123');

      expect(res.isValid).toBe(false);
      expect(res.status).toBe('REVOKED');
      expect(res.certificate.status).toBe(CertificateStatus.REVOKED);
    });
  });

  describe('4. Participant Ownership & IDOR Protection', () => {
    it('returns only current user certificates in getMyCertificates', async () => {
      prisma.certificate.findMany.mockResolvedValue([
        {
          id: 'c1',
          userId: mockUserId1,
          certificateNumber: 'CERT-1',
          event: { id: mockEventId, title: 'Tech Fest' }
        }
      ]);

      const res = await certificatesService.getMyCertificates(mockUserId1);

      expect(res).toHaveLength(1);
      expect(prisma.certificate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: mockUserId1 } })
      );
    });
  });
});
