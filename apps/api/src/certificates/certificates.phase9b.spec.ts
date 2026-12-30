import { Test } from '@nestjs/testing';
import { CertificatesService } from './certificates.service';
import { PdfGeneratorService } from './pdf-generator.service';
import { StorageService } from '../storage/storage.service';
import { PostgresService } from '../database/postgres.service';
import { ForbiddenException } from '@nestjs/common';
import { CertificateType, CertificateStatus, UserRole } from '@gdg/types';

describe('Phase 9B — Certificates Unit & Security Suite', () => {
  let certificatesService: CertificatesService;
  let mockSql: jest.Mock & { json: jest.Mock };
  let mockTx: jest.Mock;

  const mockEventId = 'event-techfest-2026';
  const mockOrganizerId = 'organizer-user-1';
  const mockUserId1 = 'user-participant-1';
  const mockUserId2 = 'user-participant-2';
  const mockJudgeUserId = 'user-judge-1';

  beforeEach(async () => {
    mockSql = Object.assign(jest.fn().mockResolvedValue([]), {
      json: jest.fn((v: unknown) => v)
    });
    mockTx = jest.fn().mockResolvedValue([]);

    const db = {
      sql: mockSql,
      json: mockSql.json,
      withTransaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(mockTx))
    };

    const storageService = {
      uploadCertificatePdfBuffer: jest
        .fn()
        .mockResolvedValue('https://storage.test/certificates/cert-1.pdf')
    };

    const pdfGenerator = {
      generateCertificatePdf: jest.fn().mockResolvedValue(Buffer.from('%PDF-mock-bytes'))
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        CertificatesService,
        { provide: PostgresService, useValue: db },
        { provide: StorageService, useValue: storageService },
        { provide: PdfGeneratorService, useValue: pdfGenerator }
      ]
    }).compile();

    certificatesService = moduleRef.get<CertificatesService>(CertificatesService);
  });

  describe('1. Authorization & Template CRUD', () => {
    it('allows event organizer to manage templates', async () => {
      mockSql.mockResolvedValueOnce([
        { id: mockEventId, title: 'Tech Fest', organizerId: mockOrganizerId }
      ]);

      const res = await certificatesService.assertCanManageEvent(
        mockEventId,
        mockOrganizerId,
        UserRole.ORGANIZER
      );
      expect(res.id).toBe(mockEventId);
    });

    it('denies organizer of another event', async () => {
      mockSql.mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }]);

      await expect(
        certificatesService.assertCanManageEvent(mockEventId, 'other-organizer', UserRole.ORGANIZER)
      ).rejects.toThrow(ForbiddenException);
    });

    it('creates a valid certificate template', async () => {
      mockSql
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }])
        .mockResolvedValueOnce([
          {
            id: 'tmpl-1',
            eventId: mockEventId,
            name: 'Participation Template',
            description: 'Standard Certificate',
            templateData: { primaryColor: '#1a73e8' }
          }
        ])
        .mockResolvedValueOnce([]); // audit log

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
      expect(mockSql).toHaveBeenCalledTimes(3);
    });
  });

  describe('2. Certificate Eligibility & Issuance', () => {
    it('issues PARTICIPATION certificates to confirmed registered users', async () => {
      mockSql
        .mockResolvedValueOnce([
          {
            id: mockEventId,
            title: 'Tech Fest 2026',
            slug: 'techfest2026',
            organizerId: mockOrganizerId
          }
        ])
        .mockResolvedValueOnce([{ userId: mockUserId1 }]) // resolveEligibleUserIds
        .mockResolvedValueOnce([
          { id: mockUserId1, name: 'Alice Participant', email: 'alice@test.com' }
        ])
        .mockResolvedValueOnce([]) // existing check
        .mockResolvedValueOnce([]); // audit log

      mockTx
        .mockResolvedValueOnce([]) // advisory lock
        .mockResolvedValueOnce([]) // checkInside
        .mockResolvedValueOnce([
          {
            id: 'cert-part-1',
            certificateNumber: 'CERT-2026-TECHFEST20-ABCD1234',
            verificationToken: 'tok-1',
            type: CertificateType.PARTICIPATION,
            status: CertificateStatus.ISSUED,
            issuedAt: new Date(),
            userId: mockUserId1
          }
        ])
        .mockResolvedValueOnce([]); // update pdfUrl

      const res = await certificatesService.issueCertificates(
        mockEventId,
        { type: CertificateType.PARTICIPATION },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(res.totalIssued).toBe(1);
      expect(res.certificates[0].type).toBe(CertificateType.PARTICIPATION);
    });

    it('issues WINNER certificates to team members of rank 1 finalized team', async () => {
      mockSql
        .mockResolvedValueOnce([
          {
            id: mockEventId,
            title: 'Tech Fest 2026',
            slug: 'techfest2026',
            organizerId: mockOrganizerId
          }
        ])
        .mockResolvedValueOnce([{ userId: mockUserId1 }, { userId: mockUserId2 }])
        .mockResolvedValueOnce([{ id: mockUserId1, name: 'Member One', email: 'm1@test.com' }])
        .mockResolvedValueOnce([]) // existing 1
        .mockResolvedValueOnce([{ id: mockUserId2, name: 'Member Two', email: 'm2@test.com' }])
        .mockResolvedValueOnce([]) // existing 2
        .mockResolvedValueOnce([]); // audit log

      mockTx
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            id: 'cert-win-1',
            certificateNumber: 'CERT-1',
            verificationToken: 'tok-1',
            type: CertificateType.WINNER,
            status: CertificateStatus.ISSUED,
            issuedAt: new Date(),
            userId: mockUserId1
          }
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            id: 'cert-win-2',
            certificateNumber: 'CERT-2',
            verificationToken: 'tok-2',
            type: CertificateType.WINNER,
            status: CertificateStatus.ISSUED,
            issuedAt: new Date(),
            userId: mockUserId2
          }
        ])
        .mockResolvedValueOnce([]);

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
      mockSql
        .mockResolvedValueOnce([
          {
            id: mockEventId,
            title: 'Tech Fest 2026',
            slug: 'techfest2026',
            organizerId: mockOrganizerId
          }
        ])
        .mockResolvedValueOnce([{ userId: mockJudgeUserId }])
        .mockResolvedValueOnce([
          { id: mockJudgeUserId, name: 'Judge Smith', email: 'judge@test.com' }
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      mockTx
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            id: 'cert-judge-1',
            certificateNumber: 'CERT-J-1',
            verificationToken: 'tok-j-1',
            type: CertificateType.JUDGE,
            status: CertificateStatus.ISSUED,
            issuedAt: new Date(),
            userId: mockJudgeUserId
          }
        ])
        .mockResolvedValueOnce([]);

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
      mockSql
        .mockResolvedValueOnce([
          {
            id: mockEventId,
            title: 'Tech Fest 2026',
            slug: 'techfest2026',
            organizerId: mockOrganizerId
          }
        ])
        .mockResolvedValueOnce([{ userId: mockUserId1 }])
        .mockResolvedValueOnce([
          { id: mockUserId1, name: 'Alice Participant', email: 'alice@test.com' }
        ])
        .mockResolvedValueOnce([
          {
            id: 'existing-cert-1',
            certificateNumber: 'CERT-2026-EX-001',
            verificationToken: 'tok-ex',
            type: CertificateType.PARTICIPATION,
            status: CertificateStatus.ISSUED,
            issuedAt: new Date(),
            pdfUrl: 'https://storage.test/ex.pdf',
            userId: mockUserId1
          }
        ])
        .mockResolvedValueOnce([]);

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
    it('revokes an issued certificate', async () => {
      mockSql
        .mockResolvedValueOnce([
          {
            id: 'cert-revoke-1',
            eventId: mockEventId,
            status: CertificateStatus.ISSUED,
            certificateNumber: 'CERT-2026-REV-001'
          }
        ])
        .mockResolvedValueOnce([{ id: mockEventId, organizerId: mockOrganizerId }]) // assertCanManageEvent
        .mockResolvedValueOnce([
          { id: 'cert-revoke-1', status: CertificateStatus.REVOKED, revokedAt: new Date() }
        ])
        .mockResolvedValueOnce([]); // audit log

      const res = await certificatesService.revokeCertificate(
        'cert-revoke-1',
        { reason: 'Fraudulent entry' },
        mockOrganizerId,
        UserRole.ORGANIZER
      );

      expect(res.success).toBe(true);
      expect(res.certificate.status).toBe(CertificateStatus.REVOKED);
      expect(mockSql).toHaveBeenCalledTimes(4);
    });

    it('verifies a valid certificate token without exposing secrets/emails', async () => {
      mockSql.mockResolvedValueOnce([
        {
          certificateNumber: 'CERT-2026-VAL-001',
          type: CertificateType.PARTICIPATION,
          status: CertificateStatus.ISSUED,
          issuedAt: new Date(),
          pdfUrl: 'https://storage.test/cert.pdf',
          recipientName: 'Alice Participant',
          eventTitle: 'Tech Fest 2026'
        }
      ]);

      const res = await certificatesService.verifyCertificateByToken('valid-token-123');

      expect(res.isValid).toBe(true);
      expect(res.certificate.recipientName).toBe('Alice Participant');
      expect(res.certificate.eventTitle).toBe('Tech Fest 2026');
      expect(res.certificate.certificateNumber).toBe('CERT-2026-VAL-001');
      expect((res.certificate as any).email).toBeUndefined();
      expect((res.certificate as any).userId).toBeUndefined();
    });

    it('returns invalid response for non-existent token', async () => {
      mockSql.mockResolvedValueOnce([]);

      const res = await certificatesService.verifyCertificateByToken('invalid-token');

      expect(res.isValid).toBe(false);
      expect(res.certificate).toBeNull();
    });

    it('clearly indicates REVOKED for revoked certificate token', async () => {
      mockSql.mockResolvedValueOnce([
        {
          certificateNumber: 'CERT-2026-REV-002',
          type: CertificateType.PARTICIPATION,
          status: CertificateStatus.REVOKED,
          issuedAt: new Date(),
          revokedAt: new Date(),
          recipientName: 'Bob Revoked',
          eventTitle: 'Tech Fest 2026'
        }
      ]);

      const res = await certificatesService.verifyCertificateByToken('revoked-token-123');

      expect(res.isValid).toBe(false);
      expect(res.status).toBe('REVOKED');
      expect(res.certificate.status).toBe(CertificateStatus.REVOKED);
    });
  });

  describe('4. Participant Ownership & IDOR Protection', () => {
    it('returns only current user certificates in getMyCertificates', async () => {
      mockSql.mockResolvedValueOnce([
        {
          id: 'c1',
          certificateNumber: 'CERT-1',
          verificationToken: 'tok-1',
          type: CertificateType.PARTICIPATION,
          status: CertificateStatus.ISSUED,
          event__id: mockEventId,
          event__title: 'Tech Fest',
          event__slug: 'tech-fest',
          event__coverImage: null
        }
      ]);

      const res = await certificatesService.getMyCertificates(mockUserId1);

      expect(res).toHaveLength(1);
      expect(mockSql.mock.calls[0].slice(1)).toEqual([mockUserId1]);
    });
  });
});
