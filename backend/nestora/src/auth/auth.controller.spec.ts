import { NotFoundException } from '@nestjs/common';
import { AuthController } from './auth.controller.js';

describe('AuthController development reset-link endpoint', () => {
  const authService = { getDevelopmentPasswordResetUrl: vi.fn() };
  const controller = new AuthController(authService as never);

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('returns a locally generated reset URL in development only', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    authService.getDevelopmentPasswordResetUrl.mockReturnValue('http://localhost:3001/mail/local-token');
    await expect(controller.getDevelopmentPasswordResetUrl('member@example.com')).resolves.toEqual({ url: 'http://localhost:3001/mail/local-token' });
    expect(authService.getDevelopmentPasswordResetUrl).toHaveBeenCalledWith('member@example.com');
  });

  it('does not expose reset URLs outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    await expect(controller.getDevelopmentPasswordResetUrl('member@example.com')).rejects.toThrow(NotFoundException);
    expect(authService.getDevelopmentPasswordResetUrl).not.toHaveBeenCalled();
  });
});
