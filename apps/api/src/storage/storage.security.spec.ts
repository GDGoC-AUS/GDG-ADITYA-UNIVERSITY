import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { StorageService } from './storage.service';
import { SupabaseStorageProvider } from './supabase-storage.provider';

describe('StorageService security', () => {
  let service: StorageService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        StorageService,
        SupabaseStorageProvider,
        { provide: ConfigService, useValue: { get: jest.fn().mockReturnValue(undefined) } }
      ]
    }).compile();
    service = module.get(StorageService);
  });

  it('rejects path-like filenames before creating an upload URL', () => {
    const validateFile = (
      service as unknown as {
        validateFile: (file: { name: string; type: string; size: number }) => void;
      }
    ).validateFile.bind(service);

    expect(() => validateFile({ name: '../secret.txt', type: 'text/plain', size: 10 })).toThrow(
      'Files must be between'
    );
  });

  it('rejects invalid file sizes before storage access', () => {
    const validateFile = (
      service as unknown as {
        validateFile: (file: { name: string; type: string; size: number }) => void;
      }
    ).validateFile.bind(service);

    expect(() => validateFile({ name: 'document.pdf', type: 'application/pdf', size: 0 })).toThrow(
      'Files must be between'
    );
  });
});
