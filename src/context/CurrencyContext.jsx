import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { useAuth } from './AuthContext';

const DEFAULT_CURRENCIES = [
  { code: 'USD', name: 'US Dollar', symbol: '$', decimal_places: 2, locale: 'en-US', is_base: true, is_active: true },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', decimal_places: 2, locale: 'en-IN', is_base: false, is_active: true },
  { code: 'EUR', name: 'Euro', symbol: '€', decimal_places: 2, locale: 'de-DE', is_base: false, is_active: true },
  { code: 'VND', name: 'Vietnamese Dong', symbol: '₫', decimal_places: 0, locale: 'vi-VN', is_base: false, is_active: true },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED', decimal_places: 2, locale: 'en-AE', is_base: false, is_active: true },
  { code: 'GBP', name: 'British Pound', symbol: '£', decimal_places: 2, locale: 'en-GB', is_base: false, is_active: true },
];

const DEFAULT_RATES = {
  USD: 1,
  INR: 84.5,
  EUR: 0.92,
  VND: 25450,
  AED: 3.6725,
  GBP: 0.79,
};

const DISPLAY_CURRENCY_KEY = 'erp_display_currency_v1';
const CurrencyContext = createContext(null);

export function CurrencyProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [currencies, setCurrencies] = useState(DEFAULT_CURRENCIES);
  const [baseCurrency, setBaseCurrency] = useState('USD');
  const [rates, setRates] = useState(DEFAULT_RATES);
  const [displayCurrency, setDisplayCurrencyState] = useState(() => {
    try {
      return localStorage.getItem(DISPLAY_CURRENCY_KEY) || 'USD';
    } catch {
      return 'USD';
    }
  });
  const [syncing, setSyncing] = useState(false);

  const refreshCurrencies = useCallback(async () => {
    try {
      const data = await api.getCurrencies();
      if (data && Array.isArray(data.currencies) && data.currencies.length > 0) {
        setCurrencies(data.currencies);
        if (data.baseCurrency) setBaseCurrency(data.baseCurrency);
        if (data.latestRates && typeof data.latestRates === 'object') {
          setRates({ ...DEFAULT_RATES, ...data.latestRates });
        }
      }
    } catch {
      // Keep defaults offline
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      refreshCurrencies();
    }
  }, [isAuthenticated, refreshCurrencies]);

  const setDisplayCurrency = useCallback((code) => {
    const cc = String(code || 'USD').toUpperCase();
    setDisplayCurrencyState(cc);
    try {
      localStorage.setItem(DISPLAY_CURRENCY_KEY, cc);
    } catch {
      // ignore
    }
  }, []);

  const getRate = useCallback(
    (fromCode, toCode) => {
      const fc = String(fromCode || baseCurrency).toUpperCase();
      const tc = String(toCode || baseCurrency).toUpperCase();
      if (fc === tc) return 1;
      const fromRate = Number(rates[fc]);
      const toRate = Number(rates[tc]);
      if (fromRate > 0 && toRate > 0) {
        return toRate / fromRate;
      }
      return 1;
    },
    [rates, baseCurrency]
  );

  const convert = useCallback(
    (amount, fromCode = baseCurrency, toCode = displayCurrency) => {
      const amt = Number(amount) || 0;
      return amt * getRate(fromCode, toCode);
    },
    [getRate, baseCurrency, displayCurrency]
  );

  const formatMoney = useCallback(
    (amount, currencyCode = baseCurrency, opts = {}) => {
      const code = String(currencyCode || baseCurrency || 'USD').toUpperCase();
      const meta = currencies.find((c) => c.code === code);
      const decimals = opts.decimals ?? meta?.decimal_places ?? (code === 'VND' || code === 'JPY' ? 0 : 2);
      const locale = meta?.locale || 'en-US';
      const val = Number(amount ?? 0);
      try {
        return new Intl.NumberFormat(locale, {
          style: 'currency',
          currency: code,
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        }).format(val);
      } catch {
        const sym = meta?.symbol || code;
        return `${sym} ${val.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
      }
    },
    [currencies, baseCurrency]
  );

  const formatInDisplay = useCallback(
    (amount, fromCode = baseCurrency, opts = {}) => {
      return formatMoney(convert(amount, fromCode, displayCurrency), displayCurrency, opts);
    },
    [convert, formatMoney, displayCurrency, baseCurrency]
  );

  const syncRates = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await api.syncExchangeRates(baseCurrency);
      await refreshCurrencies();
      return res;
    } finally {
      setSyncing(false);
    }
  }, [baseCurrency, refreshCurrencies]);

  return (
    <CurrencyContext.Provider
      value={{
        currencies,
        baseCurrency,
        displayCurrency,
        setDisplayCurrency,
        rates,
        getRate,
        convert,
        formatMoney,
        formatInDisplay,
        syncRates,
        syncing,
        refreshCurrencies,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) {
    throw new Error('useCurrency must be used within a CurrencyProvider');
  }
  return ctx;
}
