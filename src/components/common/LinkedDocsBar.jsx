import React, { useState, useEffect } from 'react';
import { Link2 } from 'lucide-react';
import api from '../../services/api';

export default function LinkedDocsBar({ entityType, entityId }) {
  const [links, setLinks] = useState([]);

  useEffect(() => {
    if (!entityType || !entityId) return;
    let active = true;
    api.getLinkedDocs(entityType, entityId).then((rows) => {
      if (active) setLinks(Array.isArray(rows) ? rows : []);
    });
    return () => { active = false; };
  }, [entityType, entityId]);

  if (!links.length) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
      <div className="flex items-center space-x-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500">
        <Link2 className="w-3.5 h-3.5 text-slate-400" />
        <span>Linked Documents</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {links.map((lk) => (
          <div
            key={lk.label}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center space-x-1.5 ${
              lk.count > 0
                ? 'bg-white border-sky-200 text-sky-900 shadow-2xs'
                : 'bg-white/60 border-slate-200 text-slate-400'
            }`}
          >
            <span>{lk.label}</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                lk.count > 0 ? 'bg-sky-100 text-sky-700' : 'bg-slate-100 text-slate-400'
              }`}
            >
              {lk.count}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
