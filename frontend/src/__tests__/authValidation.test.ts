import { authService } from '../services/authService';
import { apiClient } from '../services/apiClient';

describe('Authentication Validation & Logic', () => {
  it('validates standard email formats correctly', () => {
    expect(authService.validateEmail('sarah.lin@nestora.app')).toBe(true);
    expect(authService.validateEmail('user@domain.co.uk')).toBe(true);
    expect(authService.validateEmail('invalid-email')).toBe(false);
    expect(authService.validateEmail('missing@domain')).toBe(false);
    expect(authService.validateEmail('')).toBe(false);
  });

  it('validates password minimum security constraint', () => {
    expect(authService.validatePassword('SecurePass123').valid).toBe(true);
    expect(authService.validatePassword('securePass123').valid).toBe(true);
    expect(authService.validatePassword('123456').valid).toBe(false);
    expect(authService.validatePassword('12345').valid).toBe(false);
    expect(authService.validatePassword('alllowercase1').valid).toBe(false);
    expect(authService.validatePassword('ALLUPPERCASE1').valid).toBe(false);
    expect(authService.validatePassword('NoNumbersHere').valid).toBe(false);
    expect(authService.validatePassword('').valid).toBe(false);
  });

  it('rejects registration with empty or invalid payload', async () => {
    const resNoName = await authService.register({
      name: '',
      email: 'test@example.com',
      password: 'StrongPassword123',
    });
    expect(resNoName.success).toBe(false);
    expect(resNoName.error).toContain('name');

    const resNoEmail = await authService.register({
      name: 'Jordan',
      email: 'invalid-email',
      password: 'StrongPassword123',
    });
    expect(resNoEmail.success).toBe(false);
    expect(resNoEmail.error).toContain('email');
  });

  it('handles login credentials with API client', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      user: {
        id: 'usr_test_1',
        fullName: 'Sarah Lin',
        email: 'sarah.lin@nestora.app',
      },
      accessToken: 'jwt_mock_token',
    });

    const res = await authService.login({
      email: 'sarah.lin@nestora.app',
      password: 'StrongPassword123',
    });
    expect(res.success).toBe(true);
    expect(res.user?.email).toBe('sarah.lin@nestora.app');
  });
});
