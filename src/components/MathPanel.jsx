import React, { useState } from 'react';
import katex from 'katex';
import { Calculator, CheckCircle2, AlertCircle } from 'lucide-react';

export default function MathPanel({ mathData, isLoading, onJumpToPage, onAskAboutEquation }) {
  const [latexInput, setLatexInput] = useState('x^2 - 1 = (x - 1)*(x + 1)');
  const [subsInput, setSubsInput] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);
  const [verifying, setVerifying] = useState(false);

  const renderLatexPreview = (tex) => {
    try {
      return katex.renderToString(tex || '', { displayMode: true, throwOnError: false, strict: false });
    } catch {
      return tex;
    }
  };

  const handleVerify = async () => {
    if (!latexInput.trim()) return;
    setVerifying(true);
    try {
      let subs = null;
      if (subsInput.trim()) {
        subs = JSON.parse(subsInput);
      }
      const res = await window.smartReader.verifyEquation({
        expr: latexInput,
        substitutions: subs
      });
      setVerifyResult(res);
    } catch (err) {
      setVerifyResult({ ok: false, error: err?.message || 'Verification error' });
    } finally {
      setVerifying(false);
    }
  };

  const equations = mathData?.equations || [];
  const theorems = mathData?.theorems || [];
  const symbols = mathData?.symbolDictionary || [];

  return (
    <div className="sidebar-section">
      <div className="info-block">
        <div className="info-label">Equation Editor &amp; SymPy Verifier</div>
        <textarea
          rows={2}
          className="floating-textarea"
          value={latexInput}
          onChange={(e) => setLatexInput(e.target.value)}
          placeholder="Edit LaTeX or math expression..."
        />
        <div
          className="katex-preview-box"
          dangerouslySetInnerHTML={{ __html: renderLatexPreview(latexInput) }}
        />
        <input
          type="text"
          className="search-input"
          value={subsInput}
          onChange={(e) => setSubsInput(e.target.value)}
          placeholder='Optional numeric subs JSON e.g. {"x": 3}'
        />
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className="btn btn-primary"
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={handleVerify}
            disabled={verifying}
          >
            <Calculator size={13} />
            <span>{verifying ? 'Checking...' : 'Verify Symbolically'}</span>
          </button>
          <button
            className="btn"
            onClick={() => onAskAboutEquation(latexInput)}
            title="Explain / Derive with AI"
          >
            Ask AI
          </button>
        </div>

        {verifyResult && (
          <div className={`verify-box ${verifyResult.symbolicEquivalent === true ? 'ok' : ''}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
              {verifyResult.symbolicEquivalent === true ? (
                <CheckCircle2 size={13} color="#4ade80" />
              ) : (
                <AlertCircle size={13} color="#fde047" />
              )}
              <span>
                {verifyResult.symbolicEquivalent === true
                  ? 'Symbolically Equivalent (LHS - RHS = 0)'
                  : verifyResult.symbolicEquivalent === false
                  ? `Not Identical (Diff: ${verifyResult.simplifiedDifference})`
                  : verifyResult.simplified
                  ? `Simplified: ${verifyResult.simplified}`
                  : verifyResult.error || 'Symbolic check info'}
              </span>
            </div>
            {verifyResult.numericCheck && (
              <div style={{ fontSize: 11.5, marginTop: 4 }}>
                Numeric: LHS={verifyResult.numericCheck.lhs}, RHS={verifyResult.numericCheck.rhs}
              </div>
            )}
            <div className="verify-disclaimer">{verifyResult.disclaimer}</div>
          </div>
        )}
      </div>

      {isLoading && <div className="sidebar-muted">Scanning equations &amp; symbols...</div>}

      {equations.length > 0 && (
        <div className="info-block">
          <div className="info-label">Extracted Equations ({equations.length})</div>
          <div className="refs-list">
            {equations.slice(0, 40).map((eq) => (
              <div
                key={eq.id}
                className="ref-item clickable"
                onClick={() => {
                  setLatexInput(eq.text.replace(/\(\d+(?:\.\d+)?\)\s*$/, '').trim());
                  onJumpToPage(eq.page);
                }}
                title="Click to load into editor & jump to page"
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                  <span style={{ color: '#6ea8fe', fontWeight: 600 }}>
                    {eq.number ? `Eq. (${eq.number})` : eq.id}
                  </span>
                  <span className="toc-page">p.{eq.page}</span>
                </div>
                <div style={{ fontFamily: 'monospace', fontSize: 11 }}>{eq.text}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {theorems.length > 0 && (
        <div className="info-block">
          <div className="info-label">Definitions &amp; Theorems ({theorems.length})</div>
          <div className="refs-list">
            {theorems.slice(0, 25).map((th, i) => (
              <div
                key={i}
                className="ref-item clickable"
                onClick={() => onJumpToPage(th.page)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong>{th.kind} {th.number}</strong>
                  <span className="toc-page">p.{th.page}</span>
                </div>
                <div>{th.preview}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {symbols.length > 0 && (
        <div className="info-block">
          <div className="info-label">Symbol Dictionary ({symbols.length})</div>
          <div className="symbol-grid">
            {symbols.slice(0, 30).map((s) => (
              <span
                key={s.symbol}
                className="chip-btn"
                onClick={() => onJumpToPage(s.pages[0])}
                title={`Pages: ${s.pages.join(', ')}`}
              >
                <code>{s.symbol}</code> (p.{s.pages[0]})
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
