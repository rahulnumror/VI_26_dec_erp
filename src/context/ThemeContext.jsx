import React, { createContext, useContext, useEffect, useState } from 'react';

export const ERP_THEMES = [
  { id: 'aurora', name: 'Ocean Blue', short: 'Blue', swatch: '#0284c7', description: 'Clean ocean blue accents on crisp light surfaces' },
  { id: 'indigo', name: 'Executive Indigo', short: 'Indigo', swatch: '#1e40af', description: 'Classic enterprise slate with deep indigo highlights' },
  { id: 'emerald', name: 'Forest Emerald', short: 'Emerald', swatch: '#059669', description: 'Fresh emerald green accents for a calm business look' },
  { id: 'violet', name: 'Royal Violet', short: 'Violet', swatch: '#7c3aed', description: 'Modern royal violet accents on soft neutral surfaces' },
  { id: 'amber', name: 'Warm Amber', short: 'Amber', swatch: '#d97706', description: 'Energetic warm amber highlights with clean contrast' },
  { id: 'rose', name: 'Modern Rose', short: 'Rose', swatch: '#e11d48', description: 'Crisp crimson-rose brand highlights on light porcelain' },
  { id: 'obsidian', name: 'Midnight Dark', short: 'Dark', swatch: '#0f172a', description: 'Low-glare dark workspace with sky cyan accents' },
];

const THEME_STORAGE_KEY = 'soilex_erp_theme_v2';
const DENSITY_STORAGE_KEY = 'erp_ui_density_v1';
const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved && ERP_THEMES.some((t) => t.id === saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return 'aurora';
  });

  const [density, setDensityState] = useState(() => {
    try {
      const saved = localStorage.getItem(DENSITY_STORAGE_KEY);
      if (saved === 'compact' || saved === 'cozy') return saved;
    } catch {
      // ignore storage errors
    }
    return 'cozy';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-density', density);
    try {
      localStorage.setItem(DENSITY_STORAGE_KEY, density);
    } catch {
      // ignore storage errors
    }
  }, [density]);

  const setDensity = (mode) => setDensityState(mode === 'compact' ? 'compact' : 'cozy');
  const toggleDensity = () => setDensityState((d) => (d === 'compact' ? 'cozy' : 'compact'));

  const cycleTheme = () => {
    const idx = ERP_THEMES.findIndex((t) => t.id === theme);
    setTheme(ERP_THEMES[(idx + 1) % ERP_THEMES.length].id);
  };

  const activeThemeMeta = ERP_THEMES.find((t) => t.id === theme) || ERP_THEMES[0];

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        cycleTheme,
        themes: ERP_THEMES,
        activeThemeMeta,
        density,
        setDensity,
        toggleDensity,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
