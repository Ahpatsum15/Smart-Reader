import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { FileUp, FolderOpen, ArrowRight, Clock3, Search, Highlighter, Sparkles } from 'lucide-react';

const logFailure = (area, error) => console.warn(`[Smart Reader] ${area} failed (${error?.name || 'Error'})`);

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

class ElectronRangeTransport extends pdfjsLib.PDFDataRangeTransport {
  constructor(length, handleId) {
    super(length, null);
    this.handleId = handleId;
  }

  requestDataRange(begin, end) {
    window.smartReader
      .readPdfRange({ handleId: this.handleId, start: begin, end })
      .then((chunk) => {
        this.onDataRange(begin, chunk);
      })
      .catch((err) => {
        logFailure('PDF range read', err);
      });
  }
}

function PdfPage({
  pdfDoc,
  filePath,
  pageNumber,
  scale,
  snipMode,
  annotations,
  searchMatches,
  onSelectHighlight,
  onClickAnnotation,
  registerPageRef
}) {
  const wrapperRef = useRef(null);
  const canvasRef = useRef(null);
  const textLayerRef = useRef(null);
  const renderTaskRef = useRef(null);
  const textLayerTaskRef = useRef(null);
  const pageTextRef = useRef('');

  const [viewportSize, setViewportSize] = useState({ width: 612 * scale, height: 792 * scale });
  const [isVisible, setIsVisible] = useState(pageNumber <= 3);
  const [dragBox, setDragBox] = useState(null);
  const dragStartRef = useRef(null);

  useEffect(() => {
    registerPageRef(pageNumber, wrapperRef.current);
    return () => registerPageRef(pageNumber, null);
  }, [pageNumber, registerPageRef]);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setIsVisible(true);
        }
      },
      { rootMargin: '600px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!pdfDoc || !isVisible) return;
    let cancelled = false;

    async function renderPage() {
      const page = await pdfDoc.getPage(pageNumber);
      if (cancelled) return;

      const viewport = page.getViewport({ scale });
      setViewportSize({ width: viewport.width, height: viewport.height });

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const dpr = window.devicePixelRatio || 1;

      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {}
      }

      const renderTask = page.render({ canvasContext: ctx, viewport });
      renderTaskRef.current = renderTask;

      try {
        await renderTask.promise;
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException') {
          logFailure('PDF page render', err);
        }
        return;
      }

      if (cancelled) return;

      const textContent = await page.getTextContent();
      if (cancelled) return;

      pageTextRef.current = textContent.items.map((item) => item.str).join(' ');

      const textLayerDiv = textLayerRef.current;
      if (textLayerDiv) {
        textLayerDiv.innerHTML = '';
        textLayerDiv.style.setProperty('--scale-factor', String(scale));
        if (textLayerTaskRef.current) {
          try {
            textLayerTaskRef.current.cancel();
          } catch {}
        }
        const textLayer = new pdfjsLib.TextLayer({
          textContentSource: textContent,
          container: textLayerDiv,
          viewport
        });
        textLayerTaskRef.current = textLayer;
        try {
          await textLayer.render();
        } catch {}
      }
    }

    renderPage();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNumber, scale, isVisible]);

  const handleTextMouseUp = async () => {
    if (snipMode) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;

    const selectedText = sel.toString().trim();
    if (!selectedText) return;

    const range = sel.getRangeAt(0);
    if (!wrapperRef.current?.contains(range.commonAncestorContainer)) return;

    const rect = range.getBoundingClientRect();
    const wrapperRect = wrapperRef.current.getBoundingClientRect();
    const clientRects = Array.from(range.getClientRects()).map((r) => ({
      leftPct: (r.left - wrapperRect.left) / wrapperRect.width,
      topPct: (r.top - wrapperRect.top) / wrapperRect.height,
      widthPct: r.width / wrapperRect.width,
      heightPct: r.height / wrapperRect.height
    }));

    let columnContext = pageTextRef.current;
    if (filePath && window.smartReader?.getPageText) {
      try {
        const res = await window.smartReader.getPageText({ filePath, page: pageNumber, ocr: false });
        if (res?.text) columnContext = res.text;
      } catch {}
    }

    onSelectHighlight({
      type: 'text',
      text: selectedText,
      page: pageNumber,
      pageContext: columnContext,
      anchorX: rect.left,
      anchorY: rect.bottom + 10,
      rects: clientRects
    });
  };

  const startSnip = (e) => {
    const useSnip = snipMode || e.shiftKey;
    if (!useSnip || e.button !== 0) return;

    e.preventDefault();
    window.getSelection()?.removeAllRanges();

    const wrapperRect = wrapperRef.current.getBoundingClientRect();
    const x = e.clientX - wrapperRect.left;
    const y = e.clientY - wrapperRect.top;
    dragStartRef.current = { x, y };
    setDragBox({ x, y, width: 0, height: 0 });
  };

  const moveSnip = (e) => {
    if (!dragStartRef.current) return;
    const wrapperRect = wrapperRef.current.getBoundingClientRect();
    const curX = Math.max(0, Math.min(wrapperRect.width, e.clientX - wrapperRect.left));
    const curY = Math.max(0, Math.min(wrapperRect.height, e.clientY - wrapperRect.top));
    const start = dragStartRef.current;

    setDragBox({
      x: Math.min(start.x, curX),
      y: Math.min(start.y, curY),
      width: Math.abs(curX - start.x),
      height: Math.abs(curY - start.y)
    });
  };

  const endSnip = () => {
    if (!dragStartRef.current) return;
    const box = dragBox;
    dragStartRef.current = null;
    setDragBox(null);

    if (!box || box.width < 12 || box.height < 12) return;

    const canvas = canvasRef.current;
    const wrapperRect = wrapperRef.current.getBoundingClientRect();
    if (!canvas) return;

    const scaleX = canvas.width / wrapperRect.width;
    const scaleY = canvas.height / wrapperRect.height;

    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = Math.max(1, Math.floor(box.width * scaleX));
    cropCanvas.height = Math.max(1, Math.floor(box.height * scaleY));
    const cropCtx = cropCanvas.getContext('2d');

    cropCtx.drawImage(
      canvas,
      box.x * scaleX,
      box.y * scaleY,
      box.width * scaleX,
      box.height * scaleY,
      0,
      0,
      cropCanvas.width,
      cropCanvas.height
    );

    const imageBase64 = cropCanvas.toDataURL('image/png');
    const anchorX = wrapperRect.left + box.x;
    const anchorY = wrapperRect.top + box.y + box.height + 10;

    onSelectHighlight({
      type: 'image',
      imageBase64,
      page: pageNumber,
      anchorX,
      anchorY,
      rects: [
        {
          leftPct: box.x / wrapperRect.width,
          topPct: box.y / wrapperRect.height,
          widthPct: box.width / wrapperRect.width,
          heightPct: box.height / wrapperRect.height
        }
      ]
    });
  };

  const pageAnnotations = annotations.filter((h) => h.page === pageNumber);
  const pageSearchRects = searchMatches
    .filter((m) => m.page === pageNumber)
    .flatMap((m) => m.rects || []);

  return (
    <div
      ref={wrapperRef}
      className={`pdf-page-wrapper ${snipMode ? 'snip-mode' : ''}`}
      style={{ width: viewportSize.width, height: viewportSize.height }}
      onMouseDown={startSnip}
      onMouseMove={moveSnip}
      onMouseUp={(e) => {
        if (dragStartRef.current) {
          endSnip();
        } else {
          handleTextMouseUp(e);
        }
      }}
    >
      <canvas ref={canvasRef} />
      <div ref={textLayerRef} className="textLayer" />

      {pageSearchRects.map((r, idx) => (
        <div
          key={`sr-${idx}`}
          className="search-highlight-box"
          style={{
            left: `${r.leftPct * 100}%`,
            top: `${r.topPct * 100}%`,
            width: `${r.widthPct * 100}%`,
            height: `${r.heightPct * 100}%`
          }}
        />
      ))}

      {pageAnnotations.map((hl) =>
        (hl.rects || []).map((r, idx) => (
          <div
            key={`${hl.id}-${idx}`}
            className={`saved-highlight-box hl-${hl.color || 'yellow'}`}
            style={{
              left: `${r.leftPct * 100}%`,
              top: `${r.topPct * 100}%`,
              width: `${r.widthPct * 100}%`,
              height: `${r.heightPct * 100}%`
            }}
            title={hl.note || 'Click to view annotation or answer'}
            onClick={(e) => {
              e.stopPropagation();
              onClickAnnotation(hl);
            }}
          />
        ))
      )}

      {snipMode && <div className="snip-overlay" />}

      {dragBox && (
        <div
          className="snip-rect-active"
          style={{
            left: dragBox.x,
            top: dragBox.y,
            width: dragBox.width,
            height: dragBox.height
          }}
        />
      )}
    </div>
  );
}

