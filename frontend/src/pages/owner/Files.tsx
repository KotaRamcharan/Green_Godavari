import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload, FolderOpen, Download, Eye, Trash2, RefreshCw, Shield,
  Search, ChevronRight, FileText, Image, Film, File, History,
  X, ZoomIn, Play, ChevronLeft, AlertTriangle,
} from 'lucide-react';
import { filesApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

// ── Helpers ───────────────────────────────────────────────────
function formatBytes(b: number) {
  if (!b) return '0 B';
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1048576).toFixed(1)} MB`;
}

function mimeIcon(mime: string) {
  if (mime?.startsWith('image/')) return { icon: Image, color: '#60A5FA' };
  if (mime?.startsWith('video/')) return { icon: Film, color: '#C084FC' };
  if (mime === 'application/pdf') return { icon: FileText, color: '#FCA5A5' };
  return { icon: File, color: '#9FA8DA' };
}

const TABS = ['My Files', 'Shared with Me', 'Trash', 'Audit Log'] as const;
type FileTab = (typeof TABS)[number];

// ── In-browser preview modal ─────────────────────────────────
function PreviewModal({ file, url, onClose }: { file: any; url: string; onClose: () => void }) {
  const isImage = file.mimeType?.startsWith('image/');
  const isVideo = file.mimeType?.startsWith('video/');
  const isPDF   = file.mimeType === 'application/pdf';

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.88)', zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}>
      <motion.div initial={{ scale: 0.94 }} animate={{ scale: 1 }} exit={{ scale: 0.94 }}
        onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 900, maxHeight: '90vh', background: 'rgba(8,16,64,0.97)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 16, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div style={{ padding: '0.875rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
          <div style={{ flex: 1, fontWeight: 600, fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.name}</div>
          <div style={{ fontSize: '0.75rem', opacity: 0.4 }}>{formatBytes(file.sizeBytes)}</div>
          <a href={url} download={file.name} className="btn btn-ghost btn-sm btn-icon" title="Download"><Download size={14} /></a>
          <button className="btn btn-ghost btn-sm btn-icon" onClick={onClose}><X size={14} /></button>
        </div>
        {/* Content */}
        <div style={{ flex: 1, overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0, padding: '1rem', background: 'rgba(0,0,0,0.3)' }}>
          {isImage && <img src={url} alt={file.name} style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: 8, objectFit: 'contain' }} />}
          {isVideo && <video src={url} controls autoPlay style={{ maxWidth: '100%', maxHeight: '70vh', borderRadius: 8 }} />}
          {isPDF && <iframe src={url} title={file.name} style={{ width: '100%', height: '70vh', border: 'none', borderRadius: 8 }} />}
          {!isImage && !isVideo && !isPDF && (
            <div style={{ textAlign: 'center', opacity: 0.4 }}>
              <File size={48} style={{ margin: '0 auto 1rem', display: 'block' }} />
              <p>Preview not available for this file type</p>
              <a href={url} download className="btn btn-primary" style={{ marginTop: '1rem', display: 'inline-flex' }}><Download size={14} /> Download to view</a>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

// ── File card ─────────────────────────────────────────────────
function FileCard({ file, onPreview, onDownload, onDelete, onRestore, isTrash }: any) {
  const { icon: IconComp, color } = mimeIcon(file.mimeType);
  const isImage = file.mimeType?.startsWith('image/');
  const isVideo = file.mimeType?.startsWith('video/');
  const isPDF   = file.mimeType === 'application/pdf';
  const canPreview = isImage || isVideo || isPDF;

  return (
    <motion.div whileHover={{ y: -3, scale: 1.01 }} layout
      className="glass" style={{
        padding: '1rem', cursor: 'default',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: 12, background: 'rgba(255,255,255,0.03)',
        opacity: file.isDeleted ? 0.6 : 1,
        display: 'flex', flexDirection: 'column', gap: '0.375rem',
      }}>
      {/* Icon / thumbnail */}
      <div style={{
        height: 88, borderRadius: 8, marginBottom: '0.25rem',
        background: isImage && file.thumbnailUrl ? `url(${file.thumbnailUrl}) center/cover no-repeat` : `${color}10`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        border: `1px solid ${color}15`, flexShrink: 0, position: 'relative', overflow: 'hidden',
      }}>
        {(!isImage || !file.thumbnailUrl) && <IconComp size={32} color={color} />}
        {canPreview && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0)', transition: 'background 0.2s' }}
            className="preview-hover" onClick={() => onPreview(file)}>
            {isVideo ? <Play size={28} color="#fff" style={{ opacity: 0.8 }} /> : <Eye size={20} color="#fff" style={{ opacity: 0 }} className="preview-icon" />}
          </div>
        )}
      </div>

      <div style={{ fontWeight: 600, fontSize: '0.82rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={file.name}>{file.name}</div>
      <div style={{ fontSize: '0.7rem', opacity: 0.4 }}>{formatBytes(file.sizeBytes)} · v{file.versionCount || 1}</div>

      {/* Virus scan */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.65rem' }}>
        <Shield size={9} color={!file.isVirusScanned ? '#FCD34D' : file.isClean ? '#4ADE80' : '#EF4444'} />
        <span style={{ opacity: 0.5 }}>{!file.isVirusScanned ? 'Scanning…' : file.isClean ? 'Clean' : '⚠ THREAT'}</span>
        {!file.isClean && <AlertTriangle size={9} color="#EF4444" />}
      </div>

      {/* Visibility */}
      <div style={{ fontSize: '0.65rem', opacity: 0.4 }}>
        👁 {file.visibility?.replace(/_/g, ' ')}
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: '0.375rem', marginTop: '0.375rem' }}>
        {canPreview && (
          <button className="btn btn-ghost btn-sm btn-icon" title="Preview" style={{ flex: 1, justifyContent: 'center' }} onClick={() => onPreview(file)}>
            <Eye size={13} />
          </button>
        )}
        <button className="btn btn-ghost btn-sm btn-icon" title="Download" style={{ flex: 1, justifyContent: 'center' }} onClick={() => onDownload(file)}>
          <Download size={13} />
        </button>
        {isTrash
          ? <button className="btn btn-ghost btn-sm btn-icon" title="Restore (30-day)" style={{ flex: 1, justifyContent: 'center', color: '#4ADE80' }} onClick={() => onRestore(file.id)}>
              <RefreshCw size={13} />
            </button>
          : <button className="btn btn-danger btn-sm btn-icon" title="Move to Trash" style={{ flex: 1, justifyContent: 'center' }} onClick={() => onDelete(file.id)}>
              <Trash2 size={13} />
            </button>
        }
      </div>
    </motion.div>
  );
}

// ── MAIN ─────────────────────────────────────────────────────
export default function FilesPage() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const [tab, setTab] = useState<FileTab>('My Files');
  const [folder, setFolder] = useState('/');
  const [folderPath, setFolderPath] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<{ file: any; url: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const queryParams = {
    folder,
    isDeleted: tab === 'Trash' ? true : false,
    shared: tab === 'Shared with Me' ? true : undefined,
  };

  const { data, isLoading } = useQuery({
    queryKey: ['files', tab, folder],
    queryFn: () => filesApi.list(queryParams).then((r) => r.data),
  });

  const { data: auditData, isLoading: auditLoading } = useQuery({
    queryKey: ['files', 'audit'],
    queryFn: () => filesApi.auditLog().then((r) => r.data).catch(() => []),
    enabled: tab === 'Audit Log',
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => filesApi.delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['files'] }),
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) => filesApi.restore(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['files'] }),
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 52428800) return alert('File exceeds 50MB limit');
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', folder);
      fd.append('visibility', 'ONLY_ME');
      await filesApi.upload(fd);
      qc.invalidateQueries({ queryKey: ['files'] });
    } catch { alert('Upload failed'); }
    finally { setUploading(false); if (fileInputRef.current) fileInputRef.current.value = ''; }
  };

  const handlePreview = async (file: any) => {
    try {
      const res = await filesApi.downloadUrl(file.id);
      setPreview({ file, url: res.data.url });
    } catch { alert('Could not load preview'); }
  };

  const handleDownload = async (file: any) => {
    try {
      const res = await filesApi.downloadUrl(file.id);
      const a = document.createElement('a'); a.href = res.data.url; a.download = file.name; a.click();
    } catch { alert('Download failed'); }
  };

  const navigateFolder = (name: string) => {
    setFolderPath((prev) => [...prev, name]);
    setFolder([...folderPath, name].join('/') || '/');
  };

  const navigateBreadcrumb = (idx: number) => {
    const newPath = folderPath.slice(0, idx);
    setFolderPath(newPath);
    setFolder(newPath.length ? newPath.join('/') : '/');
  };

  const files = (data?.data || []).filter((f: any) =>
    !search || f.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1>📁 File Manager</h1>
            <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>
              S3 storage · Pre-signed URLs · ClamAV scanned · Version history · Audit log
            </p>
          </div>
          <label style={{ cursor: 'pointer' }}>
            <input ref={fileInputRef} type="file" style={{ display: 'none' }} onChange={handleUpload}
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.webp,.gif,.mp4,.mov,.zip,.rar,.csv,.txt" />
            <div className="btn btn-primary-owner" style={{ opacity: uploading ? 0.6 : 1, pointerEvents: uploading ? 'none' : 'auto' }}>
              <Upload size={15} /> {uploading ? 'Uploading...' : 'Upload File'}
            </div>
          </label>
        </div>
      </div>

      <div className="page-body">
        {/* Tabs */}
        <div style={{ display: 'flex', gap: '0.375rem', marginBottom: '1rem', borderBottom: '1px solid rgba(255,255,255,0.07)', paddingBottom: '0.75rem' }}>
          {TABS.map((t) => (
            <button key={t} onClick={() => setTab(t)} className={tab === t ? 'btn btn-primary-owner btn-sm' : 'btn btn-ghost btn-sm'}>{t}</button>
          ))}
        </div>

        {/* Breadcrumb (non-audit tabs) */}
        {tab !== 'Audit Log' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', marginBottom: '1rem', fontSize: '0.82rem', opacity: 0.55 }}>
            <button className="btn btn-ghost btn-sm" style={{ padding: '0.2rem 0.5rem' }} onClick={() => navigateBreadcrumb(0)}>
              <FolderOpen size={13} /> Root
            </button>
            {folderPath.map((seg, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                <ChevronRight size={12} style={{ opacity: 0.4 }} />
                <button className="btn btn-ghost btn-sm" style={{ padding: '0.2rem 0.5rem' }} onClick={() => navigateBreadcrumb(i + 1)}>{seg}</button>
              </div>
            ))}
          </div>
        )}

        {/* Search */}
        {tab !== 'Audit Log' && (
          <div style={{ position: 'relative', marginBottom: '1rem', maxWidth: 360 }}>
            <Search size={13} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
            <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search files..." style={{ paddingLeft: '2.25rem' }} />
          </div>
        )}

        {/* ── AUDIT LOG ── */}
        {tab === 'Audit Log' && (
          <div className="table-container">
            <table>
              <thead><tr><th>File</th><th>Action</th><th>User</th><th>IP</th><th>Time</th></tr></thead>
              <tbody>
                {auditLoading
                  ? Array.from({ length: 6 }).map((_, i) => <tr key={i}><td colSpan={5}><div className="skeleton" style={{ height: 14, borderRadius: 4 }} /></td></tr>)
                  : (auditData || []).length === 0
                    ? <tr><td colSpan={5} style={{ textAlign: 'center', padding: '3rem', opacity: 0.4 }}>No audit records</td></tr>
                    : (auditData || []).map((a: any) => (
                        <tr key={a.id}>
                          <td style={{ fontWeight: 500 }}>{a.file?.name || '—'}</td>
                          <td><span className={`badge ${a.action === 'DOWNLOAD' ? 'badge-blue' : a.action === 'DELETE' ? 'badge-red' : 'badge-green'}`}>{a.action}</span></td>
                          <td style={{ opacity: 0.7, fontSize: '0.82rem' }}>{a.user?.firstName} {a.user?.lastName}</td>
                          <td style={{ fontFamily: 'monospace', fontSize: '0.78rem', opacity: 0.45 }}>{a.ipAddress || '—'}</td>
                          <td style={{ opacity: 0.6, fontSize: '0.78rem' }}>{new Date(a.createdAt).toLocaleString('en-IN')}</td>
                        </tr>
                      ))
                }
              </tbody>
            </table>
          </div>
        )}

        {/* ── FILE GRID ── */}
        {tab !== 'Audit Log' && (
          isLoading ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '0.75rem' }}>
              {Array.from({ length: 10 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 180, borderRadius: 12 }} />)}
            </div>
          ) : files.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '5rem', opacity: 0.3 }}>
              {tab === 'Trash' ? <><Trash2 size={44} style={{ margin: '0 auto 1rem', display: 'block' }} /><p>Trash is empty · Files auto-purge after 30 days</p></>
                : <><FolderOpen size={44} style={{ margin: '0 auto 1rem', display: 'block' }} /><p>No files here yet. Upload your first file.</p></>
              }
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '0.75rem' }}>
              {files.map((f: any) => (
                <FileCard key={f.id} file={f} isTrash={tab === 'Trash'}
                  onPreview={handlePreview}
                  onDownload={handleDownload}
                  onDelete={(id: string) => { if (confirm(`Move "${f.name}" to trash?`)) deleteMutation.mutate(id); }}
                  onRestore={(id: string) => restoreMutation.mutate(id)}
                />
              ))}
            </div>
          )
        )}
      </div>

      {/* Preview modal */}
      <AnimatePresence>
        {preview && <PreviewModal file={preview.file} url={preview.url} onClose={() => setPreview(null)} />}
      </AnimatePresence>
    </div>
  );
}
