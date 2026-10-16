import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload, FolderOpen, Download, Eye, Shield,
  Search, ChevronRight, FileText, Image, Film, File,
  X, Play, AlertTriangle, Clock,
} from 'lucide-react';
import { filesApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

function formatBytes(b: number) {
  if (!b) return '0 B';
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1048576).toFixed(1)} MB`;
}

function mimeIcon(mime: string) {
  if (mime?.startsWith('image/')) return { icon: Image, color: '#4DB6AC' };
  if (mime?.startsWith('video/')) return { icon: Film, color: '#80CBC4' };
  if (mime === 'application/pdf') return { icon: FileText, color: '#FCA5A5' };
  return { icon: File, color: '#B2DFDB' };
}

const TABS = ['My Uploads', 'Shared with Me'] as const;
type FileTab = (typeof TABS)[number];

function PreviewModal({ file, url, onClose }: { file: any; url: string; onClose: () => void }) {
  const isImage = file.mimeType?.startsWith('image/');
  const isVideo = file.mimeType?.startsWith('video/');
  const isPDF   = file.mimeType === 'application/pdf';

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.92)', zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}>
      <motion.div initial={{ scale: 0.94 }} animate={{ scale: 1 }} exit={{ scale: 0.94 }}
        onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 900, maxHeight: '90vh', background: 'rgba(0,77,64,0.98)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 16, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '0.875rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
          <div style={{ flex: 1, fontWeight: 600, fontSize: '0.9rem', color: '#fff' }}>{file.name}</div>
          <button className="btn btn-ghost btn-sm btn-icon" onClick={onClose}><X size={14} /></button>
        </div>
        <div style={{ flex: 1, overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0, padding: '1rem' }}>
          {isImage && <img src={url} alt={file.name} style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: 8, objectFit: 'contain' }} />}
          {isVideo && <video src={url} controls autoPlay style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: 8 }} />}
          {isPDF && <iframe src={url} title={file.name} style={{ width: '100%', height: '70vh', border: 'none', borderRadius: 8 }} />}
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function StaffFiles() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const [tab, setTab] = useState<FileTab>('My Uploads');
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<{ file: any; url: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['staff-files', tab],
    queryFn: () => filesApi.list({
      shared: tab === 'Shared with Me' ? true : undefined,
      selfOnly: tab === 'My Uploads' ? true : undefined
    }).then((r) => r.data),
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('visibility', 'ONLY_ME'); // Initially private, owner can see
      await filesApi.upload(fd);
      qc.invalidateQueries({ queryKey: ['staff-files'] });
    } catch { alert('Upload failed'); }
    finally { setUploading(false); }
  };

  const handleDownload = async (file: any) => {
    try {
      const res = await filesApi.downloadUrl(file.id);
      window.open(res.data.url, '_blank');
    } catch { alert('Download failed'); }
  };

  const handlePreview = async (file: any) => {
    try {
      const res = await filesApi.downloadUrl(file.id);
      setPreview({ file, url: res.data.url });
    } catch { alert('Preview failed'); }
  };

  const filteredFiles = (data?.data || []).filter((f: any) =>
    f.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="staff-portal">
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1>📁 My Files</h1>
            <p style={{ opacity: 0.5, fontSize: '0.875rem' }}>Upload files to owner or access shared resources</p>
          </div>
          <label style={{ cursor: 'pointer' }}>
            <input ref={fileInputRef} type="file" style={{ display: 'none' }} onChange={handleUpload} />
            <div className="btn btn-primary" style={{ background: '#00897B', borderColor: '#00695C', opacity: uploading ? 0.6 : 1 }}>
              <Upload size={16} /> {uploading ? 'Uploading...' : 'Upload to Owner'}
            </div>
          </label>
        </div>
      </div>

      <div className="page-body">
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
          {TABS.map((t) => (
            <button key={t} onClick={() => setTab(t)}
              className={tab === t ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
              style={tab === t ? { background: '#00796B' } : {}}>
              {t}
            </button>
          ))}
          <div style={{ position: 'relative', marginLeft: 'auto', width: 240 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
            <input className="input" placeholder="Search files..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ paddingLeft: 32, fontSize: '0.85rem' }} />
          </div>
        </div>

        {isLoading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '1rem' }}>
            {Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 140, borderRadius: 12 }} />)}
          </div>
        ) : filteredFiles.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '4rem', opacity: 0.3 }}>
            <FolderOpen size={48} style={{ margin: '0 auto 1rem', display: 'block' }} />
            <p>No files found in this section</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '1rem' }}>
            {filteredFiles.map((f: any) => {
              const { icon: Icon, color } = mimeIcon(f.mimeType);
              return (
                <motion.div key={f.id} whileHover={{ y: -4 }} className="glass"
                  style={{ padding: '0.875rem', borderRadius: 12, background: 'rgba(0,121,107,0.05)', border: '1px solid rgba(0,121,107,0.15)' }}>
                  <div style={{ height: 80, borderRadius: 8, background: `${color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '0.75rem' }}>
                    <Icon size={32} color={color} />
                  </div>
                  <div style={{ fontWeight: 500, fontSize: '0.85rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.name}</div>
                  <div style={{ fontSize: '0.7rem', opacity: 0.5, marginTop: '0.2rem' }}>{formatBytes(f.sizeBytes)}</div>
                  <div style={{ display: 'flex', gap: '0.375rem', marginTop: '0.75rem' }}>
                    <button className="btn btn-ghost btn-sm btn-icon" onClick={() => handlePreview(f)} title="Preview"><Eye size={14} /></button>
                    <button className="btn btn-ghost btn-sm btn-icon" onClick={() => handleDownload(f)} title="Download"><Download size={14} /></button>
                    <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Shield size={10} color={f.isClean ? '#4ADE80' : '#FCA5A5'} />
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      <AnimatePresence>
        {preview && <PreviewModal file={preview.file} url={preview.url} onClose={() => setPreview(null)} />}
      </AnimatePresence>
    </div>
  );
}
