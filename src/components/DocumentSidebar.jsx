import React, { useState } from 'react';
import {
  ListTree,
  Search,
  Highlighter,
  FileText,
  Trash2,
  ScanText,
  AlertTriangle,
  Brain,
  FolderOpen,
  Files
} from 'lucide-react';
import MemoryPanel from './MemoryPanel.jsx';

export default function DocumentSidebar({
  activeTab,
  onTabChange,
  openDocs,
  activeFilePath,
  onSelectDoc,
  onRemoveDoc,
  onOpenFolderDialog,
  analysis,
  isAnalyzing,
  annotations,
  onJumpToPage,
  onDeleteAnnotation,
  onUpdateAnnotationNote,
  searchResults,
  isSearching,
  onRunSearch,
  onClearSearch,
  onRunPageOcr,
  currentPage,
  ocrLoading,
  memory,
  totalPages,
  onToggleMemory,
  onUpdateMemory,
  onClearMemory
}) {
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editNoteText, setEditNoteText] = useState('');

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    onRunSearch(query);
  };

  // Clean TOC: prefer embedded TOC; otherwise clean detected sections
  const rawSections = analysis?.sections || [];
  const sections = rawSections.filter((s) => s.title && s.title.trim().length >= 3);
  const activeSectionIdx = sections.reduce(
    (best, sec, idx) => (sec.page <= currentPage ? idx : best),
    -1
  );

  const meta = analysis?.metadata || {};
  const references = analysis?.references || [];

  return (
    <aside className="left-sidebar">
      <div className="sidebar-tabs" style={{ gridTemplateColumns: 'repeat(6, 1fr)' }}>
        <button
          className={`sidebar-tab ${activeTab === 'files' ? 'active' : ''}`}
          onClick={() => onTabChange('files')}
          title="Open Documents & Folders"
        >
          <Files size={14} />
          <span>Files ({openDocs.length})</span>
        </button>
        <button
          className={`sidebar-tab ${activeTab === 'toc' ? 'active' : ''}`}
          onClick={() => onTabChange('toc')}
          title="Table of Contents"
        >
          <ListTree size={14} />
          <span>TOC</span>
        </button>
        <button
          className={`sidebar-tab ${activeTab === 'info' ? 'active' : ''}`}
          onClick={() => onTabChange('info')}
          title="Paper Metadata & Structure"
        >
          <FileText size={14} />
          <span>Paper</span>
        </button>
        <button
          className={`sidebar-tab ${activeTab === 'search' ? 'active' : ''}`}
          onClick={() => onTabChange('search')}
          title="Search PDF"
        >
          <Search size={14} />
          <span>Search</span>
        </button>
        <button
          className={`sidebar-tab ${activeTab === 'annotations' ? 'active' : ''}`}
          onClick={() => onTabChange('annotations')}
          title="Highlights & Notes"
        >
          <Highlighter size={14} />
          <span>Notes</span>
        </button>
        <button
          className={`sidebar-tab ${activeTab === 'memory' ? 'active' : ''}`}
          onClick={() => onTabChange('memory')}
          title="Paper Reading Memory"
        >
          <Brain size={14} />
          <span>Memory</span>
        </button>
      </div>

      <div className="sidebar-body">
        {activeTab === 'files' && (
          <div className="sidebar-section">
            <button
              className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={onOpenFolderDialog}
            >
              <FolderOpen size={14} />
              <span>Open PDF Folder</span>
            </button>

            {openDocs.length === 0 ? (
              <div className="sidebar-muted">
                No documents open yet. Open multiple PDFs or an entire folder to switch between papers here.
              </div>
            ) : (
              openDocs.map((doc) => {
                const isActive = doc.filePath === activeFilePath;
                return (
                  <div
                    key={doc.filePath}
                    className={`doc-list-item ${isActive ? 'active' : ''}`}
                    onClick={() => onSelectDoc(doc)}
                    title={doc.filePath}
                  >
                    <span className="doc-list-name">{doc.title || doc.fileName}</span>
                    <button
                      className="btn btn-icon"
                      style={{ width: 20, height: 20, flexShrink: 0 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveDoc(doc.filePath);
                      }}
                      title="Close document"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'toc' && (
          <div className="sidebar-section">
            {isAnalyzing && <div className="sidebar-muted">Extracting table of contents...</div>}
            {!isAnalyzing && sections.length === 0 && (
              <div className="sidebar-muted">No table of contents or section headings found in this PDF.</div>
            )}
            {sections.map((sec, i) => (
              <button
                key={`${sec.title}-${sec.page}-${i}`}
                className={`toc-item level-${Math.min(3, sec.level || 1)} ${i === activeSectionIdx ? 'active' : ''}`}
                onClick={() => onJumpToPage(sec.page)}
                title={sec.title}
              >
                <span className="toc-title">{sec.title}</span>
                <span className="toc-page">p.{sec.page}</span>
              </button>
            ))}
          </div>
        )}

        {activeTab === 'info' && (
          <div className="sidebar-section info-panel">
            {isAnalyzing && <div className="sidebar-muted">Extracting metadata...</div>}

            {analysis?.isScanned && (
              <div className="scanned-banner">
                <div className="scanned-title">
                  <AlertTriangle size={14} />
                  <span>Scanned PDF Detected</span>
                </div>
                <p>
                  This document appears to be image-based.{' '}
                  {analysis.ocrAvailable
                    ? 'You can run OCR on the current page to extract text.'
                    : 'Install tesseract-ocr on Linux to enable local OCR fallback.'}
                </p>
                {analysis.ocrAvailable && (
                  <button
                    className="btn btn-primary"
                    style={{ width: '100%', justifyContent: 'center' }}
                    disabled={ocrLoading}
                    onClick={() => onRunPageOcr(currentPage)}
                  >
                    <ScanText size={14} />
                    <span>{ocrLoading ? 'Running OCR...' : `OCR Page ${currentPage}`}</span>
                  </button>
                )}
              </div>
            )}

            {meta.title && (
              <div className="info-block">
                <div className="info-label">Title <span className="metadata-confidence">{meta.titleConfidence || 'unverified'} · {meta.titleSource || 'extracted'}</span></div>
                <div className="info-value strong">{meta.title}</div>
              </div>
            )}

            {meta.verification && <div className="metadata-verification">
              <b>Crossref DOI match</b>
              <div>{meta.verification.title}</div>
              <small>{meta.verification.doi}{meta.verification.year ? ` · ${meta.verification.year}` : ''}</small>
            </div>}

            {meta.authors && (
              <div className="info-block">
                <div className="info-label">Authors</div>
                <div className="info-value">{meta.authors}</div>
              </div>
            )}

            {analysis?.abstract && (
              <div className="info-block">
                <div className="info-label">Abstract</div>
                <div className="info-value abstract-text">{analysis.abstract}</div>
              </div>
            )}

            {meta.pageCount && (
              <div className="info-block">
                <div className="info-label">Document Info</div>
                <div className="info-meta-grid">
                  <span>Pages: {meta.pageCount}</span>
                  <span>
                    Size:{' '}
                    {meta.fileSize
                      ? `${(meta.fileSize / (1024 * 1024)).toFixed(2)} MB`
                      : '—'}
                  </span>
                </div>
              </div>
            )}

            {references.length > 0 && (
              <div className="info-block">
                <div className="info-label">References ({references.length})</div>
                <div className="refs-list">
                  {references.slice(0, 25).map((ref, idx) => (
                    <div key={idx} className="ref-item">
                      {ref}
                      {analysis?.referenceVerifications?.filter((item) => item.reference === ref).map((item) => (
                        <div className="verified-reference" key={item.doi}><b>Crossref DOI match:</b> {item.title}</div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'search' && (
          <div className="sidebar-section">
            <form className="search-form" onSubmit={handleSearchSubmit}>
              <input
                type="text"
                className="search-input"
                placeholder="Search in paper..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button className="btn btn-primary" type="submit" disabled={isSearching || !query.trim()}>
                Go
              </button>
            </form>

            {searchResults.length > 0 && (
              <div className="search-summary">
                <span>{searchResults.length} page(s) matched</span>
                <button
                  className="chip-btn"
                  onClick={() => {
                    setQuery('');
                    onClearSearch();
                  }}
                >
                  Clear
                </button>
              </div>
            )}

            {isSearching && <div className="sidebar-muted">Searching PDF...</div>}

            {!isSearching &&
              searchResults.map((r, idx) => (
                <button
                  key={`${r.page}-${idx}`}
                  className="search-result-item"
                  onClick={() => onJumpToPage(r.page)}
                >
                  <div className="search-result-head">
                    <span className="msg-page-badge">Page {r.page}</span>
                    <span style={{ fontSize: 11, color: '#6c768a' }}>{r.count} match(es)</span>
                  </div>
                  <div className="search-result-snippet">…{r.snippet}…</div>
                </button>
              ))}
          </div>
        )}

        {activeTab === 'annotations' && (
          <div className="sidebar-section">
            {annotations.length === 0 && (
              <div className="sidebar-muted">
                No highlights or notes yet. Select text or snip an area and choose{' '}
                <strong>Highlight &amp; Note</strong> (or ask AI).
              </div>
            )}

            {annotations.map((ann) => (
              <div
                key={ann.id}
                className={`annotation-card color-${ann.color || 'yellow'}`}
                onClick={() => onJumpToPage(ann.page)}
              >
                <div className="annotation-head">
                  <span className="msg-page-badge">Page {ann.page}</span>
                  <button
                    className="btn btn-icon"
                    style={{ width: 22, height: 22 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteAnnotation(ann.id);
                    }}
                    title="Delete annotation"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>

                {ann.text && <div className="annotation-quote">“{ann.text}”</div>}
                {ann.imageBase64 && (
                  <img
                    src={ann.imageBase64}
                    alt="Snipped annotation"
                    className="annotation-thumb"
                  />
                )}

                {editingId === ann.id ? (
                  <div
                    className="annotation-edit"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <textarea
                      rows={2}
                      className="floating-textarea"
                      value={editNoteText}
                      onChange={(e) => setEditNoteText(e.target.value)}
                    />
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                      <button
                        className="chip-btn"
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </button>
                      <button
                        className="chip-btn chip-active"
                        onClick={() => {
                          onUpdateAnnotationNote(ann.id, editNoteText);
                          setEditingId(null);
                        }}
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    className="annotation-note"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingId(ann.id);
                      setEditNoteText(ann.note || '');
                    }}
                    title="Click to edit note"
                  >
                    {ann.note ? ann.note : <span className="muted-add">+ Add note</span>}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {activeTab === 'memory' && (
          <MemoryPanel
            memory={memory}
            totalPages={totalPages}
            onToggleMemory={onToggleMemory}
            onUpdateMemory={onUpdateMemory}
            onClearMemory={onClearMemory}
            onJumpToPage={onJumpToPage}
          />
        )}
      </div>
    </aside>
  );
}
