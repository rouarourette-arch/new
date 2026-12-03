import { createHash } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Authentication & Users (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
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
    prisma = app.get(PrismaService);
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
    const previousCookie = sessionCookie;
    const previousBearerToken = bearerToken;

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

    const cookies = res.headers['set-cookie'];
    sessionCookie = cookies[0].split(';')[0];
    bearerToken = res.body.accessToken;

    // A replaced session token cannot access protected APIs
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', previousCookie)
      .expect(401);

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${previousBearerToken}`)
      .expect(401);
  });

  it('authenticates GET /api/auth/me via Cookie', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', sessionCookie)
      .expect(200);

    expect(res.body.user).toBeDefined();
    expect(res.body.user.email).toBe(testEmail);
    expect(res.body.user).not.toHaveProperty('passwordHash');
  });

  it('authenticates GET /api/auth/me via Bearer Token', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${bearerToken}`)
      .expect(200);

    expect(res.body.user).toBeDefined();
    expect(res.body.user.email).toBe(testEmail);
    expect(res.body.user).not.toHaveProperty('passwordHash');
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

    // A logged-out session cannot access protected APIs
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', sessionCookie)
      .expect(401);

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${bearerToken}`)
      .expect(401);
  });

  it('requests password reset via POST /api/auth/forgot-password with generic response', async () => {
    // 1. Non-existent email returns generic message
    const nonExistentRes = await request(app.getHttpServer())
      .post('/api/auth/forgot-password')
      .send({ email: 'nonexistent@example.com' })
      .expect(200);

    expect(nonExistentRes.body.message).toContain('If an account with this email exists');

    // 2. Existing user returns identical generic message
    const existingRes = await request(app.getHttpServer())
      .post('/api/auth/forgot-password')
      .send({ email: testEmail })
      .expect(200);

    expect(existingRes.body.message).toContain('If an account with this email exists');
    expect(existingRes.body).toEqual(nonExistentRes.body);

    // This E2E environment has no SMTP credentials. Failed delivery must not
    // leave a reset token that the user cannot receive.
    const user = await prisma.user.findUnique({ where: { email: testEmail } });
    const storedToken = await prisma.passwordResetToken.findFirst({
      where: { userId: user!.id },
    });
    expect(storedToken).toBeNull();
  });

  it('resets password via POST /api/auth/reset-password', async () => {
    const rawToken = 'e2e-raw-reset-token-12345';
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');

    const user = await prisma.user.findUnique({ where: { email: testEmail } });

    // Seed a known test token directly in DB
    await prisma.passwordResetToken.deleteMany({ where: { userId: user!.id } });
    await prisma.passwordResetToken.create({
      data: {
        userId: user!.id,
        tokenHash,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    // Reset password
    const resetRes = await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .send({
        token: rawToken,
        password: 'NewResetPassword123!',
        confirmPassword: 'NewResetPassword123!',
      })
      .expect(200);

    expect(resetRes.body.message).toContain('Password has been reset successfully');

    // Token was consumed
    const remainingToken = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });
    expect(remainingToken).toBeNull();

    // Old password no longer works
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: testEmail,
        password: 'StrongPassword123!',
      })
      .expect(401);

    // New password logs in successfully
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: testEmail,
        password: 'NewResetPassword123!',
      })
      .expect(200);

    expect(loginRes.body.accessToken).toBeDefined();
    bearerToken = loginRes.body.accessToken;
    sessionCookie = loginRes.headers['set-cookie'][0].split(';')[0];
  });

  it('changes password via PATCH /api/auth/change-password and invalidates session', async () => {
    // 1. Rejects wrong current password
    await request(app.getHttpServer())
      .patch('/api/auth/change-password')
      .set('Authorization', `Bearer ${bearerToken}`)
      .send({
        currentPassword: 'WrongPassword123!',
        newPassword: 'BrandNewPassword123!',
        confirmPassword: 'BrandNewPassword123!',
      })
      .expect(400);

    // 2. Changes password successfully
    const changeRes = await request(app.getHttpServer())
      .patch('/api/auth/change-password')
      .set('Authorization', `Bearer ${bearerToken}`)
      .send({
        currentPassword: 'NewResetPassword123!',
        newPassword: 'BrandNewPassword123!',
        confirmPassword: 'BrandNewPassword123!',
      })
      .expect(200);

    expect(changeRes.body.message).toContain('Password changed successfully');

    // Previous session invalidated
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${bearerToken}`)
      .expect(401);

    // Login with new password succeeds
    const newLoginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: testEmail,
        password: 'BrandNewPassword123!',
      })
      .expect(200);

    expect(newLoginRes.body.accessToken).toBeDefined();
  });
});

