import { Test } from '@nestjs/testing';
import { CertificatesService } from './certificates.service';
import { PdfGeneratorService } from './pdf-generator.service';
import { StorageService } from '../storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { CertificateType, CertificateStatus, UserRole } from '@prisma/client';

describe('Phase 9B — Certificates Concurrency & Idempotency Suite', () => {
  let certificatesService: CertificatesService;
  let prisma: any;
  let storageService: any;
  let pdfGenerator: any;

  const mockEventId = 'event-concurrency-cert-101';
  const mockOrganizerId = 'organizer-concurrent-cert';
  const mockUserId = 'user-concurrent-cert-1';

  beforeEach(async () => {
    let savedCertRecord: any = null;
    let queue = Promise.resolve();

    prisma = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      $transaction: jest.fn().mockImplementation(async (callback: any) => {
        const tx = {
          $executeRaw: jest.fn().mockImplementation(async () => {
            const prior = queue;
            let release!: () => void;
            queue = new Promise<void>((resolve) => {
              release = resolve;
            });
            await prior;
            (tx as any).release = release;
          }),
          certificate: {
            findUnique: jest.fn().mockImplementation(async () => savedCertRecord),
            create: jest.fn().mockImplementation(async ({ data }: any) => {
              if (savedCertRecord) return savedCertRecord;
              savedCertRecord = {
                id: 'cert-concurrent-id-1',
                certificateNumber: data.certificateNumber,
                verificationToken: data.verificationToken,
                type: data.type,
                status: data.status,
                issuedAt: data.issuedAt,
                eventId: data.eventId,
                userId: data.userId,
                pdfUrl: null,
                user: { id: data.userId, name: 'Concurrent User', email: 'cuser@test.com' },
                event: { id: data.eventId, title: 'Concurrent Event' }
              };
              return savedCertRecord;
            }),
            update: jest.fn().mockImplementation(async ({ data }: any) => {
              if (savedCertRecord) {
                savedCertRecord.pdfUrl = data.pdfUrl;
              }
              return savedCertRecord;
            })
          }
        };

        try {
          const result = await callback(tx);
          return result;
        } finally {
          if ((tx as any).release) {
            (tx as any).release();
          }
        }
      }),
      event: {
        findUnique: jest.fn().mockResolvedValue({
          id: mockEventId,
          title: 'Concurrent Event',
          slug: 'concurrentevent',
          organizerId: mockOrganizerId
        })
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: mockUserId,
          name: 'Concurrent User',
          email: 'cuser@test.com'
        })
      },
      certificate: {
        findUnique: jest.fn().mockImplementation(async () => savedCertRecord)
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({ id: 'audit-cert-concurrent-1' })
      }
    };

    storageService = {
      uploadCertificatePdfBuffer: jest
        .fn()
        .mockResolvedValue('https://storage.test/certificates/concurrent.pdf')
    };

    pdfGenerator = {
      generateCertificatePdf: jest.fn().mockResolvedValue(Buffer.from('%PDF-concurrent-bytes'))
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

  it('handles simultaneous concurrent certificate requests safely without duplicate creation', async () => {
    const concurrentRequests = Array.from({ length: 5 }).map(() =>
      certificatesService.issueCertificates(
        mockEventId,
        {
          type: CertificateType.SPECIAL,
          userIds: [mockUserId]
        },
        mockOrganizerId,
        UserRole.ORGANIZER
      )
    );

    const results = await Promise.all(concurrentRequests);

    expect(results).toHaveLength(5);
    results.forEach((res) => {
      expect(res.certificates).toHaveLength(1);
      expect(res.certificates[0].id).toBe('cert-concurrent-id-1');
    });
  });
});
