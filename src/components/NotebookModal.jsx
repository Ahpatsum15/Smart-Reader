import React, { useEffect, useState } from 'react';
import {
  X,
  Plus,
  Search,
  Trash2,
  Download,
  FileText,
  Send
} from 'lucide-react';
import { renderMarkdownWithMath } from '../utils/markdown.js';

export default function NotebookModal({
  currentDocTitle,
  currentDocPath,
  currentPage,
  onSendToObsidian,
  onClose
}) {
  const [notes, setNotes] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [query, setQuery] = useState('');
  const [folderFilter, setFolderFilter] = useState('');
  const [previewMode, setPreviewMode] = useState(false);

  const [draft, setDraft] = useState({
    title: '',
    folder: 'General',
    tagsText: '',
    excerpt: '',
    explanation: '',
    derivation: '',
    definitions: '',
    examples: '',
    userAnnotations: '',
    sourceDoc: currentDocTitle || '',
    sourcePath: currentDocPath || '',
    page: currentPage || null
  });

  const loadNotes = async (searchQ = query, fFilter = folderFilter) => {
    const list = await window.smartReader.searchNotes({ query: searchQ, folder: fFilter });
    setNotes(list || []);
  };

  useEffect(() => {
    loadNotes();
  }, []);

  const selectNote = (n) => {
    setSelectedId(n.id);
    setDraft({
      ...n,
      tagsText: (n.tags || []).join(', ')
    });
  };

  const handleNew = () => {
    setSelectedId(null);
    setDraft({
      title: '',
      folder: 'General',
      tagsText: '',
      excerpt: '',
      explanation: '',
      derivation: '',
      definitions: '',
      examples: '',
      userAnnotations: '',
      sourceDoc: currentDocTitle || '',
      sourcePath: currentDocPath || '',
      page: currentPage || null
    });
    setPreviewMode(false);
  };

  const handleSave = async () => {
    const tags = draft.tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const res = await window.smartReader.upsertNote({
      note: { ...draft, id: selectedId || undefined, tags },
      forceDuplicate: false
    });
    await loadNotes();
    if (res?.note) selectNote(res.note);
  };

  const handleDelete = async (id) => {
    await window.smartReader.deleteNote(id);
    if (selectedId === id) handleNew();
    await loadNotes();
  };

  const combinedMarkdown = [
    draft.excerpt ? `> ${draft.excerpt}` : '',
    draft.explanation ? `### AI Explanation\n${draft.explanation}` : '',
    draft.derivation ? `### Mathematical Derivation\n${draft.derivation}` : '',
    draft.definitions ? `### Definitions\n${draft.definitions}` : '',
    draft.examples ? `### Examples\n${draft.examples}` : '',
    draft.userAnnotations ? `### Personal Annotations\n${draft.userAnnotations}` : ''
  ]
    .filter(Boolean)
    .join('\n\n');

  const folders = Array.from(new Set(notes.map((n) => n.folder || 'General')));

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="wide-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="wide-modal-header">
          <h3>Research Notebook</h3>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-primary" onClick={handleNew}>
              <Plus size={14} />
              <span>New Note</span>
            </button>
            <button className="btn btn-icon" onClick={onClose}>
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="notebook-body">
          <div className="notebook-list-pane">
            <div className="search-form" style={{ marginBottom: 8 }}>
              <input
                className="search-input"
                placeholder="Search notes..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  loadNotes(e.target.value, folderFilter);
                }}
              />
              <button className="btn btn-icon" onClick={() => loadNotes()}>
                <Search size={13} />
              </button>
            </div>

            <select
              className="compact-select"
              style={{ marginBottom: 8, width: '100%' }}
              value={folderFilter}
              onChange={(e) => {
                setFolderFilter(e.target.value);
                loadNotes(query, e.target.value);
              }}
            >
              <option value="">All Folders</option>
              {folders.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>

            <div className="notebook-items">
              {notes.length === 0 && (
                <div className="sidebar-muted">No notes yet. Save an AI explanation or create one.</div>
              )}
              {notes.map((n) => (
                <div
                  key={n.id}
                  className={`notebook-item ${selectedId === n.id ? 'active' : ''}`}
                  onClick={() => selectNote(n)}
                >
                  <div className="notebook-item-title">{n.title}</div>
                  <div className="notebook-item-meta">
                    <span>{n.folder || 'General'}</span>
                    {n.page && <span>p.{n.page}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="notebook-editor-pane">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <input
                className="search-input"
                style={{ fontSize: 15, fontWeight: 600 }}
                placeholder="Note Title"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
              <button
                className={`btn ${previewMode ? 'btn-active' : ''}`}
                onClick={() => setPreviewMode((v) => !v)}
              >
                {previewMode ? 'Edit' : 'Preview (LaTeX)'}
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 110px', gap: 8 }}>
              <input
                className="search-input"
                placeholder="Folder (e.g. Quantum Info)"
                value={draft.folder}
                onChange={(e) => setDraft({ ...draft, folder: e.target.value })}
              />
              <input
                className="search-input"
                placeholder="Tags (comma separated)"
                value={draft.tagsText}
                onChange={(e) => setDraft({ ...draft, tagsText: e.target.value })}
              />
              <input
                className="search-input"
                placeholder="Page"
                value={draft.page || ''}
                onChange={(e) => setDraft({ ...draft, page: e.target.value ? Number(e.target.value) : null })}
              />
            </div>

            {previewMode ? (
              <div
                className="notebook-preview msg-body"
                dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(combinedMarkdown) }}
              />
            ) : (
              <div className="notebook-fields">
                <div className="field">
                  <label>Original Excerpt</label>
                  <textarea
                    rows={2}
                    value={draft.excerpt}
                    onChange={(e) => setDraft({ ...draft, excerpt: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>AI Explanation (Markdown + LaTeX)</label>
                  <textarea
                    rows={4}
                    value={draft.explanation}
                    onChange={(e) => setDraft({ ...draft, explanation: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Mathematical Derivation / Definitions / Examples</label>
                  <textarea
                    rows={3}
                    value={draft.derivation}
                    onChange={(e) => setDraft({ ...draft, derivation: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Personal Annotations</label>
                  <textarea
                    rows={2}
                    value={draft.userAnnotations}
                    onChange={(e) => setDraft({ ...draft, userAnnotations: e.target.value })}
                  />
                </div>
              </div>
            )}

            <div className="notebook-actions">
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className="btn"
                  onClick={() => window.smartReader.exportNoteMarkdown({ note: draft })}
                >
                  <Download size={13} />
                  <span>Export .md</span>
                </button>
                <button
                  className="btn"
                  onClick={() =>
                    window.smartReader.exportNotePdf({
                      note: draft,
                      renderedHtml: renderMarkdownWithMath(combinedMarkdown)
                    })
                  }
                >
                  <FileText size={13} />
                  <span>Export .pdf</span>
                </button>
                <button
                  className="btn"
                  onClick={() =>
                    onSendToObsidian({
                      title: draft.title || 'Research Note',
                      sourceDoc: draft.sourceDoc,
                      sourcePath: draft.sourcePath,
                      page: draft.page,
                      tags: draft.tagsText.split(',').map((t) => t.trim()).filter(Boolean),
                      excerpt: draft.excerpt,
                      content: combinedMarkdown
                    })
                  }
                >
                  <Send size={13} />
                  <span>Obsidian</span>
                </button>
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                {selectedId && (
                  <button
                    className="btn"
                    style={{ color: '#f87171' }}
                    onClick={() => handleDelete(selectedId)}
                  >
                    <Trash2 size={13} />
                    <span>Delete</span>
                  </button>
                )}
                <button className="btn btn-primary" onClick={handleSave}>
                  Save Note
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
