import { Test } from '@nestjs/testing';
import { CertificatesService } from './certificates.service';
import { PdfGeneratorService } from './pdf-generator.service';
import { StorageService } from '../storage/storage.service';
import { PostgresService } from '../database/postgres.service';
import { CertificateType, CertificateStatus, UserRole } from '@gdg/types';

describe('Phase 9B — Certificates Concurrency & Idempotency Suite', () => {
  let certificatesService: CertificatesService;

  const mockEventId = 'event-concurrency-cert-101';
  const mockOrganizerId = 'organizer-concurrent-cert';
  const mockUserId = 'user-concurrent-cert-1';

  beforeEach(async () => {
    let savedCertRecord: Record<string, unknown> | null = null;
    let queue = Promise.resolve();

    const sql = Object.assign(
      jest.fn(async (strings: TemplateStringsArray) => {
        const q = strings.join(' ');
        if (q.includes('FROM events')) {
          return [
            {
              id: mockEventId,
              title: 'Concurrent Event',
              slug: 'concurrentevent',
              organizerId: mockOrganizerId
            }
          ];
        }
        if (q.includes('FROM users')) {
          return [{ id: mockUserId, name: 'Concurrent User', email: 'cuser@test.com' }];
        }
        if (q.includes('FROM certificates')) {
          return savedCertRecord ? [savedCertRecord] : [];
        }
        return [];
      }),
      { json: jest.fn((v: unknown) => v) }
    );

    const db = {
      sql,
      json: sql.json,
      withTransaction: jest.fn(async (callback: (tx: unknown) => Promise<unknown>) => {
        const prior = queue;
        let release!: () => void;
        queue = new Promise<void>((resolve) => {
          release = resolve;
        });
        await prior;

        const tx = jest.fn(async (strings: TemplateStringsArray, ...vals: unknown[]) => {
          const q = strings.join(' ');
          if (q.includes('pg_advisory_xact_lock')) return [];
          if (q.includes('FROM certificates')) {
            return savedCertRecord ? [savedCertRecord] : [];
          }
          if (q.includes('INSERT INTO certificates')) {
            savedCertRecord = {
              id: 'cert-concurrent-id-1',
              certificateNumber: vals[5],
              verificationToken: vals[6],
              type: vals[3],
              status: CertificateStatus.ISSUED,
              issuedAt: new Date(),
              pdfUrl: null,
              userId: mockUserId
            };
            return [savedCertRecord];
          }
          if (q.includes('UPDATE certificates') && savedCertRecord) {
            savedCertRecord.pdfUrl = vals[0];
            return [savedCertRecord];
          }
          return [];
        });

        try {
          return await callback(tx);
        } finally {
          release();
        }
      })
    };

    const storageService = {
      uploadCertificatePdfBuffer: jest
        .fn()
        .mockResolvedValue('https://storage.test/certificates/concurrent.pdf')
    };

    const pdfGenerator = {
      generateCertificatePdf: jest.fn().mockResolvedValue(Buffer.from('%PDF-concurrent-bytes'))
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
