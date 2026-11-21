import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

describe('Authentication & Users (e2e)', () => {
  let app: INestApplication<App>;
  const testEmail = `e2e_user_${Date.now()}@example.com`;
  let sessionCookie: string;
  let bearerToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects registration with a weak password', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Weak User',
        email: 'weak@example.com',
        password: 'weakpassword',
      })
      .expect(400);
  });

  it('registers a new user successfully', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'E2E Test User',
        email: testEmail,
        password: 'StrongPassword123!',
        phone: '+21612345678',
      })
      .expect(201);

    expect(res.body.user).toBeDefined();
    expect(res.body.user.email).toBe(testEmail);
    expect(res.body.accessToken).toBeDefined();
    expect(res.headers['set-cookie']).toBeDefined();

    const cookies = res.headers['set-cookie'];
    sessionCookie = cookies[0].split(';')[0];
    bearerToken = res.body.accessToken;
  });

  it('rejects registration with duplicate email', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Duplicate User',
        email: testEmail,
        password: 'StrongPassword123!',
      })
      .expect(409);
  });

  it('logs in successfully and returns session cookie and Bearer token', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: testEmail,
        password: 'StrongPassword123!',
      })
      .expect(200);

    expect(res.body.user.email).toBe(testEmail);
    expect(res.body.accessToken).toBeDefined();
    expect(res.headers['set-cookie']).toBeDefined();
  });

  it('authenticates GET /api/auth/me via Cookie', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', sessionCookie)
      .expect(200);

    expect(res.body.user.email).toBe(testEmail);
  });

  it('authenticates GET /api/auth/me via Bearer Token', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${bearerToken}`)
      .expect(200);

    expect(res.body.user.email).toBe(testEmail);
  });

  it('updates profile via PATCH /api/users/me', async () => {
    const res = await request(app.getHttpServer())
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${bearerToken}`)
      .send({
        fullName: 'Updated E2E User',
        phone: '+21687654321',
      })
      .expect(200);

    expect(res.body.profile.fullName).toBe('Updated E2E User');
    expect(res.body.profile.phone).toBe('+21687654321');
  });

  it('updates settings via PATCH /api/users/me/settings', async () => {
    const res = await request(app.getHttpServer())
      .patch('/api/users/me/settings')
      .set('Cookie', sessionCookie)
      .send({
        language: 'fr',
        theme: 'dark',
      })
      .expect(200);

    expect(res.body.settings.language).toBe('fr');
    expect(res.body.settings.theme).toBe('dark');
  });

  it('logs out and clears session cookie', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Cookie', sessionCookie)
      .expect(200);

    expect(res.body.message).toBe('Logged out successfully');
  });
});

