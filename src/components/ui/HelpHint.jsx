import React, { useState } from 'react';
import { HelpCircle } from 'lucide-react';

export function HelpHint({ text, className = '' }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  return (
    <span
      className={`relative inline-flex items-center align-middle ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label="Help hint"
        className="p-0.5 rounded-full hover:bg-[var(--erp-surface-muted)] transition-colors"
        style={{ color: 'var(--erp-text-muted)' }}
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          style={{
            backgroundColor: 'var(--erp-surface-raised)',
            borderColor: 'var(--erp-border-strong)',
            color: 'var(--erp-text)',
            boxShadow: '0 10px 28px rgba(15, 23, 42, 0.16)',
          }}
          className="absolute z-50 left-1/2 -translate-x-1/2 bottom-full mb-2 w-60 rounded-[8px] border px-3 py-2 text-[11px] font-medium leading-relaxed pointer-events-none"
        >
          {text}
        </span>
      )}
    </span>
  );
}
