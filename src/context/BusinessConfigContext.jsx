import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';

const DEFAULT_BRANDING = {
  company_name: 'Your Company Name',
  company_short_name: 'ERP',
  tagline: 'Enterprise Resource Planning',
  primary_color: '#0284c7',
  default_theme: 'aurora',
  base_currency: 'USD',
  date_format: 'YYYY-MM-DD',
  leave_quotas: { annual: 18, sick: 12, casual: 6 },
  logo_url: '',
  favicon_url: '',
  module_flags: {},
  menu_labels: {},
};

const THEME_STORAGE_KEY = 'soilex_erp_theme_v2';
const BusinessConfigContext = createContext(null);

export function BusinessConfigProvider({ children }) {
  const [branding, setBranding] = useState(DEFAULT_BRANDING);

  const applyBrandingToDom = useCallback((cfg) => {
    if (!cfg) return;
    if (cfg.company_name) {
      document.title = `${cfg.company_name} — ERP`;
    }
    if (cfg.primary_color && /^#[0-9a-fA-F]{6}$/.test(cfg.primary_color)) {
      document.documentElement.style.setProperty('--erp-primary', cfg.primary_color);
    }
    if (cfg.favicon_url) {
      let link = document.querySelector("link[rel~='icon']");
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = cfg.favicon_url;
    }
    // Apply configured default_theme ONLY when user has no personal override saved yet
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (!savedTheme && cfg.default_theme) {
        document.documentElement.setAttribute('data-theme', cfg.default_theme);
        localStorage.setItem(THEME_STORAGE_KEY, cfg.default_theme);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const refreshBranding = useCallback(async () => {
    try {
      const data = await api.getPublicBranding();
      if (data && typeof data === 'object') {
        const merged = { ...DEFAULT_BRANDING, ...data };
        setBranding(merged);
        applyBrandingToDom(merged);
      }
    } catch {
      // Keep defaults when offline
    }
  }, [applyBrandingToDom]);

  useEffect(() => {
    refreshBranding();
  }, [refreshBranding]);

  const isModuleEnabled = useCallback(
    (moduleKey) => {
      const flags = branding?.module_flags;
      if (!flags || typeof flags !== 'object' || !(moduleKey in flags)) return true;
      return Boolean(flags[moduleKey]);
    },
    [branding]
  );

  const formatDate = useCallback(
    (val) => {
      if (!val) return '—';
      const s = String(val).trim().slice(0, 10);
      const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) return s;
      const [, yyyy, mm, dd] = m;
      const fmt = branding?.date_format || 'YYYY-MM-DD';
      if (fmt === 'DD-MM-YYYY') return `${dd}-${mm}-${yyyy}`;
      if (fmt === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
      return `${yyyy}-${mm}-${dd}`;
    },
    [branding]
  );

  const getMenuLabel = useCallback(
    (key, fallback) => {
      const custom = branding?.menu_labels?.[key];
      return custom && String(custom).trim() ? String(custom).trim() : fallback;
    },
    [branding]
  );

  return (
    <BusinessConfigContext.Provider
      value={{
        branding,
        refreshBranding,
        isModuleEnabled,
        getMenuLabel,
        formatDate,
        leaveQuotas: branding?.leave_quotas || DEFAULT_BRANDING.leave_quotas,
      }}
    >
      {children}
    </BusinessConfigContext.Provider>
  );
}

export function useBusinessConfig() {
  const ctx = useContext(BusinessConfigContext);
  if (!ctx) {
    throw new Error('useBusinessConfig must be used within a BusinessConfigProvider');
  }
  return ctx;
}
