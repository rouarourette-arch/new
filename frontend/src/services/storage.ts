/**
 * Centralized Demo Persistence Layer
 *
 * Provides safe, typed local storage abstraction for demo data persistence across refreshes.
 * Features:
 * - Namespace isolation to prevent collisions
 * - Graceful fallback on corrupted or invalid JSON
 * - Zero storage of passwords, access tokens, or sensitive credentials
 * - Demo reset mechanism back to initial state
 */

const STORAGE_PREFIX = 'nestora_demo_v1_';

export const storage = {
  /**
   * Load data from localStorage with graceful fallback
   */
  get<T>(key: string, defaultValue: T): T {
    if (typeof window === 'undefined') return defaultValue;
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + key);
      if (raw === null) return defaultValue;
      const parsed = JSON.parse(raw);
      return parsed as T;
    } catch (err) {
      console.warn(`[Nestora Storage] Error parsing key "${key}", falling back to default:`, err);
      return defaultValue;
    }
  },

  /**
   * Persist data to localStorage
   */
  set<T>(key: string, value: T): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    } catch (err) {
      console.error(`[Nestora Storage] Failed to persist key "${key}":`, err);
    }
  },

  /**
   * Remove a single key from storage
   */
  remove(key: string): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(STORAGE_PREFIX + key);
    } catch (err) {
      console.error(`[Nestora Storage] Failed to remove key "${key}":`, err);
    }
  },

  /**
   * Reset all Nestora demo data back to initial defaults
   */
  clearAllDemoData(): void {
    if (typeof window === 'undefined') return;
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(STORAGE_PREFIX)) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
      console.info(`[Nestora Storage] Cleared ${keysToRemove.length} demo data keys.`);
    } catch (err) {
      console.error('[Nestora Storage] Failed to reset demo data:', err);
    }
  },
};
