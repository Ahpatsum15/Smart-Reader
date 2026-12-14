import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Crop,
  FolderOpen,
  Highlighter,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Settings,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import PdfViewer from './components/PdfViewer.jsx';
import ChatPanel from './components/ChatPanel.jsx';
import DocumentSidebar from './components/DocumentSidebar.jsx';
import FloatingAskBox from './components/FloatingAskBox.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import { getProviderMeta } from './utils/providers.js';
import modesData from '../shared/explanationModes.json';

export default function App() {
  const [filePath, setFilePath] = useState(null);
  const [pdfBytes, setPdfBytes] = useState(null);
  const [fileName, setFileName] = useState('');
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [scale, setScale] = useState(1.25);
  const [snipMode, setSnipMode] = useState(false);

  const [analysis, setAnalysis] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [mathData, setMathData] = useState(null);
  const [isMathLoading, setIsMathLoading] = useState(false);
  const [memory, setMemory] = useState(null);
  const [showResumeBanner, setShowResumeBanner] = useState(false);
  const [ragStatus, setRagStatus] = useState({ state: 'idle', chunkCount: 0 });
  const [annotations, setAnnotations] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);

  const [showLeftSidebar, setShowLeftSidebar] = useState(true);
  const [leftTab, setLeftTab] = useState('toc');

  const [activeSelection, setActiveSelection] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [explanationMode, setExplanationMode] = useState('general');
  const [explanationDepth, setExplanationDepth] = useState('balanced');

  const [showChat, setShowChat] = useState(true);
  const [chatWidth, setChatWidth] = useState(400);
  const [isResizing, setIsResizing] = useState(false);

  const [config, setConfig] = useState(null);
  const [showSettings, setShowSettings] = useState(false);

  const scrollToPageRef = useRef(null);
  const messageRefs = useRef(new Map());

  const registerMessageRef = useCallback((id, el) => {
    if (el) messageRefs.current.set(id, el);
    else messageRefs.current.delete(id);
  }, []);

  useEffect(() => {
    window.smartReader?.getConfig().then(setConfig).catch(console.error);
  }, []);

  const loadDocumentByPath = useCallback(async (targetPath, knownName) => {
    setFilePath(targetPath);
    setPdfBytes(null);
    setFileName(knownName || targetPath.split('/').pop());
    setCurrentPage(1);
    setPageInput('1');
    setActiveSelection(null);
    setMessages([]);
    setSearchResults([]);
    setAnalysis(null);

    // Load saved annotations & run async structural analysis in parallel
    window.smartReader?.loadAnnotations(targetPath).then((anns) => {
      setAnnotations(Array.isArray(anns) ? anns : []);
    }).catch(() => setAnnotations([]));

    setIsAnalyzing(true);
    window.smartReader?.analyzePdf(targetPath)
      .then((res) => setAnalysis(res))
      .catch((err) => console.error('Analysis error:', err))
      .finally(() => setIsAnalyzing(false));

    setIsMathLoading(true);
    window.smartReader?.extractMath(targetPath)
      .then((res) => setMathData(res))
      .catch((err) => console.error('Math extraction error:', err))
      .finally(() => setIsMathLoading(false));

    window.smartReader?.loadMemory(targetPath)
      .then((mem) => {
        if (mem && mem.memoryEnabled !== false) {
          setMemory(mem);
          if (Array.isArray(mem.conversations) && mem.conversations.length > 0) {
            setMessages(mem.conversations);
          }
          if ((mem.lastPage || 1) > 1 || (mem.conversations || []).length > 0) {
            setShowResumeBanner(true);
          }
        } else {
          setMemory(
            mem || {
              memoryEnabled: true,
              lastPage: 1,
              maxPageReached: 1,
              sectionsVisited: [],
              unresolvedQuestions: [],
              difficultConcepts: [],
              personalNotes: [],
              conversations: []
            }
          );
          setShowResumeBanner(false);
        }
      })
      .catch(() => setShowResumeBanner(false));

    setRagStatus({ state: 'indexing', chunkCount: 0 });
    window.smartReader?.indexPaperRag(targetPath)
      .then((res) => setRagStatus({ state: 'ready', chunkCount: res.chunkCount || 0 }))
      .catch((err) => {
        console.error('RAG indexing error:', err);
        setRagStatus({ state: 'error', chunkCount: 0 });
      });
  }, []);

  useEffect(() => {
    const unsub = window.smartReader?.onOpenPdfPath(async (p) => {
      try {
        const info = await window.smartReader.statPdfFile(p);
        loadDocumentByPath(info.filePath, info.fileName);
      } catch (err) {
        console.error(err);
      }
    });
    return () => unsub && unsub();
  }, [loadDocumentByPath]);

  const persistAnnotations = useCallback(
    (next) => {
      setAnnotations(next);
      if (filePath) {
        window.smartReader?.saveAnnotations({ filePath, annotations: next }).catch(console.error);
      }
    },
    [filePath]
  );

  const persistMemory = useCallback(
    (patchOrNext) => {
      setMemory((prev) => {
        const next = { ...(prev || {}), ...patchOrNext, updatedAt: new Date().toISOString() };
        if (filePath && next.memoryEnabled !== false) {
          window.smartReader?.saveMemory({ filePath, memory: next }).catch(console.error);
        } else if (filePath && patchOrNext.memoryEnabled === false) {
          window.smartReader?.saveMemory({ filePath, memory: next }).catch(console.error);
        }
        return next;
      });
    },
    [filePath]
  );

  // Track reading progress (lastPage, maxPageReached, sectionsVisited)
  useEffect(() => {
    if (!filePath || !memory || memory.memoryEnabled === false) return;
    const sections = analysis?.sections || [];
    const currentSec = [...sections].reverse().find((s) => s.page <= currentPage)?.title;
    const visited = memory.sectionsVisited || [];
    const nextVisited =
      currentSec && !visited.includes(currentSec) ? [...visited, currentSec] : visited;

    if (
      currentPage !== memory.lastPage ||
      currentPage > (memory.maxPageReached || 1) ||
      nextVisited.length !== visited.length
    ) {
      persistMemory({
        lastPage: currentPage,
        maxPageReached: Math.max(memory.maxPageReached || 1, currentPage),
        sectionsVisited: nextVisited
      });
    }
  }, [currentPage, filePath, analysis, memory, persistMemory]);

  // Persist paper-specific conversation history into memory
  useEffect(() => {
    if (!filePath || !memory || memory.memoryEnabled === false) return;
    if (messages.length > 0 && messages !== memory.conversations) {
      persistMemory({ conversations: messages.slice(-40) });
    }
  }, [messages, filePath, memory, persistMemory]);

  const handleOpenFileDialog = useCallback(async () => {
    const res = await window.smartReader?.openPdfDialog();
    if (res?.filePath) {
      loadDocumentByPath(res.filePath, res.fileName);
    }
  }, [loadDocumentByPath]);

  const handleDropPdfFile = useCallback(
    (file) => {
      if (file.path) {
        loadDocumentByPath(file.path, file.name);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setFilePath(null);
        setPdfBytes(new Uint8Array(reader.result));
        setFileName(file.name);
        setCurrentPage(1);
        setPageInput('1');
        setActiveSelection(null);
        setAnnotations([]);
        setMessages([]);
        setSearchResults([]);
        setAnalysis(null);
      };
      reader.readAsArrayBuffer(file);
    },
    [loadDocumentByPath]
  );

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleOpenFileDialog();
      } else if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        setShowChat((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setShowLeftSidebar((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setShowLeftSidebar(true);
        setLeftTab('search');
      } else if (!isTyping && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        setSnipMode((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleOpenFileDialog]);

  useEffect(() => {
    if (!isResizing) return;
    const onMove = (e) => {
      const newWidth = Math.min(720, Math.max(300, window.innerWidth - e.clientX));
      setChatWidth(newWidth);
    };
    const onUp = () => setIsResizing(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isResizing]);

  const activeProviderId = config?.provider || 'gemini';
  const activeProviderMeta = getProviderMeta(activeProviderId);
  const activeModelName =
    config?.providers?.[activeProviderId]?.model || activeProviderMeta.defaultModel;

  const sendToAI = async ({
    prompt,
    quoteText,
    imageBase64,
    page,
    pageContext,
    rects,
    color = 'yellow',
    modeOverride,
    depthOverride
  }) => {
    if (!showChat) setShowChat(true);

    const activeMode = modeOverride || explanationMode;
    const activeDepth = depthOverride || explanationDepth;
    const modeLabel =
      modesData.modes.find((m) => m.id === activeMode)?.label || 'Default / Auto';

    const userMsgId = `u-${Date.now()}`;
    const userMsg = {
      id: userMsgId,
      role: 'user',
      text: prompt,
      modeLabel,
      quoteText: quoteText || null,
      imageBase64: imageBase64 || null,
      page: page || null
    };

    if (rects && rects.length > 0 && page) {
      const newAnn = {
        id: `ann-${Date.now()}`,
        page,
        rects,
        color,
        text: quoteText || '',
        imageBase64: imageBase64 || null,
        note: `Asked AI: ${prompt}`,
        messageId: userMsgId,
        createdAt: new Date().toISOString()
      };
      persistAnnotations([...annotations, newAnn]);
    }

    const historySnapshot = [...messages];
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const res = await window.smartReader.askAI({
        filePath,
        prompt,
        mode: activeMode,
        depth: activeDepth,
        quoteText,
        imageBase64,
        page,
        pageContext,
        paperTitle: analysis?.metadata?.title || fileName,
        history: historySnapshot.slice(-10)
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          providerName: activeProviderMeta.name,
          modeLabel,
          text: res.answer,
          page: page || null,
          sources: res.sources || []
        }
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          providerName: activeProviderMeta.name,
          isError: true,
          text: err?.message || 'Failed to get response from AI provider.'
        }
      ]);
      if (String(err?.message || '').toLowerCase().includes('api key')) {
        setShowSettings(true);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleFloatingSubmitAI = (prompt, color, modeId, depthId) => {
    if (!activeSelection) return;
    const sel = activeSelection;
    setActiveSelection(null);
    window.getSelection()?.removeAllRanges();

    sendToAI({
      prompt,
      quoteText: sel.type === 'text' ? sel.text : null,
      imageBase64: sel.type === 'image' ? sel.imageBase64 : null,
      page: sel.page,
      pageContext: sel.pageContext,
      rects: sel.rects,
      color,
      modeOverride: modeId,
      depthOverride: depthId
    });
  };

  const handleSaveAnnotationOnly = ({ note, color }) => {
    if (!activeSelection) return;
    const sel = activeSelection;
    setActiveSelection(null);
    window.getSelection()?.removeAllRanges();

    const newAnn = {
      id: `ann-${Date.now()}`,
      page: sel.page,
      rects: sel.rects || [],
      color: color || 'yellow',
      text: sel.type === 'text' ? sel.text : '',
      imageBase64: sel.type === 'image' ? sel.imageBase64 : null,
      note: note || '',
      createdAt: new Date().toISOString()
    };
    persistAnnotations([...annotations, newAnn]);
    setShowLeftSidebar(true);
    setLeftTab('annotations');
  };

  const handleFollowUp = (prompt) => {
    sendToAI({
      prompt,
      page: currentPage
    });
  };

  const handleJumpToPage = (pageNum) => {
    const clamped = Math.max(1, Math.min(numPages || 1, pageNum));
    setCurrentPage(clamped);
    scrollToPageRef.current?.(clamped);
  };

  const handleClickAnnotation = (ann) => {
    if (ann.messageId) {
      if (!showChat) setShowChat(true);
      setTimeout(() => {
        const el = messageRefs.current.get(ann.messageId);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 50);
    } else {
      setShowLeftSidebar(true);
      setLeftTab('annotations');
    }
  };

  const handleRunSearch = async (query) => {
    if (!filePath || !query.trim()) return;
    setIsSearching(true);
    try {
      const res = await window.smartReader.searchPdf({ filePath, query });
      setSearchResults(res.results || []);
      if (res.results?.length > 0) {
        handleJumpToPage(res.results[0].page);
      }
    } catch (err) {
      console.error('Search failed:', err);
    } finally {
      setIsSearching(false);
    }
  };

  const handleRunPageOcr = async (pageNum) => {
    if (!filePath) return;
    setOcrLoading(true);
    try {
      const res = await window.smartReader.getPageText({ filePath, page: pageNum, ocr: true });
      if (res?.text) {
        setShowChat(true);
        setMessages((prev) => [
          ...prev,
          {
            id: `ocr-${Date.now()}`,
            role: 'assistant',
            providerName: 'Local OCR',
            page: pageNum,
            text: `**OCR Extracted Text (Page ${pageNum}):**\n\n${res.text}`
          }
        ]);
      }
    } catch (err) {
      console.error('OCR failed:', err);
    } finally {
      setOcrLoading(false);
    }
  };

  const handleSaveSettings = async (newCfg) => {
    const saved = await window.smartReader.saveConfig(newCfg);
    setConfig(saved);
    setShowSettings(false);
  };

  const hasDoc = Boolean(filePath || pdfBytes);

  return (
    <div className="app-shell">
      <header className="toolbar">
        <div className="toolbar-group">
          <button
            className={`btn btn-icon ${showLeftSidebar ? 'btn-active' : ''}`}
            onClick={() => setShowLeftSidebar((v) => !v)}
            title="Toggle Document Sidebar (Ctrl+B)"
          >
            {showLeftSidebar ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
          </button>

          <div className="brand">
            <div className="brand-badge">
              <BookOpen size={14} />
            </div>
            <span>Smart Reader</span>
          </div>

          <button className="btn" onClick={handleOpenFileDialog} title="Open PDF (Ctrl+O)">
            <FolderOpen size={14} />
            <span>Open PDF</span>
          </button>

          {fileName && (
            <span className="file-pill" title={analysis?.metadata?.title || fileName}>
              {analysis?.metadata?.title || fileName}
            </span>
          )}
        </div>

        <div className="toolbar-group">
          <button
            className={`btn ${!snipMode ? 'btn-active' : ''}`}
            onClick={() => setSnipMode(false)}
            title="Highlight text to ask AI or annotate"
          >
            <Highlighter size={14} />
            <span>Text</span>
          </button>
          <button
            className={`btn ${snipMode ? 'btn-active' : ''}`}
            onClick={() => setSnipMode(true)}
            title="Draw a box over equations or figures (Shortcut: S or Shift+Drag)"
          >
            <Crop size={14} />
            <span>Area Snip</span>
          </button>

          <div className="divider-v" />

          <button
            className="btn btn-icon"
            disabled={!hasDoc || currentPage <= 1}
            onClick={() => handleJumpToPage(currentPage - 1)}
            title="Previous page"
          >
            <ChevronLeft size={15} />
          </button>
          <div className="page-indicator">
            <input
              className="page-input"
              value={pageInput}
              disabled={!hasDoc}
              onChange={(e) => setPageInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const p = parseInt(pageInput, 10);
                  if (!Number.isNaN(p)) handleJumpToPage(p);
                }
              }}
              onBlur={() => {
                const p = parseInt(pageInput, 10);
                if (!Number.isNaN(p)) handleJumpToPage(p);
                else setPageInput(String(currentPage));
              }}
            />
            <span>/ {numPages || 0}</span>
          </div>
          <button
            className="btn btn-icon"
            disabled={!hasDoc || currentPage >= numPages}
            onClick={() => handleJumpToPage(currentPage + 1)}
            title="Next page"
          >
            <ChevronRight size={15} />
          </button>

          <div className="divider-v" />

          <button
            className="btn btn-icon"
            disabled={!hasDoc || scale <= 0.6}
            onClick={() => setScale((s) => Math.max(0.6, +(s - 0.15).toFixed(2)))}
            title="Zoom out"
          >
            <ZoomOut size={15} />
          </button>
          <span style={{ fontSize: 12, color: '#9aa4b8', minWidth: 42, textAlign: 'center' }}>
            {Math.round(scale * 100)}%
          </span>
          <button
            className="btn btn-icon"
            disabled={!hasDoc || scale >= 2.6}
            onClick={() => setScale((s) => Math.min(2.6, +(s + 0.15).toFixed(2)))}
            title="Zoom in"
          >
            <ZoomIn size={15} />
          </button>
        </div>

        <div className="toolbar-group">
          <button
            className="btn"
            onClick={() => setShowSettings(true)}
            title="AI Provider & Model Settings"
          >
            <Settings size={14} />
            <span>{activeProviderMeta.name.split(' ')[0]}</span>
          </button>
          <button
            className={`btn ${showChat ? 'btn-active' : ''}`}
            onClick={() => setShowChat((v) => !v)}
            title="Toggle AI Assistant Panel (Ctrl+\)"
          >
            {showChat ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
            <span>AI</span>
          </button>
        </div>
      </header>

      <main className="workspace" onMouseDown={() => setActiveSelection(null)}>
        {showLeftSidebar && (
          <DocumentSidebar
            activeTab={leftTab}
            onTabChange={setLeftTab}
            analysis={analysis}
            isAnalyzing={isAnalyzing}
            annotations={annotations}
            onJumpToPage={handleJumpToPage}
            onDeleteAnnotation={(id) =>
              persistAnnotations(annotations.filter((a) => a.id !== id))
            }
            onUpdateAnnotationNote={(id, note) =>
              persistAnnotations(annotations.map((a) => (a.id === id ? { ...a, note } : a)))
            }
            searchResults={searchResults}
            isSearching={isSearching}
            onRunSearch={handleRunSearch}
            onClearSearch={() => setSearchResults([])}
            onRunPageOcr={handleRunPageOcr}
            currentPage={currentPage}
            ocrLoading={ocrLoading}
            mathData={mathData}
            isMathLoading={isMathLoading}
            onAskAboutEquation={(eqText) => {
              setExplanationMode('mathematical');
              sendToAI({
                prompt: 'Explain this equation term by term, state its assumptions, and derive it.',
                quoteText: eqText,
                page: currentPage,
                modeOverride: 'mathematical'
              });
            }}
            memory={memory}
            totalPages={numPages}
            onToggleMemory={(enabled) => persistMemory({ memoryEnabled: enabled })}
            onUpdateMemory={persistMemory}
            onClearMemory={async () => {
              if (filePath) await window.smartReader?.clearMemory(filePath);
              setMemory({
                memoryEnabled: true,
                lastPage: 1,
                maxPageReached: 1,
                sectionsVisited: [],
                unresolvedQuestions: [],
                difficultConcepts: [],
                personalNotes: [],
                conversations: []
              });
              setShowResumeBanner(false);
            }}
          />
        )}

        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}>
          {showResumeBanner && memory && (
            <div className="resume-banner">
              <div className="resume-text">
                <strong>Welcome back!</strong> Stopped at <strong>Page {memory.lastPage || 1}</strong>
                {numPages ? ` (${Math.round(((memory.maxPageReached || 1) / numPages) * 100)}% read)` : ''}
                {memory.sectionsVisited?.length ? ` · ${memory.sectionsVisited.length} sections visited` : ''}
                {memory.unresolvedQuestions?.length ? ` · ${memory.unresolvedQuestions.length} unresolved questions` : ''}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className="btn btn-primary"
                  style={{ height: 26, fontSize: 12 }}
                  onClick={() => {
                    handleJumpToPage(memory.lastPage || 1);
                    setShowResumeBanner(false);
                  }}
                >
                  Resume Page {memory.lastPage || 1}
                </button>
                <button
                  className="btn"
                  style={{ height: 26, fontSize: 12 }}
                  onClick={() => setShowResumeBanner(false)}
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          <PdfViewer
            filePath={filePath}
            pdfBytes={pdfBytes}
            scale={scale}
            snipMode={snipMode}
            annotations={annotations}
            searchMatches={searchResults}
            onLoadedDoc={setNumPages}
            onPageChange={setCurrentPage}
            onSelectHighlight={setActiveSelection}
            onClickAnnotation={handleClickAnnotation}
            onOpenFileDialog={handleOpenFileDialog}
            onDropPdfFile={handleDropPdfFile}
            scrollToPageRef={scrollToPageRef}
          />
        </div>

        {showChat && (
          <>
            <div
              className={`resizer ${isResizing ? 'dragging' : ''}`}
              onMouseDown={() => setIsResizing(true)}
            />
            <ChatPanel
              messages={messages}
              isLoading={isLoading}
              providerName={activeProviderMeta.name}
              modelName={activeModelName}
              ragStatus={ragStatus}
              mode={explanationMode}
              depth={explanationDepth}
              onChangeMode={setExplanationMode}
              onChangeDepth={setExplanationDepth}
              onSendFollowUp={handleFollowUp}
              onClearChat={() => setMessages([])}
              onJumpToPage={handleJumpToPage}
              width={chatWidth}
              registerMessageRef={registerMessageRef}
            />
          </>
        )}
      </main>

      <FloatingAskBox
        selection={activeSelection}
        providerLabel={activeProviderMeta.name.split(' ')[0]}
        mode={explanationMode}
        depth={explanationDepth}
        onChangeMode={setExplanationMode}
        onChangeDepth={setExplanationDepth}
        onSubmitAI={handleFloatingSubmitAI}
        onSaveAnnotation={handleSaveAnnotationOnly}
        onClose={() => setActiveSelection(null)}
      />

      {showSettings && (
        <SettingsModal
          config={config}
          onSave={handleSaveSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
