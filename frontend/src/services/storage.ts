/**
 * Nestora UI Preference Storage
 *
 * Stores non-authoritative UI preferences and selection hints only.
 * Features:
 * - Namespace isolation to prevent collisions
 * - Graceful fallback on corrupted or invalid JSON
 * - Zero storage of passwords, access tokens, or sensitive credentials
 */

const STORAGE_PREFIX = 'nestora_ui_v1_';
const LEGACY_STORAGE_PREFIX = 'nestora_demo_v1_';

function migrateLegacyValue(key: string): string | null {
  const legacyKey = LEGACY_STORAGE_PREFIX + key;
  const raw = localStorage.getItem(legacyKey);
  if (raw === null) return null;
  // Migrate only the workspace selection hint; legacy business records are
  // deliberately ignored and removed from the obsolete namespace.
  if (key === 'active_workspace_id') {
    localStorage.setItem(STORAGE_PREFIX + key, raw);
  }
  localStorage.removeItem(legacyKey);
  return key === 'active_workspace_id' ? raw : null;
}

export const storage = {
  /**
   * Load data from localStorage with graceful fallback
   */
  get<T>(key: string, defaultValue: T): T {
    if (typeof window === 'undefined') return defaultValue;
    try {
      let raw = localStorage.getItem(STORAGE_PREFIX + key);
      if (raw === null) raw = migrateLegacyValue(key);
      if (raw === null) return defaultValue;
      const parsed = JSON.parse(raw);
      return parsed as T;
    } catch (err) {
      console.warn(`[Nestora Storage] Error parsing preference "${key}":`, err);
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
   * Clear Nestora UI preference keys.
   */
  clearAllPreferences(): void {
    if (typeof window === 'undefined') return;
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith(STORAGE_PREFIX) || key.startsWith(LEGACY_STORAGE_PREFIX))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
      console.info(`[Nestora Storage] Cleared ${keysToRemove.length} preference keys.`);
    } catch (err) {
      console.error('[Nestora Storage] Failed to clear preferences:', err);
    }
  },
};
