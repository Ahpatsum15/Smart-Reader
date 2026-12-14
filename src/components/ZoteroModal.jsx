import React, { useEffect, useState } from 'react';
import { FolderOpen, RefreshCw, FileUp, AlertCircle, X } from 'lucide-react';

export default function ZoteroModal({ config, openedPaths, onSaveZoteroConfig, onImportPdf, onClose }) {
  const [mode, setMode] = useState('local'); // 'local' | 'web'
  const [zoteroDir, setZoteroDir] = useState(config?.zotero?.dir || '');
  const [userId, setUserId] = useState(config?.zotero?.userId || '');
  const [apiKey, setApiKey] = useState(config?.zotero?.apiKey || '');

  const [collections, setCollections] = useState([]);
  const [selectedCol, setSelectedCol] = useState('');
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!zoteroDir) {
      window.smartReader.detectZoteroLocal().then((res) => {
        if (res?.dir) setZoteroDir(res.dir);
      });
    }
  }, []);

  const handleSync = async () => {
    setLoading(true);
    setStatus('');
    await onSaveZoteroConfig({ dir: zoteroDir, userId, apiKey });
    try {
      const res =
        mode === 'local'
          ? await window.smartReader.listZoteroLocal(zoteroDir)
          : await window.smartReader.fetchZoteroWeb({ userId });
      setCollections(res.collections || []);
      setItems(res.items || []);
      setStatus(`Synced ${res.items?.length || 0} references from ${res.source}.`);
    } catch (err) {
      setStatus(`Sync error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleBrowseDir = async () => {
    const res = await window.smartReader.selectZoteroDir();
    if (res?.dir) setZoteroDir(res.dir);
  };

  const filteredItems = items.filter((it) => {
    if (selectedCol && !(it.collectionIds || []).includes(Number(selectedCol))) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (it.title || '').toLowerCase().includes(q) ||
      (it.authors || '').toLowerCase().includes(q) ||
      (it.tags || []).some((t) => t.toLowerCase().includes(q))
    );
  });

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="wide-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="wide-modal-header">
          <h3>Zotero Library Integration</h3>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minHeight: 0 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              className={`chip-btn ${mode === 'local' ? 'chip-active' : ''}`}
              onClick={() => setMode('local')}
            >
              Local Zotero SQLite (Read-Only)
            </button>
            <button
              className={`chip-btn ${mode === 'web' ? 'chip-active' : ''}`}
              onClick={() => setMode('web')}
            >
              Zotero Web API
            </button>
            {status && <span style={{ fontSize: 12, color: '#9aa4b8', marginLeft: 'auto' }}>{status}</span>}
          </div>

          {mode === 'local' ? (
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="search-input"
                value={zoteroDir}
                onChange={(e) => setZoteroDir(e.target.value)}
                placeholder="/home/user/Zotero"
              />
              <button className="btn" onClick={handleBrowseDir}>
                <FolderOpen size={14} />
                <span>Browse</span>
              </button>
              <button className="btn btn-primary" onClick={handleSync} disabled={loading}>
                <RefreshCw size={14} />
                <span>{loading ? 'Reading...' : 'Load Library'}</span>
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="search-input"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                placeholder="Zotero User ID"
              />
              <input
                type="password"
                className="search-input"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={config?.zotero?.hasApiKey && !apiKey ? 'Saved securely; leave blank to keep it' : 'Zotero API Key'}
              />
              <button className="btn btn-primary" onClick={handleSync} disabled={loading}>
                <RefreshCw size={14} />
                <span>{loading ? 'Syncing...' : 'Sync Web API'}</span>
              </button>
            </div>
          )}

          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="search-input"
              placeholder="Filter references by title, author, or tag..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {collections.length > 0 && (
              <select
                className="compact-select"
                style={{ maxWidth: 220 }}
                value={selectedCol}
                onChange={(e) => setSelectedCol(e.target.value)}
              >
                <option value="">All Collections</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="zotero-items-list">
            {filteredItems.map((it) => {
              const alreadyOpen = it.pdfPath && openedPaths.has(it.pdfPath);
              return (
                <div key={it.key} className="zotero-item-card">
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{it.title}</div>
                    <div style={{ fontSize: 11.5, color: '#9aa4b8', marginTop: 2 }}>
                      {it.authors || 'Unknown authors'} {it.year ? `(${it.year})` : ''}
                      {it.doi ? ` · DOI: ${it.doi}` : ''}
                    </div>
                  </div>
                  {it.missingAttachment ? (
                    <span className="rag-pill indexing" title="No local PDF attachment found">
                      <AlertCircle size={11} style={{ verticalAlign: 'middle', marginRight: 3 }} />
                      No PDF
                    </span>
                  ) : (
                    <button
                      className={`btn ${alreadyOpen ? '' : 'btn-primary'}`}
                      onClick={() => onImportPdf(it)}
                    >
                      <FileUp size={13} />
                      <span>{alreadyOpen ? 'Open Tab' : 'Import PDF'}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
