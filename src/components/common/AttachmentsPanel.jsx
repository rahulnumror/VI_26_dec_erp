import React, { useState, useEffect, useRef } from 'react';
import { Paperclip, Upload, Download, Trash2, FileText } from 'lucide-react';
import api from '../../services/api';
import { useFeedback } from '../ui';

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AttachmentsPanel({ entityType, entityId }) {
  const feedback = useFeedback();
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState(null);
  const inputRef = useRef(null);

  const loadFiles = async () => {
    if (!entityType || !entityId) return;
    setLoading(true);
    const rows = await api.listAttachments(entityType, entityId);
    setFiles(Array.isArray(rows) ? rows : []);
    setLoading(false);
  };

  useEffect(() => {
    loadFiles();
  }, [entityType, entityId]);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setMsg(null);
    const res = await api.uploadAttachment(entityType, entityId, file);
    if (res.ok) {
      setMsg({ type: 'ok', text: `Uploaded ${file.name}` });
      loadFiles();
    } else {
      setMsg({ type: 'err', text: res.error || 'Upload failed' });
    }
    setUploading(false);
    if (inputRef.current) inputRef.current.value = '';
    setTimeout(() => setMsg(null), 3500);
  };

  const handleDelete = async (att) => {
    const ok = await feedback.confirm({
      title: 'Delete attachment',
      message: `Delete attachment "${att.filename}"?`,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    const deleted = await api.deleteAttachment(att.id);
    if (deleted) {
      feedback.success(`Removed "${att.filename}".`);
      loadFiles();
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center space-x-1.5 text-[10px] font-black uppercase tracking-wider text-slate-600">
          <Paperclip className="w-3.5 h-3.5 text-slate-400" />
          <span>Attachments ({files.length})</span>
        </div>
        <div>
          <input
            ref={inputRef}
            type="file"
            onChange={handleUpload}
            className="hidden"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.xlsx,.xls,.doc,.docx,.txt"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10.5px] font-bold disabled:opacity-50"
          >
            <Upload className="w-3 h-3" />
            <span>{uploading ? 'Uploading…' : 'Attach File'}</span>
          </button>
        </div>
      </div>

      {msg && (
        <div className={`text-[10.5px] font-semibold px-2.5 py-1 rounded ${msg.type === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
          {msg.text}
        </div>
      )}

      {loading ? (
        <p className="text-[11px] text-slate-400">Loading attachments…</p>
      ) : files.length === 0 ? (
        <p className="text-[11px] text-slate-400">No files attached yet (PDF, images, CSV, Excel, Word — max 10 MB).</p>
      ) : (
        <div className="space-y-1.5">
          {files.map((f) => (
            <div key={f.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
              <div className="flex items-center space-x-2 min-w-0">
                <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 truncate">{f.filename}</div>
                  <div className="text-[10px] text-slate-400">{formatBytes(f.size_bytes)} · {f.uploaded_by}</div>
                </div>
              </div>
              <div className="flex items-center space-x-1 shrink-0">
                <button
                  type="button"
                  title="Download"
                  onClick={() => api.downloadAttachment(f.id, f.filename)}
                  className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Delete"
                  onClick={() => handleDelete(f)}
                  className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
