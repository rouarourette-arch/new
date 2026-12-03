import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiClient } from '../services/apiClient';

export type ThemePreference = 'light' | 'dark' | 'system';

interface ThemeContextType {
  themePreference: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  setThemePreference: (pref: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function applyThemeToDocument(isDark: boolean) {
  if (isDark) {
    document.documentElement.classList.add('dark');
    document.documentElement.setAttribute('data-theme', 'dark');
    document.documentElement.style.colorScheme = 'dark';
  } else {
    document.documentElement.classList.remove('dark');
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.style.colorScheme = 'light';
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>(() => {
    const saved = localStorage.getItem('nestora_theme_pref');
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved;
    }
    return 'system';
  });

  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light');

  // Sync with backend account settings on initial mount if token present
  useEffect(() => {
    let isMounted = true;
    async function loadBackendTheme() {
      if (!apiClient.getToken()) return;
      try {
        const res = await apiClient.get<{ settings?: { theme?: string } }>('/users/me/settings').catch((): null => null);
        const backendTheme = res?.settings?.theme;
        if (
          isMounted &&
          backendTheme &&
          (backendTheme === 'light' || backendTheme === 'dark' || backendTheme === 'system')
        ) {
          setThemePreferenceState(backendTheme as ThemePreference);
          localStorage.setItem('nestora_theme_pref', backendTheme);
        }
      } catch {
        // Safe fallback to local preference
      }
    }
    loadBackendTheme();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const updateResolvedTheme = () => {
      let isDark = false;
      if (themePreference === 'system') {
        isDark = mediaQuery.matches;
      } else {
        isDark = themePreference === 'dark';
      }

      setResolvedTheme(isDark ? 'dark' : 'light');
      applyThemeToDocument(isDark);
    };

    updateResolvedTheme();

    const listener = () => {
      if (themePreference === 'system') {
        updateResolvedTheme();
      }
    };

    mediaQuery.addEventListener('change', listener);
    return () => { mediaQuery.removeEventListener('change', listener); };
  }, [themePreference]);

  const setThemePreference = (pref: ThemePreference) => {
    setThemePreferenceState(pref);
    localStorage.setItem('nestora_theme_pref', pref);

    // Synchronize with backend profile settings when authenticated
    if (apiClient.getToken()) {
      apiClient.patch('/users/me/settings', { theme: pref }).catch(() => {});
    }
  };

  return (
    <ThemeContext.Provider value={{ themePreference, resolvedTheme, setThemePreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
