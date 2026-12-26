import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  LogIn,
  Mail,
  Lock,
  AlertCircle,
  ShieldCheck,
  Eye,
  EyeOff,
  Globe2,
  Layers,
  Activity,
  Blocks,
} from 'lucide-react';

const HIGHLIGHTS = [
  { icon: Globe2, title: 'Multi-Currency Engine', desc: 'Live FX conversion across trade, AR/AP & executive KPIs' },
  { icon: Activity, title: 'Real-Time Operations', desc: 'End-to-end order-to-cash, procurement, stock & payroll' },
  { icon: Layers, title: 'Role-Based Governance', desc: '403 granular permissions with approval thresholds & audit trail' },
  { icon: Blocks, title: 'Low-Code Extensibility', desc: 'Configurable forms, workflows & custom ERP apps without redeploys' },
];

export default function LoginPage() {
  const { login, authConfig } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const brandName = authConfig?.companyName || 'Your Company ERP';
  const brandTagline = authConfig?.tagline || 'Enterprise Resource Planning Suite';
  const showDemoQuickFill = Boolean(authConfig?.exposeDemoLogin);
  const demoEmails = Array.isArray(authConfig?.demoAccounts) ? authConfig.demoAccounts : [];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Please enter both email and password.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const result = await login(email.trim(), password);
      if (!result?.success) {
        setError(result?.message || 'Login failed. Please check your credentials.');
      }
    } catch (err) {
      setError(err?.message || 'Unable to reach server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12" style={{ backgroundColor: 'var(--erp-bg)' }}>
      {/* ─── Left Brand Panel (Desktop) ─── */}
      <div
        className="hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between p-12 text-white relative overflow-hidden"
        style={{
          background: 'linear-gradient(145deg, var(--erp-primary-hover) 0%, var(--erp-primary) 60%, var(--erp-accent) 100%)',
        }}
      >
        <div
          className="absolute inset-0 opacity-[0.07] pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)',
            backgroundSize: '28px 28px',
          }}
        />
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-11 h-11 rounded-[12px] bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center overflow-hidden shadow-sm">
            {authConfig?.logoUrl ? (
              <img src={authConfig.logoUrl} alt={brandName} className="w-full h-full object-contain p-1 bg-white" />
            ) : (
              <ShieldCheck className="w-6 h-6 text-white" />
            )}
          </div>
          <div>
            <div className="text-base font-display font-bold tracking-tight leading-tight">{brandName}</div>
            <div className="text-[11px] text-white/80 font-medium">{brandTagline}</div>
          </div>
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 border border-white/20 text-[11px] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
              Enterprise Workspace Ready
            </span>
            <h1 className="text-3xl xl:text-4xl font-display font-bold tracking-tight leading-[1.15]">
              One unified command center for trade, finance &amp; people.
            </h1>
            <p className="text-sm text-white/85 leading-relaxed">
              Manage export &amp; import operations, multi-warehouse inventory, general ledger, payroll, and configurable workflows with full audit traceability.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-[10px] bg-white/10 backdrop-blur-sm border border-white/15 p-3.5 space-y-1"
                >
                  <div className="flex items-center gap-2">
                    <Icon className="w-4 h-4 text-white/95 shrink-0" />
                    <span className="text-xs font-semibold">{item.title}</span>
                  </div>
                  <p className="text-[11px] text-white/75 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-[11px] text-white/70">
          <span>© {new Date().getFullYear()} {brandName}</span>
          <span>Secured with RBAC &amp; Audit Logging</span>
        </div>
      </div>

      {/* ─── Right Form Panel ─── */}
      <div className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-[400px] space-y-6">
          {/* Mobile Brand Header */}
          <div className="flex lg:hidden items-center gap-3">
            <div
              className="w-10 h-10 rounded-[10px] flex items-center justify-center text-white overflow-hidden shadow-xs"
              style={{ backgroundColor: 'var(--erp-primary)' }}
            >
              {authConfig?.logoUrl ? (
                <img src={authConfig.logoUrl} alt={brandName} className="w-full h-full object-contain p-1 bg-white" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="text-sm font-display font-bold" style={{ color: 'var(--erp-text)' }}>{brandName}</div>
              <div className="text-[11px]" style={{ color: 'var(--erp-text-muted)' }}>{brandTagline}</div>
            </div>
          </div>

          <div className="erp-card relative overflow-hidden p-7 space-y-5">
            <span
              className="absolute inset-x-0 top-0 h-[2px]"
              style={{ background: 'linear-gradient(90deg, transparent, var(--erp-primary), var(--erp-accent), transparent)' }}
            />
            <div>
              <h2 className="text-xl font-display font-bold tracking-tight" style={{ color: 'var(--erp-text)' }}>
                Sign in
              </h2>
              <p className="text-xs mt-1" style={{ color: 'var(--erp-text-muted)' }}>
                Enter your corporate email and password to continue to {brandName}.
              </p>
            </div>

            {error && (
              <div
                style={{
                  backgroundColor: 'var(--erp-danger-soft)',
                  borderColor: 'var(--erp-danger)',
                  color: 'var(--erp-danger-text)',
                }}
                className="flex items-start gap-2 p-3 border rounded-[8px] text-xs font-medium"
                role="alert"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--erp-danger)' }} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="text-xs font-semibold block" style={{ color: 'var(--erp-text)' }}>
                  Work email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--erp-text-muted)' }} />
                  <input
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    disabled={loading}
                    style={{
                      backgroundColor: 'var(--erp-surface-muted)',
                      borderColor: 'var(--erp-border-strong)',
                      color: 'var(--erp-text)',
                    }}
                    className="w-full border rounded-[8px] pl-10 pr-3 py-2.5 text-sm focus:outline-none disabled:opacity-60 transition-colors"
                    autoComplete="email"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="login-password" className="text-xs font-semibold block" style={{ color: 'var(--erp-text)' }}>
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--erp-text-muted)' }} />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    disabled={loading}
                    style={{
                      backgroundColor: 'var(--erp-surface-muted)',
                      borderColor: 'var(--erp-border-strong)',
                      color: 'var(--erp-text)',
                    }}
                    className="w-full border rounded-[8px] pl-10 pr-10 py-2.5 text-sm focus:outline-none disabled:opacity-60 transition-colors"
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    style={{ color: 'var(--erp-text-muted)' }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 hover:opacity-80"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                style={{ backgroundColor: 'var(--erp-primary)', color: '#ffffff' }}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 disabled:opacity-55 text-sm font-semibold rounded-[8px] hover:opacity-90 transition-opacity shadow-xs"
              >
                {loading ? (
                  <span>Signing in…</span>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Sign In</span>
                  </>
                )}
              </button>
            </form>

            {showDemoQuickFill && demoEmails.length > 0 && (
              <div className="pt-4 border-t space-y-2" style={{ borderColor: 'var(--erp-border)' }}>
                <p className="text-[11px] font-semibold" style={{ color: 'var(--erp-text-muted)' }}>
                  Development accounts (click to autofill email)
                </p>
                <div className="space-y-1.5">
                  {demoEmails.map((acct, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setEmail(acct.email);
                        setError('');
                      }}
                      style={{
                        backgroundColor: 'var(--erp-surface-muted)',
                        borderColor: 'var(--erp-border)',
                      }}
                      className="w-full text-left px-3 py-2 rounded-[8px] border hover:border-[var(--erp-primary)] transition-colors flex items-center justify-between gap-2"
                    >
                      <span className="text-xs font-mono truncate" style={{ color: 'var(--erp-text)' }}>{acct.email}</span>
                      <span
                        style={{ backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)' }}
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0"
                      >
                        {acct.role}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
