import React from 'react';

const CONTROL_CLASS =
  'w-full rounded-[6px] border px-3 py-2 text-xs transition-colors focus:outline-none disabled:opacity-60';

const controlStyle = {
  backgroundColor: 'var(--erp-surface)',
  borderColor: 'var(--erp-border-strong)',
  color: 'var(--erp-text)',
};

export function FormField({ label, required, help, error, children, className = '' }) {
  return (
    <div className={`space-y-1 ${className}`}>
      {label && (
        <label className="text-[11px] font-semibold block" style={{ color: 'var(--erp-text)' }}>
          {label}
          {required && <span style={{ color: 'var(--erp-danger)' }} className="ml-0.5">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="text-[11px] font-medium" style={{ color: 'var(--erp-danger-text)' }}>{error}</p>
      ) : help ? (
        <p className="text-[11px]" style={{ color: 'var(--erp-text-muted)' }}>{help}</p>
      ) : null}
    </div>
  );
}

export function Input({ className = '', ...props }) {
  return <input style={controlStyle} className={`${CONTROL_CLASS} ${className}`} {...props} />;
}

export function Select({ className = '', children, ...props }) {
  return (
    <select style={controlStyle} className={`${CONTROL_CLASS} ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className = '', ...props }) {
  return <textarea style={controlStyle} className={`${CONTROL_CLASS} ${className}`} {...props} />;
}
