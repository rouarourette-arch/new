import { authService } from '../services/authService';

describe('Authentication Validation & Logic', () => {
  it('validates standard email formats correctly', () => {
    expect(authService.validateEmail('sarah.lin@nestora.app')).toBe(true);
    expect(authService.validateEmail('user@domain.co.uk')).toBe(true);
    expect(authService.validateEmail('invalid-email')).toBe(false);
    expect(authService.validateEmail('missing@domain')).toBe(false);
    expect(authService.validateEmail('')).toBe(false);
  });

  it('validates password minimum security constraint', () => {
    expect(authService.validatePassword('123456').valid).toBe(true);
    expect(authService.validatePassword('securePass123').valid).toBe(true);
    expect(authService.validatePassword('12345').valid).toBe(false);
    expect(authService.validatePassword('').valid).toBe(false);
  });

  it('rejects registration with empty or invalid payload', async () => {
    const resNoName = await authService.register({
      name: '',
      email: 'test@example.com',
      password: 'password123',
      householdType: 'LIVING',
      workspaceName: 'Mission Loft',
    });
    expect(resNoName.success).toBe(false);
    expect(resNoName.error).toContain('name');

    const resNoEmail = await authService.register({
      name: 'Jordan',
      email: 'invalid-email',
      password: 'password123',
      householdType: 'LIVING',
      workspaceName: 'Mission Loft',
    });
    expect(resNoEmail.success).toBe(false);
    expect(resNoEmail.error).toContain('email');
  });

  it('handles simulated login credentials properly', async () => {
    const res = await authService.login({
      email: 'sarah.lin@nestora.app',
      password: 'password123',
    });
    expect(res.success).toBe(true);
    expect(res.user?.email).toBe('sarah.lin@nestora.app');
  });
});
