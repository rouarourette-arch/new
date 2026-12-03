import type { PasswordActionResult } from './authService';

export class PasswordSubmissionLock {
  private locked = false;

  acquire(): boolean {
    if (this.locked) return false;
    this.locked = true;
    return true;
  }

  release(): void {
    this.locked = false;
  }

  get isLocked(): boolean {
    return this.locked;
  }
}

export function invalidatePasswordSessionAfterSuccess(
  result: PasswordActionResult,
  clearLocalSession: (reason: string) => void,
  broadcastInvalidation: (reason: string) => void,
  action: 'reset' | 'change',
): void {
  if (!result.success) return;
  const reason = action === 'reset'
    ? 'Your password was reset. Please sign in with your new password.'
    : 'Your password was changed. Please sign in again.';
  clearLocalSession(reason);
  broadcastInvalidation(reason);
}
