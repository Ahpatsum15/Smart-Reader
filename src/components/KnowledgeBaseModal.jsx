import React, { useEffect, useState } from 'react';
import { Search, Sparkles, Trash2, X } from 'lucide-react';
import { renderMarkdownWithMath } from '../utils/markdown.js';

export default function KnowledgeBaseModal({ onOpenPaperPage, onClose }) {
  const [query, setQuery] = useState('');
  const [sourceType, setSourceType] = useState('');
  const [researchMode, setResearchMode] = useState('ask');
  const [selectedPaths, setSelectedPaths] = useState([]);
  const [tag, setTag] = useState('');
  const [results, setResults] = useState([]);
  const [docs, setDocs] = useState([]);
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadDocs = async () => {
    const res = await window.smartReader.kbListDocs();
    setDocs(res?.documents || []);
    setSelectedPaths((current) => {
      const papers = (res?.documents || []).filter(d => d.sourcePath && d.counts?.paper > 0);
      const valid = current.filter(path => papers.some(d => d.sourcePath === path));
      return valid.length ? valid : papers.slice(0, 2).map(d => d.sourcePath);
    });
  };

  useEffect(() => {
    loadDocs();
  }, []);

  const handleSearch = async () => {
    setLoading(true);
    setAnswer('');
    try {
      const res = await window.smartReader.kbSearch({ query, sourceType, tag });
      setResults(res?.results || []);
    } finally {
      setLoading(false);
    }
  };

  const handleAskKB = async () => {
    if (!query.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = researchMode === 'ask'
        ? await window.smartReader.kbAsk({ query, filters: { sourceType, tag } })
        : await window.smartReader.kbResearch({ query, mode: researchMode, sourcePaths: selectedPaths });
      setAnswer(res?.answer || '');
      setResults(res?.sources || []);
    } catch (err) {
      setError(err.message || 'Research request failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveDoc = async (sourcePath) => {
    await window.smartReader.kbRemoveDoc(sourcePath);
    await loadDocs();
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="wide-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="wide-modal-header">
          <h3>Personal Research Knowledge Base</h3>
          <button className="btn btn-icon" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minHeight: 0 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="search-input"
              placeholder={researchMode === 'compare' ? 'Compare methods, assumptions, results, or limitations across selected papers' : researchMode === 'gaps' ? 'Explore limitations, future work, or possible directions in the selected collection' : 'Ask across papers & notes (e.g. "What have I learned about quantum relative entropy?")'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAskKB()}
            />
            <select className="compact-select" value={researchMode} onChange={e=>setResearchMode(e.target.value)} title="Research workflow">
              <option value="ask">Ask library</option>
              <option value="compare">Compare papers</option>
              <option value="gaps">Explore research gaps</option>
            </select>
            {researchMode === 'ask' && <><select
              className="compact-select"
              style={{ maxWidth: 160 }}
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value)}
            >
              <option value="">All Sources</option>
              <option value="note">Personal Notes</option>
              <option value="explanation">Saved Explanations</option>
              <option value="paper">Original Papers</option>
            </select>
            <input
              className="search-input"
              style={{ maxWidth: 120 }}
              placeholder="Tag filter"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
            /></>}
            {researchMode === 'ask' && <button className="btn" onClick={handleSearch} disabled={loading}>
              <Search size={13} />
              <span>Search</span>
            </button>}
            <button className="btn btn-primary" onClick={handleAskKB} disabled={loading || !query.trim()}>
              <Sparkles size={13} />
              <span>{researchMode === 'compare' ? 'Compare' : researchMode === 'gaps' ? 'Explore' : 'Ask KB'}</span>
            </button>
          </div>

          {error && <div className="study-error">{error}</div>}
          {researchMode !== 'ask' && <div className="research-doc-picker"><div className="info-label">Select papers ({selectedPaths.length}) — comparisons need at least two; gap analysis needs one.</div><div>{docs.filter(d=>d.sourcePath && d.counts?.paper > 0).map(d=><label key={d.sourcePath}><input type="checkbox" checked={selectedPaths.includes(d.sourcePath)} onChange={e=>setSelectedPaths(prev=>e.target.checked?[...prev,d.sourcePath]:prev.filter(p=>p!==d.sourcePath))}/><span>{d.paper}</span><small>{d.counts.paper} passages</small></label>)}</div><p>Gap suggestions describe this indexed collection. They do not establish that a topic is unexplored or novel.</p></div>}

          {answer && (
            <div className="msg-card assistant" style={{ maxHeight: 210, overflowY: 'auto' }}>
              <div className="msg-meta">
                <span>Knowledge Base Answer</span>
              </div>
              <div
                className="msg-body"
                dangerouslySetInnerHTML={{ __html: renderMarkdownWithMath(answer) }}
              />
            </div>
          )}

          {researchMode !== 'ask' && results.length > 0 && <div className="research-evidence"><strong>Evidence used ({results.length})</strong>{results.map(r=><button className="research-citation" key={r.citationId || r.id} onClick={()=>{if(r.sourcePath)onOpenPaperPage(r.sourcePath,r.page||1);}}><b>[{r.citationId || 'Source'}] {r.paper}</b><small>Page {r.page || 'not recorded'} · {r.title || 'Section not recorded'}</small><span>{r.text}</span></button>)}</div>}

          <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 12, flex: 1, minHeight: 0 }}>
            <div className="notebook-list-pane" style={{ borderRight: '1px solid var(--border)', paddingRight: 10 }}>
              <div className="info-label" style={{ marginBottom: 6 }}>
                Indexed Sources ({docs.length})
              </div>
              <div className="notebook-items">
                {docs.map((d, idx) => (
                  <div key={idx} className="memory-item">
                    <span title={d.paper} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {d.paper}
                    </span>
                    {d.sourcePath && (
                      <button
                        className="btn btn-icon"
                        style={{ width: 20, height: 20 }}
                        onClick={() => handleRemoveDoc(d.sourcePath)}
                        title="Remove from Knowledge Base index"
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="zotero-items-list">
              {researchMode === 'ask' && results.map((r) => (
                <div
                  key={r.id}
                  className="zotero-item-card"
                  style={{ cursor: r.sourcePath ? 'pointer' : 'default', flexDirection: 'column', alignItems: 'stretch' }}
                  onClick={() => {
                    if (r.sourcePath) {
                      onOpenPaperPage(r.sourcePath, r.page || 1);
                      onClose();
                    }
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className={`rag-pill ${r.sourceType === 'note' ? 'ready' : 'indexing'}`}>
                      {r.sourceType === 'note'
                        ? 'Personal Note'
                        : r.sourceType === 'explanation'
                        ? 'Saved Explanation'
                        : 'Original Paper'}
                    </span>
                    <span style={{ fontSize: 11, color: '#9aa4b8' }}>
                      {r.paper} {r.page ? `· p.${r.page}` : ''}
                    </span>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 12.5, marginTop: 4 }}>{r.title}</div>
                  <div style={{ fontSize: 12, color: '#9aa4b8', marginTop: 2 }}>{r.text}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
