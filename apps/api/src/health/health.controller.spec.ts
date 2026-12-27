import { ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';
import { PostgresService } from '../database/postgres.service';

describe('HealthController', () => {
  let controller: HealthController;
  let service: HealthService;
  let postgresService: { ping: jest.Mock };

  beforeEach(async () => {
    postgresService = {
      ping: jest.fn().mockResolvedValue(true)
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        {
          provide: PostgresService,
          useValue: postgresService
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockImplementation((key: string, defaultValue?: string) => {
              if (key === 'nodeEnv') return 'test';
              return defaultValue;
            })
          }
        }
      ]
    }).compile();

    controller = module.get<HealthController>(HealthController);
    service = module.get<HealthService>(HealthService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
    expect(service).toBeDefined();
  });

  describe('getHealth', () => {
    it('should return ok health status when DB is up', async () => {
      const result = await controller.getHealth();
      expect(result).toHaveProperty('status', 'ok');
      expect(result).toHaveProperty('service', 'gdg-aditya-api');
      expect(result).toHaveProperty('version', '0.1.0');
      expect(result).toHaveProperty('environment', 'test');
      expect(result).toHaveProperty('database', 'up');
      expect(typeof result.uptimeSeconds).toBe('number');
      expect(typeof result.timestamp).toBe('string');
    });

    it('should return degraded health status when DB is down', async () => {
      postgresService.ping.mockRejectedValueOnce(new Error('DB connection refused'));
      const result = await controller.getHealth();
      expect(result).toHaveProperty('status', 'degraded');
      expect(result).toHaveProperty('database', 'down');
    });
  });

  describe('getReadiness', () => {
    it('should return 200 payload when database is up', async () => {
      const result = await controller.getReadiness();
      expect(result).toHaveProperty('status', 'ok');
      expect(result).toHaveProperty('database', 'up');
    });

    it('should throw ServiceUnavailableException when database is down', async () => {
      postgresService.ping.mockRejectedValueOnce(new Error('DB connection refused'));
      await expect(controller.getReadiness()).rejects.toBeInstanceOf(ServiceUnavailableException);
    });
  });

  describe('getVersion', () => {
    it('should return version details', () => {
      const result = controller.getVersion();
      expect(result).toHaveProperty('version', '0.1.0');
      expect(result).toHaveProperty('service', 'gdg-aditya-api');
      expect(result).toHaveProperty('nodeVersion');
      expect(result).toHaveProperty('environment', 'test');
    });
  });
});
