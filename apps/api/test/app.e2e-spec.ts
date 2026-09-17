import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Health & System E2E', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule]
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true
      })
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health should return 200 OK with health details', async () => {
    const response = await request(app.getHttpServer()).get('/api/health').expect(200);

    expect(response.body).toHaveProperty('status', 'ok');
    expect(response.body).toHaveProperty('service', 'gdg-aditya-api');
    expect(response.body).toHaveProperty('version', '0.1.0');
    expect(response.body).toHaveProperty('uptimeSeconds');
    expect(response.body).toHaveProperty('timestamp');
  });

  it('GET /api/version should return 200 OK with version details', async () => {
    const response = await request(app.getHttpServer()).get('/api/version').expect(200);

    expect(response.body).toHaveProperty('version', '0.1.0');
    expect(response.body).toHaveProperty('service', 'gdg-aditya-api');
    expect(response.body).toHaveProperty('nodeVersion');
  });
});
