import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crop,
  FolderOpen,
  Highlighter,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Wrench,
  X,
  Settings,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  NotebookPen,
  Library,
  Database,
  FolderTree
  , Layers, GraduationCap
} from 'lucide-react';
import PdfViewer from './components/PdfViewer.jsx';
import ChatPanel from './components/ChatPanel.jsx';
import DocumentSidebar from './components/DocumentSidebar.jsx';
import FloatingAskBox from './components/FloatingAskBox.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import NotebookModal from './components/NotebookModal.jsx';
import ObsidianModal from './components/ObsidianModal.jsx';
import ZoteroModal from './components/ZoteroModal.jsx';
import KnowledgeBaseModal from './components/KnowledgeBaseModal.jsx';
import StudyModal from './components/StudyModal.jsx';
import PrerequisitesModal from './components/PrerequisitesModal.jsx';
import { getProviderMeta } from './utils/providers.js';
import modesData from '../shared/explanationModes.json';
import appLogo from '../assets/smart-reader-icon.png';

const logFailure = (area, error) => console.warn(`[Smart Reader] ${area} failed (${error?.name || 'Error'})`);

export default function App() {
  const [openDocs, setOpenDocs] = useState([]);
  const [showTools, setShowTools] = useState(false);
  const sessionLoaded = useRef(false);
  const openDocsRef = useRef(openDocs);
  const documentRequestRef = useRef(0);
  openDocsRef.current = openDocs;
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
  const [memory, setMemory] = useState(null);
  const [showResumeBanner, setShowResumeBanner] = useState(false);
  const [ragStatus, setRagStatus] = useState({ state: 'idle', chunkCount: 0 });
  const [annotations, setAnnotations] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);

  const [showLeftSidebar, setShowLeftSidebar] = useState(true);
  const [leftTab, setLeftTab] = useState('toc');

  const [showNotebook, setShowNotebook] = useState(false);
  const [obsidianPayload, setObsidianPayload] = useState(null);
  const [showZotero, setShowZotero] = useState(false);
  const [showKB, setShowKB] = useState(false);
  const [showStudy, setShowStudy] = useState(false);
  const [showPrerequisites, setShowPrerequisites] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const [activeSelection, setActiveSelection] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [explanationMode, setExplanationMode] = useState('general');
  const [explanationDepth, setExplanationDepth] = useState('balanced');
  const [socraticState, setSocraticState] = useState({ difficulty: 'standard', hintLevel: 0 });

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
    window.smartReader?.getConfig().then(setConfig).catch((err) => logFailure('Settings load', err));
  }, []);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2800);
  }, []);

  const addDocsToLibrary = useCallback((docs) => {
    setOpenDocs((prev) => {
      const existing = new Set(prev.map((d) => d.filePath));
      const added = docs.filter((d) => d.filePath && !existing.has(d.filePath));
      return [...prev, ...added];
    });
  }, []);

  const loadDocumentByPath = useCallback(async (targetPath, knownName) => {
    const requestId = ++documentRequestRef.current;
    const existingDoc = openDocsRef.current.find((doc) => doc.filePath === targetPath);
    addDocsToLibrary([{ filePath: targetPath, fileName: knownName || targetPath.split('/').pop() }]);
    setFilePath(targetPath);
    setPdfBytes(null);
    setFileName(knownName || targetPath.split('/').pop());
    setCurrentPage(existingDoc?.lastPage || 1);
    setPageInput(String(existingDoc?.lastPage || 1));
    setActiveSelection(null);
    setMessages([]);
    setSearchResults([]);
    setAnalysis(null);

    window.smartReader?.loadAnnotations(targetPath).then((anns) => {
      if (requestId === documentRequestRef.current) setAnnotations(Array.isArray(anns) ? anns : []);
    }).catch(() => { if (requestId === documentRequestRef.current) setAnnotations([]); });

    setIsAnalyzing(true);
    window.smartReader?.analyzePdf(targetPath)
      .then((res) => {
        if (requestId !== documentRequestRef.current) return;
        setAnalysis(res);
        if (res?.metadata?.title) {
          setOpenDocs((prev) =>
            prev.map((d) => (d.filePath === targetPath ? { ...d, title: res.metadata.title } : d))
          );
        }
      })
      .catch((err) => { if (requestId === documentRequestRef.current) logFailure('PDF analysis', err); })
      .finally(() => { if (requestId === documentRequestRef.current) setIsAnalyzing(false); });

    window.smartReader?.loadMemory(targetPath)
      .then((mem) => {
        if (requestId !== documentRequestRef.current) return;
        if (mem && mem.memoryEnabled !== false) {
          setMemory(mem);
          setSocraticState(mem.socraticSession || { difficulty: 'standard', hintLevel: 0, correctStreak: 0, responses: 0 });
          if (Array.isArray(mem.conversations) && mem.conversations.length > 0) {
            setMessages(mem.conversations);
          }
          if (mem.socraticSession) {
            setSocraticState(mem.socraticSession);
          }
          if ((mem.lastPage || 1) > 1 || (mem.conversations || []).length > 0) {
            setShowResumeBanner(true);
          }
        } else {
          setSocraticState({ difficulty: 'standard', hintLevel: 0, correctStreak: 0, responses: 0 });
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
      .catch(() => { if (requestId === documentRequestRef.current) setShowResumeBanner(false); });

    setRagStatus({ state: 'indexing', chunkCount: 0 });
    window.smartReader?.indexPaperRag(targetPath)
      .then((res) => { if (requestId === documentRequestRef.current) setRagStatus({ state: res.disabled ? 'disabled' : 'ready', chunkCount: res.chunkCount || 0 }); })
      .catch((err) => {
        if (requestId !== documentRequestRef.current) return;
        logFailure('Paper indexing', err);
        setRagStatus({ state: 'error', chunkCount: 0 });
      });
  }, [addDocsToLibrary]);

  useEffect(() => {
    let cancelled = false;
    window.smartReader?.loadSession().then((session) => {
      if (cancelled) return;
      const docs = Array.isArray(session?.documents) ? session.documents : [];
      setOpenDocs(docs);
      sessionLoaded.current = true;
      if (session?.activeFilePath && docs.some((doc) => doc.filePath === session.activeFilePath)) {
        const doc = docs.find((item) => item.filePath === session.activeFilePath);
        loadDocumentByPath(doc.filePath, doc.fileName);
      }
    }).catch(() => { sessionLoaded.current = true; });
    return () => { cancelled = true; };
  }, [loadDocumentByPath]);

  useEffect(() => {
    if (!sessionLoaded.current) return;
    const timer = setTimeout(() => {
      window.smartReader?.saveSession({ documents: openDocs, activeFilePath: filePath }).catch((err) => logFailure('Session save', err));
    }, 250);
    return () => clearTimeout(timer);
  }, [openDocs, filePath]);

  useEffect(() => {
    const unsub = window.smartReader?.onOpenPdfPath(async (p) => {
      try {
        const info = await window.smartReader.statPdfFile(p);
        loadDocumentByPath(info.filePath, info.fileName);
      } catch (err) {
        logFailure('PDF open', err);
      }
    });
    return () => unsub && unsub();
  }, [loadDocumentByPath]);

  const persistAnnotations = useCallback(
    (next) => {
      const safeNext = config?.privacy?.autoDeleteScreenshots !== false
        ? (next || []).map(({ imageBase64, ...annotation }) => annotation)
        : next;
      setAnnotations(safeNext);
      if (filePath) {
        window.smartReader?.saveAnnotations({ filePath, annotations: safeNext }).catch((err) => logFailure('Annotation save', err));
      }
    },
    [filePath, config]
  );

  const persistMemory = useCallback(
    (patchOrNext) => {
      setMemory((prev) => {
        const next = { ...(prev || {}), ...patchOrNext, updatedAt: new Date().toISOString() };
        if (filePath && next.memoryEnabled !== false) {
          window.smartReader?.saveMemory({ filePath, memory: next }).catch((err) => logFailure('Reading memory save', err));
        } else if (filePath && patchOrNext.memoryEnabled === false) {
          window.smartReader?.saveMemory({ filePath, memory: next }).catch((err) => logFailure('Reading memory save', err));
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
    if (res?.files?.length > 0) {
      addDocsToLibrary(res.files);
      loadDocumentByPath(res.files[0].filePath, res.files[0].fileName);
      if (res.files.length > 1) {
        setShowLeftSidebar(true);
        setLeftTab('files');
      }
    }
  }, [addDocsToLibrary, loadDocumentByPath]);

  const handleOpenFolderDialog = useCallback(async () => {
    const res = await window.smartReader?.openFolderDialog();
    if (res?.files?.length > 0) {
      addDocsToLibrary(res.files);
      loadDocumentByPath(res.files[0].filePath, res.files[0].fileName);
      setShowLeftSidebar(true);
      setLeftTab('files');
      showToast(`Loaded ${res.files.length} PDFs from folder`);
    } else if (res) {
      showToast('No PDF files found in selected folder');
    }
  }, [addDocsToLibrary, loadDocumentByPath, showToast]);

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
    if (filePath) setOpenDocs((prev) => prev.map((doc) => doc.filePath === filePath ? { ...doc, lastPage: currentPage } : doc));
  }, [currentPage, filePath]);

  const closeDocumentTab = (targetPath) => {
    const index = openDocs.findIndex((doc) => doc.filePath === targetPath);
    const remaining = openDocs.filter((doc) => doc.filePath !== targetPath);
    setOpenDocs(remaining);
    if (targetPath !== filePath) return;
    const next = remaining[Math.min(index, remaining.length - 1)];
    if (next) loadDocumentByPath(next.filePath, next.fileName);
    else {
      documentRequestRef.current += 1;
      setFilePath(null); setPdfBytes(null); setFileName(''); setNumPages(0); setAnalysis(null);
      setAnnotations([]); setMessages([]); setMemory(null); setCurrentPage(1);
    }
  };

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
    depthOverride,
    socraticAction = 'guide',
    socraticHintLevelOverride
  }) => {
    if (!showChat) setShowChat(true);

    const activeMode = modeOverride || explanationMode;
    const activeDepth = depthOverride || explanationDepth;
    const activeHintLevel =
      socraticHintLevelOverride !== undefined ? socraticHintLevelOverride : socraticState.hintLevel;
    const modeLabel =
      modesData.modes.find((m) => m.id === activeMode)?.label || 'Default / Auto';

    const userMsgId = `u-${Date.now()}`;
    const userMsg = {
      id: userMsgId,
      role: 'user',
      createdAt: new Date().toISOString(),
      text: prompt,
      modeLabel,
      quoteText: quoteText || null,
      imageBase64: config?.privacy?.autoDeleteScreenshots === false ? (imageBase64 || null) : null,
      page: page || null
    };

    if (rects && rects.length > 0 && page) {
      const newAnn = {
        id: `ann-${Date.now()}`,
        page,
        rects,
        color,
        text: quoteText || '',
        imageBase64: config?.privacy?.autoDeleteScreenshots === false ? (imageBase64 || null) : null,
        note: `Asked AI: ${prompt}`,
        messageId: userMsgId,
        createdAt: new Date().toISOString()
      };
      persistAnnotations([...annotations, newAnn]);
    }

    const historySnapshot = [...messages];
    const socraticHasResponse = activeMode === 'socratic' && historySnapshot.length > 0 &&
      historySnapshot[historySnapshot.length - 1].role === 'assistant' &&
      historySnapshot[historySnapshot.length - 1].modeLabel === 'Socratic Research Mode' &&
      ['guide', 'hint', undefined].includes(historySnapshot[historySnapshot.length - 1].socraticAction);
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const res = await window.smartReader.askAI({
        filePath,
        prompt,
        mode: activeMode,
        depth: activeDepth,
        socraticDifficulty: socraticState.difficulty,
        socraticHintLevel: activeHintLevel,
        socraticAction,
        socraticHasResponse,
        quoteText,
        imageBase64,
        page,
        pageContext,
        paperTitle: analysis?.metadata?.title || fileName,
        history: historySnapshot.slice(socraticAction === 'assess' ? -40 : -10).map((message) => {
          if (config?.privacy?.autoDeleteScreenshots === false || !message.imageBase64) return message;
          const { imageBase64, ...withoutImage } = message;
          return withoutImage;
        })
      });

      let answerText = res.answer;
      const performanceMatch = activeMode === 'socratic' && socraticAction === 'guide'
        ? answerText.match(/\[\[SR_PERFORMANCE:(correct|partial|incorrect)\]\]/i)
        : null;
      if (performanceMatch) {
        answerText = answerText.replace(performanceMatch[0], '').trim();
        const performance = performanceMatch[1].toLowerCase();
        const streak = performance === 'correct' ? (socraticState.correctStreak || 0) + 1 : 0;
        const levels = ['foundational', 'standard', 'advanced'];
        let index = Math.max(0, levels.indexOf(socraticState.difficulty || 'standard'));
        if (performance === 'incorrect') index = Math.max(0, index - 1);
        else if (streak >= 2) index = Math.min(levels.length - 1, index + 1);
        const next = { ...socraticState, difficulty: levels[index], correctStreak: streak >= 2 ? 0 : streak, responses: (socraticState.responses || 0) + 1, lastPerformance: performance };
        setSocraticState(next);
        if (filePath && memory?.memoryEnabled !== false) persistMemory({ socraticSession: next });
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          createdAt: new Date().toISOString(),
          providerName: activeProviderMeta.name,
          modeLabel,
          socraticAction: activeMode === 'socratic' ? socraticAction : undefined,
          text: answerText,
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
          createdAt: new Date().toISOString(),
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
    if (explanationMode === 'socratic') {
      setSocraticState((prev) => {
        const next = { ...prev, hintLevel: 0 };
        if (filePath && memory?.memoryEnabled !== false) persistMemory({ socraticSession: next });
        return next;
      });
    }
    sendToAI({
      prompt,
      page: currentPage
    });
  };

  const handleSocraticAction = (action) => {
    if (action === 'hint') {
      const nextLevel = (socraticState.hintLevel || 0) + 1;
      const next = { ...socraticState, hintLevel: nextLevel };
      setSocraticState(next);
      if (filePath && memory?.memoryEnabled !== false) persistMemory({ socraticSession: next });
      sendToAI({
        prompt: `Please give me hint level ${nextLevel} without revealing the full solution.`,
        page: currentPage,
        modeOverride: 'socratic',
        socraticAction: 'hint',
        socraticHintLevelOverride: nextLevel
      });
    } else if (action === 'reveal') {
      sendToAI({
        prompt: 'Please reveal the full explanation now.',
        page: currentPage,
        modeOverride: 'socratic',
        socraticAction: 'reveal'
      });
    } else if (action === 'assess') {
      sendToAI({
        prompt: 'Please provide a final assessment of my understanding from this Socratic session.',
        page: currentPage,
        modeOverride: 'socratic',
        socraticAction: 'assess'
      });
    }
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
      logFailure('PDF search', err);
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
      logFailure('OCR', err);
    } finally {
      setOcrLoading(false);
    }
  };

  const handleSaveSettings = async (newCfg) => {
    const saved = await window.smartReader.saveConfig(newCfg);
    setConfig(saved);
    if (saved.privacy?.autoDeleteScreenshots !== false) {
      setMessages(prev => prev.map(({ imageBase64, ...message }) => message));
      setAnnotations(prev => prev.map(({ imageBase64, ...annotation }) => annotation));
      setActiveSelection(prev => prev?.imageBase64 ? null : prev);
    }
    setShowSettings(false);
  };

  const handleDeleteConversations = async () => {
    await window.smartReader.deleteSavedConversations();
    setMessages([]);
    if (filePath) window.smartReader.saveMemory({ filePath, memory: { ...(memory || {}), conversations: [], socraticSession: null } }).catch((err) => logFailure('Conversation deletion', err));
    showToast('Saved conversations deleted');
  };

  const handleDeleteDocumentData = async (doc) => {
    const confirmed = window.confirm(`Delete Smart Reader's extracted data, local index, annotations, linked notes, and study items for “${doc.title || doc.fileName}”? The original PDF will remain.`);
    if (!confirmed) return false;
    try {
      await window.smartReader.deleteDocumentData(doc.filePath);
      setOpenDocs(prev => prev.filter(item => item.filePath !== doc.filePath));
      if (doc.filePath === filePath) {
        setFilePath(null); setPdfBytes(null); setFileName(''); setAnalysis(null); setAnnotations([]); setMessages([]); setMemory(null); setNumPages(0);
      }
      showToast('Local document data deleted');
      return true;
    } catch (err) { logFailure('Document data deletion', err); showToast('Could not delete document data'); return false; }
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
              <img src={appLogo} alt="" />
            </div>
            <span>Smart Reader</span>
          </div>

          <button className="btn" onClick={handleOpenFileDialog} title="Open PDF(s) (Ctrl+O)">
            <FolderOpen size={14} />
            <span>Open PDF(s)</span>
          </button>

          <button className="btn" onClick={handleOpenFolderDialog} title="Open whole folder of PDFs">
            <FolderTree size={14} />
            <span>Folder</span>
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
          <div className="tools-menu-wrap">
            <button className={`btn ${showTools ? 'btn-active' : ''}`} onClick={() => setShowTools((v) => !v)} aria-expanded={showTools}>
              <Wrench size={14} /><span>Tools</span>
            </button>
            {showTools && <div className="tools-menu" role="menu" aria-label="Research tools">
              <button role="menuitem" onClick={() => { setShowNotebook(true); setShowTools(false); }}><NotebookPen size={15}/>Research Notebook</button>
              <button role="menuitem" onClick={() => { setShowZotero(true); setShowTools(false); }}><Library size={15}/>Zotero Library</button>
              <button role="menuitem" onClick={() => { setShowKB(true); setShowTools(false); }}><Database size={15}/>Knowledge Base</button>
              <button role="menuitem" onClick={() => { setShowStudy(true); setShowTools(false); }}><GraduationCap size={15}/>Study Cards</button>
              <button role="menuitem" disabled={!filePath} onClick={() => { setShowPrerequisites(true); setShowTools(false); }}><Layers size={15}/>Prerequisites</button>
              <button role="menuitem" onClick={() => { setShowSettings(true); setShowTools(false); }}><Settings size={15}/>{activeProviderMeta.name} Settings</button>
            </div>}
          </div>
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

      {openDocs.length > 0 && <nav className="paper-tabs" aria-label="Open papers">
        {openDocs.map((doc) => <div key={doc.filePath} className={`paper-tab ${filePath === doc.filePath ? 'active' : ''}`}>
          <button className="paper-tab-open" onClick={() => filePath !== doc.filePath && loadDocumentByPath(doc.filePath, doc.fileName)} title={doc.filePath}>
            <span className="paper-tab-title">{doc.title || doc.fileName}</span>
            {Number.isFinite(doc.lastPage) && doc.lastPage > 1 && <small>p. {doc.lastPage}</small>}
          </button>
          <button className="paper-tab-close" onClick={() => closeDocumentTab(doc.filePath)} title={`Close ${doc.fileName}`} aria-label={`Close ${doc.fileName}`}><X size={13}/></button>
        </div>)}
        <button className="paper-tab-new" onClick={handleOpenFileDialog} title="Open another paper"><span>+</span></button>
      </nav>}

      <main className="workspace" onMouseDown={() => setActiveSelection(null)}>
        {showLeftSidebar && (
          <DocumentSidebar
            activeTab={leftTab}
            onTabChange={setLeftTab}
            openDocs={openDocs}
            activeFilePath={filePath}
            onSelectDoc={(doc) => loadDocumentByPath(doc.filePath, doc.fileName)}
            onRemoveDoc={closeDocumentTab}
            onOpenFolderDialog={handleOpenFolderDialog}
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
            currentPage={currentPage}
            onSelectHighlight={setActiveSelection}
            onClickAnnotation={handleClickAnnotation}
            onOpenFileDialog={handleOpenFileDialog}
            onOpenFolderDialog={handleOpenFolderDialog}
            openDocs={openDocs}
            onSelectDoc={(doc) => loadDocumentByPath(doc.filePath, doc.fileName)}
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
              socraticState={socraticState}
              onChangeMode={setExplanationMode}
              onChangeDepth={setExplanationDepth}
              onSocraticChangeDifficulty={(difficulty) => {
                const next = { ...socraticState, difficulty };
                setSocraticState(next);
                if (filePath && memory?.memoryEnabled !== false) persistMemory({ socraticSession: next });
              }}
              onSocraticAction={handleSocraticAction}
              onSendFollowUp={handleFollowUp}
              onClearChat={() => {
                setMessages([]);
                if (filePath) window.smartReader.saveMemory({ filePath, memory: { ...(memory || {}), conversations: [], socraticSession: null } }).catch((err) => logFailure('Conversation deletion', err));
              }}
              onJumpToPage={handleJumpToPage}
              onSaveMessageToNotebook={async (msg) => {
                const idx = messages.findIndex((m) => m.id === msg.id);
                const prevUser = idx > 0 ? messages[idx - 1] : null;
                const res = await window.smartReader.upsertNote({
                  note: {
                    title: prevUser?.text?.slice(0, 70) || `${fileName || 'Paper'} Explanation`,
                    excerpt: prevUser?.quoteText || '',
                    explanation: msg.text,
                    sourceDoc: analysis?.metadata?.title || fileName,
                    sourcePath: filePath || '',
                    page: msg.page || currentPage,
                    tags: [msg.modeLabel && msg.modeLabel !== 'Default / Auto' ? msg.modeLabel : 'ai-note']
                  }
                });
                showToast(res?.deduplicated ? 'Already saved in Notebook' : 'Saved to Research Notebook');
              }}
              onExportMessageToObsidian={(msg) => {
                const idx = messages.findIndex((m) => m.id === msg.id);
                const prevUser = idx > 0 ? messages[idx - 1] : null;
                setObsidianPayload({
                  title: prevUser?.text?.slice(0, 70) || `${fileName || 'Paper'} Note`,
                  sourceDoc: analysis?.metadata?.title || fileName,
                  sourcePath: filePath || '',
                  page: msg.page || currentPage,
                  excerpt: prevUser?.quoteText || '',
                  content: msg.text,
                  tags: ['smart-reader']
                });
              }}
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
          openDocs={openDocs}
          onDeleteConversations={handleDeleteConversations}
          onDeleteDocumentData={handleDeleteDocumentData}
          onSave={handleSaveSettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showNotebook && (
        <NotebookModal
          currentDocTitle={analysis?.metadata?.title || fileName}
          currentDocPath={filePath}
          currentPage={currentPage}
          onSendToObsidian={(payload) => {
            setShowNotebook(false);
            setObsidianPayload(payload);
          }}
          onClose={() => setShowNotebook(false)}
        />
      )}

      {obsidianPayload && (
        <ObsidianModal
          config={config}
          initialPayload={obsidianPayload}
          onSaveVaultConfig={(obsCfg) => handleSaveSettings({ obsidian: obsCfg })}
          onClose={() => setObsidianPayload(null)}
        />
      )}

      {showZotero && (
        <ZoteroModal
          config={config}
          openedPaths={new Set(openDocs.map((d) => d.filePath))}
          onSaveZoteroConfig={(zCfg) => handleSaveSettings({ zotero: zCfg })}
          onImportPdf={(item) => {
            if (item.pdfPath) {
              loadDocumentByPath(item.pdfPath, item.title);
              setShowZotero(false);
              showToast(`Imported from Zotero: ${item.title}`);
            }
          }}
          onClose={() => setShowZotero(false)}
        />
      )}

      {showKB && (
        <KnowledgeBaseModal
          onOpenPaperPage={async (targetPath, page) => {
            await loadDocumentByPath(targetPath);
            setTimeout(() => handleJumpToPage(page), 350);
          }}
          onClose={() => setShowKB(false)}
        />
      )}

      {showStudy && <StudyModal filePath={filePath} paperTitle={analysis?.metadata?.title || fileName} page={currentPage} onToast={showToast} onClose={() => setShowStudy(false)} />}
      {showPrerequisites && <PrerequisitesModal filePath={filePath} onToast={showToast} onClose={() => setShowPrerequisites(false)} onOpenPaperPage={async (targetPath, page) => { if (targetPath !== filePath) await loadDocumentByPath(targetPath); setTimeout(() => handleJumpToPage(page), 350); }} />}

      {toastMsg && <div className="toast-banner">{toastMsg}</div>}
    </div>
  );
}
