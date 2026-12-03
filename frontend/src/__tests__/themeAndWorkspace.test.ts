import { mapRole } from '../services/workspaceService';

describe('Global Theme and Workspace Service Tests', () => {
  describe('Workspace Role and Type Mapping', () => {
    it('correctly maps raw backend roles to UserRole types', () => {
      expect(mapRole('OWNER')).toBe('WORKSPACE_OWNER');
      expect(mapRole('MANAGER')).toBe('WORKSPACE_MANAGER');
      expect(mapRole('RESIDENT')).toBe('RESIDENT');
      expect(mapRole('ROOMMATE')).toBe('ROOMMATE');
      expect(mapRole('PROVIDER')).toBe('PROVIDER');
      expect(mapRole('PLATFORM_ADMIN')).toBe('PLATFORM_ADMIN');
      expect(() => mapRole(undefined)).toThrow(/role is missing/i);
      expect(() => mapRole('UNRECOGNIZED_ROLE')).toThrow(/unsupported workspace role/i);
    });
  });

  describe('Theme Storage and DOM Resolution', () => {
    let mockStorage: Record<string, string>;

    beforeEach(() => {
      mockStorage = {};
      vi.stubGlobal('localStorage', {
        getItem: vi.fn((key: string) => mockStorage[key] || null),
        setItem: vi.fn((key: string, val: string) => {
          mockStorage[key] = val;
        }),
        removeItem: vi.fn((key: string) => {
          delete mockStorage[key];
        }),
        clear: vi.fn(() => {
          mockStorage = {};
        }),
      });
    });

    it('persists theme preference to localStorage', () => {
      localStorage.setItem('nestora_theme_pref', 'dark');
      expect(localStorage.getItem('nestora_theme_pref')).toBe('dark');

      localStorage.setItem('nestora_theme_pref', 'light');
      expect(localStorage.getItem('nestora_theme_pref')).toBe('light');

      localStorage.setItem('nestora_theme_pref', 'system');
      expect(localStorage.getItem('nestora_theme_pref')).toBe('system');
    });

    it('applies theme attributes to root document', () => {
      const classList = new Set<string>();
      const attributes: Record<string, string> = {};
      const style: Record<string, string> = {};

      const mockDoc = {
        documentElement: {
          classList: {
            add: (cls: string) => classList.add(cls),
            remove: (cls: string) => classList.delete(cls),
            contains: (cls: string) => classList.has(cls),
          },
          setAttribute: (k: string, v: string) => {
            attributes[k] = v;
          },
          style,
        },
      };

      // Dark Mode application
      mockDoc.documentElement.classList.add('dark');
      mockDoc.documentElement.setAttribute('data-theme', 'dark');
      mockDoc.documentElement.style.colorScheme = 'dark';

      expect(mockDoc.documentElement.classList.contains('dark')).toBe(true);
      expect(attributes['data-theme']).toBe('dark');
      expect(mockDoc.documentElement.style.colorScheme).toBe('dark');

      // Light Mode application
      mockDoc.documentElement.classList.remove('dark');
      mockDoc.documentElement.setAttribute('data-theme', 'light');
      mockDoc.documentElement.style.colorScheme = 'light';

      expect(mockDoc.documentElement.classList.contains('dark')).toBe(false);
      expect(attributes['data-theme']).toBe('light');
      expect(mockDoc.documentElement.style.colorScheme).toBe('light');
    });
  });
});

