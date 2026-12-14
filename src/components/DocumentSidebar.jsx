import React, { useState } from 'react';
import {
  ListTree,
  Search,
  Highlighter,
  FileText,
  Trash2,
  ScanText,
  AlertTriangle,
  Sigma,
  Brain
} from 'lucide-react';
import MathPanel from './MathPanel.jsx';
import MemoryPanel from './MemoryPanel.jsx';

export default function DocumentSidebar({
  activeTab,
  onTabChange,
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
  mathData,
  isMathLoading,
  onAskAboutEquation,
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

  const sections = analysis?.sections || [];
  const meta = analysis?.metadata || {};
  const references = analysis?.references || [];

  return (
    <aside className="left-sidebar">
      <div className="sidebar-tabs">
        <button
          className={`sidebar-tab ${activeTab === 'toc' ? 'active' : ''}`}
          onClick={() => onTabChange('toc')}
          title="Table of Contents & Sections"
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
          <span>Notes ({annotations.length})</span>
        </button>
        <button
          className={`sidebar-tab ${activeTab === 'math' ? 'active' : ''}`}
          onClick={() => onTabChange('math')}
          title="Mathematical Equations & SymPy Verifier"
        >
          <Sigma size={14} />
          <span>Math</span>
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
        {activeTab === 'toc' && (
          <div className="sidebar-section">
            {isAnalyzing && <div className="sidebar-muted">Analyzing paper structure...</div>}
            {!isAnalyzing && sections.length === 0 && (
              <div className="sidebar-muted">No table of contents or sections detected.</div>
            )}
            {sections.map((sec, i) => (
              <button
                key={`${sec.title}-${sec.page}-${i}`}
                className={`toc-item level-${Math.min(3, sec.level || 1)}`}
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
                <div className="info-label">Title</div>
                <div className="info-value strong">{meta.title}</div>
              </div>
            )}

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
                <strong>Highlight & Note</strong> (or ask AI).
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

        {activeTab === 'math' && (
          <MathPanel
            mathData={mathData}
            isLoading={isMathLoading}
            onJumpToPage={onJumpToPage}
            onAskAboutEquation={onAskAboutEquation}
          />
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
