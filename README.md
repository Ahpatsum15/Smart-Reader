# Smart Reader

A Linux desktop PDF reader built for researchers reading academic papers—combining low-memory PDF viewing, paper-aware AI retrieval (RAG), specialized scientific & mathematical explanation modes, SymPy symbolic verification, figure/graph understanding, and persistent per-paper reading memory.

## Features

- **Multi-Provider AI Support**:
  - **Google Gemini** (`gemini-3-pro-preview`, `gemini-3-flash-preview`, `gemini-2.5-pro`, `gemini-2.5-flash`, `gemini-2.5-flash-lite`)
  - **OpenAI** (`gpt-5`, `gpt-5-mini`, `gpt-4.1`, `o4-mini`, `gpt-4o`)
  - **Anthropic Claude** (`claude-sonnet-4-5`, `claude-opus-4-5`, `claude-haiku-4-5`, `claude-3-7-sonnet-latest`)
  - **OpenRouter**, **Ollama (Local)**, and **Custom OpenAI-Compatible** endpoints, with per-provider API keys and custom model IDs.
- **Highlight-to-Ask & Area Snip**:
  - Select any text in the PDF to pop up the floating ask/annotate box right next to your selection.
  - Use **Area Snip** (`S` or `Shift + Drag`) to draw a box over equations, plots, tables, or diagrams and send the cropped image directly to multimodal AI.
- **Scientific PDF Import & Structure**:
  - Range-based streaming via `PDFDataRangeTransport` for large PDFs without loading the entire file into memory.
  - Multi-column layout ordering, metadata extraction (title, authors, abstract, sections, references), full-document search (`Ctrl+F`), and scanned PDF detection with local Tesseract OCR fallback (`tesseract-ocr`).
  - Left sidebar with **TOC**, **Paper**, **Search**, **Notes**, **Math**, and **Memory** tabs.
- **Paper-Aware AI Conversations (RAG)**:
  - Indexes the paper into structure-aware overlapping chunks preserving page numbers and section titles.
  - Hybrid retrieval (BM25 + subword semantic cosine similarity + Reciprocal Rank Fusion + re-ranking).
  - Grounded answers with `[Page X, Section: Y]` citations, explicit refusal when the paper lacks information, `[External knowledge]` labeling, and a collapsible **Sources** passage inspector.
- **11 Specialized Scientific Explanation Modes & Depth Control**:
  - *Simple explanation*, *Technical explanation*, *Mathematical explanation*, *Step-by-step derivation*, *Proof analysis*, *Critical analysis*, *Example generation*, *Conceptual connections*, *Summarization*, *Translation*, and **Socratic Research Mode** (guided one-question-at-a-time reasoning with progressive hints, difficulty adjustment, reveal override, and final understanding assessment).
  - *Concise*, *Balanced*, and *Deep / Rigorous* depth levels; switch modes mid-conversation without losing chat history.
- **Mathematical Equation Intelligence**:
  - Extracts numbered equations, definitions/theorems, cross-references (`Eq. (N)`), and builds a clickable Symbol Dictionary.
  - Interactive **Equation Editor & SymPy Verifier** with live KaTeX preview, algebraic equivalence checks, and numerical substitution—explicitly distinguishing symbolic algebraic verification from formal proof verification.
- **Scientific Figure & Graph Understanding**:
  - Extracts `Figure` / `Table` captions and surrounding referencing paragraphs for snipped figures, separating directly observable visual details from context-inferred or uncertain interpretations.
- **Paper-Specific Reading Memory**:
  - Persists per-paper reading progress (`lastPage`, `maxPageReached`, `sectionsVisited`), unresolved questions, difficult concepts, personal notes, and conversations locally, with a **Welcome back!** resume banner and a per-paper memory enable/disable toggle.

## Quick Start

1. Ensure dependencies are installed (`npm install` and Python 3 with `pypdf`, `sympy`, `pillow`, plus system `poppler-utils` for `pdftotext`/`pdftoppm`; optionally `tesseract-ocr` for scanned PDFs).
2. Launch Smart Reader:
   ```bash
   ./smart-reader.sh
   ```
   Or open a specific paper directly:
   ```bash
   ./smart-reader.sh /path/to/paper.pdf
   ```
3. Click the provider button (gear icon) in the top-right toolbar to configure your AI provider, model, and API key (or export `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `OPENROUTER_API_KEY`).
4. Review **Privacy & Security** in provider settings before using cloud AI. External requests are disabled until explicitly enabled. See [SECURITY.md](SECURITY.md) for data flow, retention, and known limitations.

## Keyboard Shortcuts

- `Ctrl+O`: Open PDF file (or drag & drop a PDF onto the window)
- `Ctrl+B`: Toggle left document sidebar
- `Ctrl+F`: Open PDF search
- `Ctrl+\`: Toggle AI Assistant panel
- `S`: Toggle Area Snip mode
- `Shift + Drag`: Draw an area snip box while in Text mode
- `Esc`: Dismiss the floating ask box

## Testing & Build

```bash
python3 -m unittest discover -s tests -v
node --test tests/test_explanation_modes.cjs
npm run build
```