export default function PdfViewer({
  filePath,
  pdfBytes,
  scale,
  snipMode,
  annotations,
  searchMatches,
  onLoadedDoc,
  onPageChange,
  currentPage,
  onSelectHighlight,
  onClickAnnotation,
  onOpenFileDialog,
  onOpenFolderDialog,
  openDocs = [],
  onSelectDoc,
  onDropPdfFile,
  scrollToPageRef
}) {
  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const scrollRef = useRef(null);
  const pageRefs = useRef(new Map());

  const registerPageRef = useCallback((pageNum, el) => {
    if (el) pageRefs.current.set(pageNum, el);
    else pageRefs.current.delete(pageNum);
  }, []);

  useEffect(() => {
    if (!filePath && !pdfBytes) {
      setPdfDoc(null);
      setNumPages(0);
      return;
    }

    let cancelled = false;
    let activeHandleId = null;
    let loadingTask = null;

    async function load() {
      if (filePath && window.smartReader?.openPdfHandle) {
        const { handleId, fileSize } = await window.smartReader.openPdfHandle(filePath);
        if (cancelled) {
          await window.smartReader.closePdfHandle(handleId);
          return;
        }
        activeHandleId = handleId;
        const rangeTransport = new ElectronRangeTransport(fileSize, handleId);
        loadingTask = pdfjsLib.getDocument({
          range: rangeTransport,
          rangeChunkSize: 65536
        });
      } else if (pdfBytes) {
        loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice(0) });
      }

      if (!loadingTask) return;
      const doc = await loadingTask.promise;
      if (cancelled) {
        doc.destroy().catch(() => {});
        return;
      }
      setPdfDoc(doc);
      setNumPages(doc.numPages);
      onLoadedDoc(doc.numPages);
    }

    load().catch((err) => {
      logFailure('PDF load', err);
    });

    return () => {
      cancelled = true;
      if (loadingTask) loadingTask.destroy().catch(() => {});
      if (activeHandleId !== null) {
        window.smartReader?.closePdfHandle(activeHandleId).catch(() => {});
      }
    };
  }, [filePath, pdfBytes, onLoadedDoc]);

  useEffect(() => {
    scrollToPageRef.current = (pageNum) => {
      const target = pageRefs.current.get(pageNum);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
  }, [scrollToPageRef]);

  useEffect(() => {
    if (!numPages || !currentPage) return;
    const timer = setTimeout(() => scrollToPageRef.current?.(Math.min(currentPage, numPages)), 80);
    return () => clearTimeout(timer);
  }, [numPages, currentPage, scrollToPageRef]);

  const handleScroll = () => {
    const container = scrollRef.current;
    if (!container || numPages === 0) return;

    const containerTop = container.getBoundingClientRect().top;
    let bestPage = 1;
    let bestDist = Infinity;

    pageRefs.current.forEach((el, pNum) => {
      const rect = el.getBoundingClientRect();
      const dist = Math.abs(rect.top - containerTop - 24);
      if (dist < bestDist) {
        bestDist = dist;
        bestPage = pNum;
      }
    });

    onPageChange(bestPage);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file && file.name.toLowerCase().endsWith('.pdf')) {
      onDropPdfFile(file);
    }
  };

  if (!filePath && !pdfBytes) {
    return (
      <div
        className="pdf-pane"
        data-screen="research-dashboard"
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
      >
        <div className="research-dashboard">
          <div className="dashboard-intro">
            <div className="dashboard-eyebrow"><span /> RESEARCH WORKSPACE</div>
            <h1>Pick up where your research takes you.</h1>
            <p>Open a paper to read, search, annotate, and ask grounded questions from one workspace.</p>
            <div className="dashboard-actions">
              <button className="btn btn-primary dashboard-primary" onClick={onOpenFileDialog}>
                <FileUp size={16} /> Open a paper <span className="kbd">Ctrl O</span>
              </button>
              <button className="btn dashboard-secondary" onClick={onOpenFolderDialog}>
                <FolderOpen size={15} /> Open a folder
              </button>
            </div>
          </div>

          <div className="dashboard-content-grid">
            <section className="dashboard-panel recent-panel">
              <div className="dashboard-panel-heading">
                <div><Clock3 size={15} /><h2>Recently opened</h2></div>
                <span>{openDocs.length ? `${openDocs.length} in this session` : 'This session'}</span>
              </div>
              {openDocs.length ? <div className="dashboard-recent-list">
                {[...openDocs].reverse().slice(0, 5).map((doc) => <button className="dashboard-recent-item" key={doc.filePath} onClick={() => onSelectDoc?.(doc)} title={doc.filePath}>
                  <span className="recent-file-icon"><FileUp size={15} /></span>
                  <span className="recent-file-copy"><b>{doc.title || doc.fileName}</b><small>{doc.fileName}</small></span>
                  <ArrowRight size={15} />
                </button>)}
              </div> : <div className="dashboard-empty-recent">Papers you open during this session will appear here.</div>}
              <div className="dashboard-drop-hint"><span className="drop-icon"><FolderOpen size={15}/></span><span><b>Have a PDF ready?</b><small>Drop it anywhere in this window to open it.</small></span></div>
            </section>

            <section className="dashboard-panel workflow-panel">
              <div className="dashboard-panel-heading"><div><Sparkles size={15} /><h2>Reading workflow</h2></div></div>
              <div className="workflow-step"><span className="workflow-icon"><Search size={15}/></span><div><b>Find the passage</b><small>Search the paper or browse its sections.</small></div><span className="workflow-number">01</span></div>
              <div className="workflow-step"><span className="workflow-icon"><Highlighter size={15}/></span><div><b>Mark what matters</b><small>Select text to save a note or ask about it.</small></div><span className="workflow-number">02</span></div>
              <div className="workflow-step"><span className="workflow-icon"><Sparkles size={15}/></span><div><b>Build understanding</b><small>Compare sources, study concepts, and revisit questions.</small></div><span className="workflow-number">03</span></div>
            </section>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="pdf-pane"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <div
        ref={scrollRef}
        className={`pdf-scroll ${snipMode ? 'snip-cursor' : ''}`}
        onScroll={handleScroll}
      >
        {Array.from({ length: numPages }, (_, idx) => (
          <PdfPage
            key={idx + 1}
            pdfDoc={pdfDoc}
            filePath={filePath}
            pageNumber={idx + 1}
            scale={scale}
            snipMode={snipMode}
            annotations={annotations}
            searchMatches={searchMatches}
            onSelectHighlight={onSelectHighlight}
            onClickAnnotation={onClickAnnotation}
            registerPageRef={registerPageRef}
          />
        ))}
      </div>
    </div>
  );
}
