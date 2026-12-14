import React, { useEffect, useRef, useState } from 'react';
import { Send, Trash2, Sparkles, BookMarked, ChevronDown, ChevronRight } from 'lucide-react';
import { renderMarkdownWithMath } from '../utils/markdown.js';
import modesData from '../../shared/explanationModes.json';

function SourcesDrawer({ sources, onJumpToPage }) {
  const [open, setOpen] = useState(false);
  if (!sources || sources.length === 0) return null;

  return (
    <div className="sources-drawer">
      <button
        type="button"
        className="sources-toggle"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        <BookMarked size={12} />
        <span>Sources ({sources.length} passage{sources.length === 1 ? '' : 's'})</span>
      </button>

      {open && (
        <div className="sources-list">
          {sources.map((src, idx) => (
            <div key={src.id || idx} className="source-item">
              <div className="source-head">
                <span
                  className="msg-page-badge"
                  onClick={() => onJumpToPage(src.page)}
                  title={`Jump to page ${src.page}`}
                >
                  Page {src.page}
                </span>
                <span className="source-section" title={src.section}>
                  {src.section}
                </span>
              </div>
              <div className="source-text">{src.text}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ChatPanel({
  messages,
  isLoading,
  providerName,
  modelName,
  ragStatus,
  mode,
  depth,
  onChangeMode,
  onChangeDepth,
  onSendFollowUp,
  onClearChat,
  onJumpToPage,
  width,
  registerMessageRef
}) {
  const [input, setInput] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSend = () => {
    const modeObj = modesData.modes.find((m) => m.id === mode);
    const trimmed = input.trim() || (mode !== 'general' ? modeObj?.defaultPrompt : '');
    if (!trimmed || isLoading) return;
    onSendFollowUp(trimmed);
    setInput('');
  };

  return (
    <aside className="chat-pane" style={{ width }}>
      <div className="chat-header">
        <div className="chat-header-title">
          <Sparkles size={15} color="#6ea8fe" />
          <span>AI Assistant</span>
          {modelName && (
            <span className="model-pill" title={`${providerName}: ${modelName}`}>
              {modelName}
            </span>
          )}
          {ragStatus?.state === 'indexing' && (
            <span className="rag-pill indexing">Indexing…</span>
          )}
          {ragStatus?.state === 'ready' && (
            <span className="rag-pill ready" title="Paper-aware retrieval active">
              {ragStatus.chunkCount} chunks
            </span>
          )}
        </div>
        {messages.length > 0 && (
          <button
            className="btn btn-icon"
            onClick={onClearChat}
            title="Clear conversation"
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>

      <div className="chat-messages">
        {messages.length === 0 ? (
          <div className="chat-empty">
            Ask any question about the paper below, or highlight text / use{' '}
            <strong>Area Snip</strong> (<span className="kbd">Shift+Drag</span>) with any
            specialized explanation mode.
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              ref={(el) => registerMessageRef(msg.id, el)}
              className={`msg-card ${msg.role} ${msg.isError ? 'error' : ''}`}
            >
              <div className="msg-meta">
                <span>
                  {msg.role === 'user' ? 'You' : msg.providerName || providerName || 'AI'}
                  {msg.modeLabel && msg.modeLabel !== 'Default / Auto' && (
                    <span className="msg-mode-tag"> · {msg.modeLabel}</span>
                  )}
                </span>
                {msg.page && (
                  <span
                    className="msg-page-badge"
                    onClick={() => onJumpToPage(msg.page)}
                    title={`Jump to page ${msg.page}`}
                  >
                    Page {msg.page}
                  </span>
                )}
              </div>

              {msg.quoteText && (
                <div className="msg-quote" title={msg.quoteText}>
                  “{msg.quoteText}”
                </div>
              )}

              {msg.imageBase64 && (
                <img
                  src={msg.imageBase64}
                  alt="Highlighted region"
                  className="msg-snip-img"
                />
              )}

              {msg.role === 'assistant' ? (
                <>
                  <div
                    className="msg-body"
                    dangerouslySetInnerHTML={{
                      __html: renderMarkdownWithMath(msg.text)
                    }}
                  />
                  <SourcesDrawer sources={msg.sources} onJumpToPage={onJumpToPage} />
                </>
              ) : (
                <div className="msg-body">{msg.text}</div>
              )}
            </div>
          ))
        )}

        {isLoading && (
          <div className="msg-card assistant">
            <div className="msg-meta">
              <span>{providerName || 'AI'}</span>
            </div>
            <div className="typing-dots">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="chat-mode-bar">
        <select
          className="compact-select"
          value={mode}
          onChange={(e) => onChangeMode(e.target.value)}
          title="Switch explanation mode without losing conversation"
        >
          {modesData.modes.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        <select
          className="compact-select depth-select"
          value={depth}
          onChange={(e) => onChangeDepth(e.target.value)}
          title="Explanation depth"
        >
          {modesData.depths.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
      </div>

      <div className="chat-composer">
        <textarea
          className="chat-input"
          rows={1}
          placeholder="Ask anything about this paper..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
        />
        <button
          className="btn btn-primary btn-icon"
          style={{ height: 38, width: 38 }}
          onClick={handleSend}
          disabled={(!input.trim() && mode === 'general') || isLoading}
          title="Send message"
        >
          <Send size={15} />
        </button>
      </div>
    </aside>
  );
}
