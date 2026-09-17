import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

describe('HealthController', () => {
  let controller: HealthController;
  let service: HealthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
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
    it('should return ok health status', () => {
      const result = controller.getHealth();
      expect(result).toHaveProperty('status', 'ok');
      expect(result).toHaveProperty('service', 'gdg-aditya-api');
      expect(result).toHaveProperty('version', '0.1.0');
      expect(result).toHaveProperty('environment', 'test');
      expect(typeof result.uptimeSeconds).toBe('number');
      expect(typeof result.timestamp).toBe('string');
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
