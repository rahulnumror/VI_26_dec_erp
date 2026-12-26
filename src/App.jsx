import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { BusinessConfigProvider, useBusinessConfig } from './context/BusinessConfigContext';
import { CurrencyProvider } from './context/CurrencyContext';
import { FeedbackProvider } from './components/ui/FeedbackProvider';
import AppShell from './components/layout/AppShell';
import LoginPage from './components/auth/LoginPage';
import ErrorBoundary from './components/common/ErrorBoundary';

function AuthenticatedApp() {
  const { isAuthenticated, loading } = useAuth();
  const { branding } = useBusinessConfig();

  if (loading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ backgroundColor: 'var(--erp-bg)' }}
      >
        <div className="text-center">
          <div
            className="w-12 h-12 border-4 border-t-transparent rounded-full animate-spin mx-auto mb-4"
            style={{ borderColor: 'var(--erp-primary)', borderTopColor: 'transparent' }}
          />
          <p className="text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--erp-text-muted)' }}>
            Loading {branding?.company_name || 'ERP'}...
          </p>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary fallbackMessage="The application encountered an unexpected error. Please click retry to recover.">
      {isAuthenticated ? <AppShell /> : <LoginPage />}
    </ErrorBoundary>
  );
}

function App() {
  return (
    <ThemeProvider>
      <BusinessConfigProvider>
        <FeedbackProvider>
          <AuthProvider>
            <CurrencyProvider>
              <AuthenticatedApp />
            </CurrencyProvider>
          </AuthProvider>
        </FeedbackProvider>
      </BusinessConfigProvider>
    </ThemeProvider>
  );
}

export default App;
