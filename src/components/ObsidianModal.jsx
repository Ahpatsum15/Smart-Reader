import React, { useEffect, useState } from 'react';
import { FolderOpen, CheckCircle2, AlertTriangle, X, Send } from 'lucide-react';

export default function ObsidianModal({ config, initialPayload, onSaveVaultConfig, onClose }) {
  const [vaultPath, setVaultPath] = useState(config?.obsidian?.vaultPath || '');
  const [folder, setFolder] = useState(config?.obsidian?.defaultFolder || 'Smart Reader');
  const [filename, setFilename] = useState(
    (initialPayload?.title || 'Smart Reader Note').replace(/[<>:"/\\|?*]/g, '-').slice(0, 80)
  );
  const [tagsText, setTagsText] = useState((initialPayload?.tags || ['smart-reader']).join(', '));
  const [conceptsText, setConceptsText] = useState('');
  const [vaultInfo, setVaultInfo] = useState(null);
  const [previewMd, setPreviewMd] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [conflictPath, setConflictPath] = useState(null);

  useEffect(() => {
    if (vaultPath) {
      window.smartReader.validateObsidianVault(vaultPath).then(setVaultInfo).catch(() => {});
    }
  }, [vaultPath]);

  useEffect(() => {
    const tags = tagsText.split(',').map((t) => t.trim()).filter(Boolean);
    const relatedConcepts = conceptsText.split(',').map((c) => c.trim()).filter(Boolean);
    window.smartReader
      .previewObsidianNote({
        title: initialPayload?.title || filename,
        sourceDoc: initialPayload?.sourceDoc || '',
        sourcePath: initialPayload?.sourcePath || '',
        page: initialPayload?.page || null,
        tags,
        excerpt: initialPayload?.excerpt || '',
        content: initialPayload?.content || '',
        relatedConcepts
      })
      .then(setPreviewMd)
      .catch(() => {});
  }, [filename, tagsText, conceptsText, initialPayload]);

  const handleSelectVault = async () => {
    const res = await window.smartReader.selectObsidianVault();
    if (res?.vaultPath) {
      setVaultPath(res.vaultPath);
      setVaultInfo(res);
      onSaveVaultConfig({ vaultPath: res.vaultPath, defaultFolder: folder });
    }
  };

  const handleExport = async (overwriteMode = 'prompt') => {
    setStatusMsg('');
    setConflictPath(null);
    onSaveVaultConfig({ vaultPath, defaultFolder: folder });

    try {
      const res = await window.smartReader.exportObsidianNote({
        vaultPath,
        folder,
        filename,
        markdown: previewMd,
        overwriteMode
      });
      if (res?.needsConfirmation) {
        setConflictPath(res.targetPath);
        setStatusMsg(res.message);
      } else if (res?.ok) {
        setStatusMsg(`Exported (${res.action}): ${res.targetPath}`);
      }
    } catch (err) {
      setStatusMsg(`Error: ${err.message}`);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="wide-modal" style={{ maxWidth: 760 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="wide-modal-header">
          <h3>Export to Obsidian Vault</h3>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 16, overflowY: 'auto' }}>
          <div className="field">
            <label>Obsidian Vault Path</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                style={{ flex: 1 }}
                value={vaultPath}
                onChange={(e) => setVaultPath(e.target.value)}
                placeholder="/home/user/Documents/MyVault"
              />
              <button className="btn" onClick={handleSelectVault}>
                <FolderOpen size={14} />
                <span>Browse Vault</span>
              </button>
            </div>
            {vaultInfo && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: vaultInfo.valid ? '#4ade80' : '#f87171' }}>
                {vaultInfo.valid ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                <span>
                  {vaultInfo.valid
                    ? `Valid vault: ${vaultInfo.vaultName}${vaultInfo.warning ? ` (${vaultInfo.warning})` : ''}`
                    : vaultInfo.reason}
                </span>
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="field">
              <label>Destination Folder</label>
              <input value={folder} onChange={(e) => setFolder(e.target.value)} />
            </div>
            <div className="field">
              <label>Filename (.md)</label>
              <input value={filename} onChange={(e) => setFilename(e.target.value)} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="field">
              <label>Tags (comma separated)</label>
              <input value={tagsText} onChange={(e) => setTagsText(e.target.value)} />
            </div>
            <div className="field">
              <label>Related Concepts (creates [[wikilinks]])</label>
              <input
                value={conceptsText}
                onChange={(e) => setConceptsText(e.target.value)}
                placeholder="e.g. Relative Entropy, KL Divergence"
              />
            </div>
          </div>

          <div className="field">
            <label>Preview (YAML Frontmatter + Markdown + LaTeX)</label>
            <textarea
              rows={9}
              style={{ fontFamily: 'monospace', fontSize: 12 }}
              value={previewMd}
              onChange={(e) => setPreviewMd(e.target.value)}
            />
          </div>

          {statusMsg && (
            <div className="verify-box" style={{ color: conflictPath ? '#fde047' : '#e2e8f0' }}>
              <div>{statusMsg}</div>
              {conflictPath && (
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <button className="btn btn-primary" onClick={() => handleExport('overwrite')}>
                    Overwrite Existing
                  </button>
                  <button className="btn" onClick={() => handleExport('append')}>
                    Append to Existing
                  </button>
                  <button className="btn" onClick={() => setConflictPath(null)}>
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="modal-actions">
            <button className="btn" onClick={onClose}>Close</button>
            <button
              className="btn btn-primary"
              disabled={!vaultPath}
              onClick={() => handleExport('prompt')}
            >
              <Send size={14} />
              <span>Export Note</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
