import { createTransport } from 'nodemailer';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PasswordResetEmailService } from './password-reset-email.service.js';

vi.mock('nodemailer', () => ({ createTransport: vi.fn() }));

describe('PasswordResetEmailService', () => {
  const sendMail = vi.fn();

  beforeEach(() => {
    vi.stubEnv('SMTP_HOST', 'smtp.example.com');
    vi.stubEnv('SMTP_PORT', '587');
    vi.stubEnv('SMTP_USER', 'nestora-user');
    vi.stubEnv('SMTP_PASSWORD', 'smtp-secret');
    vi.stubEnv('SMTP_FROM', 'no-reply@nestora.example');
    vi.stubEnv('FRONTEND_URL', 'http://localhost:3001');
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-with-more-than-thirty-two-characters');
    sendMail.mockReset();
    vi.mocked(createTransport).mockReset();
    vi.mocked(createTransport).mockReturnValue({ sendMail } as never);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('sends a branded one-hour password reset email through authenticated SMTP', async () => {
    sendMail.mockResolvedValue({ messageId: 'smtp-message-id' });

    await new PasswordResetEmailService().send({
      to: 'nadia@example.com',
      token: 'one-time-secret',
      tokenHash: 'hashed-one-time-secret',
      expiresAt: new Date('2026-11-25T12:00:00.000Z'),
    });

    expect(createTransport).toHaveBeenCalledWith({
      host: 'smtp.example.com',
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: 'nestora-user', pass: 'smtp-secret' },
    });
    expect(sendMail).toHaveBeenCalledOnce();
    const message = sendMail.mock.calls[0][0];
    expect(message.from).toEqual({
      name: 'Nestora',
      address: 'no-reply@nestora.example',
    });
    expect(message.to).toBe('nadia@example.com');
    expect(message.subject).toContain('Nestora');
    expect(message.text).toContain('expires in one hour');
    expect(message.html).toMatch(/Reset password/);
    expect(message.html).toMatch(/security/i);

    const resetLink = new URL(message.html.match(/href="([^"]+)"/)?.[1] ?? '');
    expect(resetLink.origin + resetLink.pathname).toBe(
      'http://localhost:3001/mail/one-time-secret',
    );
    expect(resetLink.search).toBe('');
  });

  it('keeps a development-only reset URL available when SMTP is not configured', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('SMTP_HOST', '');
    vi.stubEnv('SMTP_PORT', '');
    vi.stubEnv('SMTP_USER', '');
    vi.stubEnv('SMTP_PASSWORD', '');
    vi.stubEnv('SMTP_FROM', '');
    vi.stubEnv('FRONTEND_URL', '');
    const directory = await mkdtemp(join(tmpdir(), 'nestora-reset-link-test-'));
    vi.stubEnv('NESTORA_DEV_RESET_LINK_STORE', join(directory, 'links.json'));
    const service = new PasswordResetEmailService();
    try {
      await expect(service.send({
        to: 'nadia@example.com',
        token: 'dev-token',
        tokenHash: 'hashed-dev-token',
        expiresAt: new Date(Date.now() + 60_000),
      })).resolves.toBeUndefined();
      expect(createTransport).not.toHaveBeenCalled();
      await expect(service.getDevelopmentResetUrl(' NADIA@example.com ', 'hashed-dev-token')).resolves.toBe('http://localhost:3001/mail/dev-token');
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('restores the correct encrypted development URL after the mail service is recreated', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('SMTP_HOST', '');
    vi.stubEnv('SMTP_PORT', '');
    vi.stubEnv('SMTP_USER', '');
    vi.stubEnv('SMTP_PASSWORD', '');
    vi.stubEnv('SMTP_FROM', '');
    const directory = await mkdtemp(join(tmpdir(), 'nestora-reset-link-test-'));
    const storePath = join(directory, 'links.json');
    vi.stubEnv('NESTORA_DEV_RESET_LINK_STORE', storePath);
    const firstService = new PasswordResetEmailService();
    try {
      await firstService.send({
        to: 'nadia@example.com',
        token: 'restart-safe-token',
        tokenHash: 'restart-safe-hash',
        expiresAt: new Date(Date.now() + 60_000),
      });
      const persisted = await readFile(storePath, 'utf8');
      expect(persisted).not.toContain('restart-safe-token');
      expect(persisted).not.toContain('/mail/restart-safe-token');

      const restartedService = new PasswordResetEmailService();
      await expect(restartedService.getDevelopmentResetUrl('nadia@example.com', 'restart-safe-hash')).resolves.toBe('http://localhost:3001/mail/restart-safe-token');
      await expect(restartedService.getDevelopmentResetUrl('nadia@example.com', 'another-record-hash')).resolves.toBeNull();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('never returns a development reset URL outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const service = new PasswordResetEmailService();
    await service.send({ to: 'nadia@example.com', token: 'dev-token', tokenHash: 'hashed-dev-token', expiresAt: new Date(Date.now() + 60_000) });
    await expect(service.getDevelopmentResetUrl('nadia@example.com', 'hashed-dev-token')).resolves.toBeNull();
  });

  it('uses implicit TLS on SMTP port 465', async () => {
    vi.stubEnv('SMTP_PORT', '465');
    sendMail.mockResolvedValue({ messageId: 'smtp-message-id' });

    await new PasswordResetEmailService().send({
      to: 'nadia@example.com',
      token: 'one-time-secret',
      expiresAt: new Date(),
    });

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ port: 465, secure: true }),
    );
  });

  it('fails safely when SMTP settings are missing', async () => {
    vi.stubEnv('SMTP_PASSWORD', '');

    await expect(
      new PasswordResetEmailService().send({
        to: 'nadia@example.com',
        token: 'one-time-secret',
        expiresAt: new Date(),
      }),
    ).rejects.toThrow('SMTP password reset delivery is not configured');
    expect(createTransport).not.toHaveBeenCalled();
  });

  it('propagates provider delivery failures without including the reset token', async () => {
    sendMail.mockRejectedValue(new Error('SMTP unavailable'));

    await expect(
      new PasswordResetEmailService().send({
        to: 'nadia@example.com',
        token: 'one-time-secret',
        expiresAt: new Date(),
      }),
    ).rejects.toThrow('SMTP unavailable');
  });
});
