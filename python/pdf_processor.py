#!/usr/bin/env python3
"""
Scientific PDF processor for Smart Reader.
Uses pypdf + Poppler (pdftotext / pdftoppm) for fast, low-memory, column-aware
extraction, academic structure parsing (title, authors, abstract, sections, references),
page-by-page search with bounding boxes, and scanned-PDF detection with Tesseract OCR fallback.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from pypdf import PdfReader

SECTION_RE = re.compile(
    r"^(?:(?:\d+(?:\.\d+)*|[IVX]+)\s*\.?\s+)?(Abstract|Introduction|Background|Related Work|"
    r"Methods?|Methodology|Approach|Architecture|Experiments?|Evaluation|Results?|"
    r"Discussion|Conclusion|Conclusions|Future Work|Acknowledgments?|Acknowledgements?|References|Bibliography|Appendix)\b",
    re.IGNORECASE,
)

NUMBERED_HEADING_RE = re.compile(r"^(\d+(?:\.\d+){0,2})\s+([A-Z][^\n]{2,90})$")


def has_tesseract_binary():
    return shutil.which("tesseract") is not None


def run_pdftotext_bbox(pdf_path, first_page, last_page):
    """Run Poppler `pdftotext -bbox-layout` for a page range and parse XHTML output."""
    cmd = [
        "pdftotext",
        "-bbox-layout",
        "-f",
        str(first_page),
        "-l",
        str(last_page),
        pdf_path,
        "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0 or not proc.stdout.strip():
        return []
    try:
        root = ET.fromstring(proc.stdout)
    except ET.ParseError:
        return []

    ns = {"x": "http://www.w3.org/1999/xhtml"}
    pages = []
    for page_el in root.findall(".//x:page", ns):
        pw = float(page_el.attrib.get("width", "612") or 612)
        ph = float(page_el.attrib.get("height", "792") or 792)
        blocks = []
        for flow_el in page_el.findall("x:flow", ns):
            for block_el in flow_el.findall("x:block", ns):
                bx0 = float(block_el.attrib.get("xMin", "0"))
                by0 = float(block_el.attrib.get("yMin", "0"))
                bx1 = float(block_el.attrib.get("xMax", "0"))
                by1 = float(block_el.attrib.get("yMax", "0"))
                lines = []
                words = []
                for line_el in block_el.findall("x:line", ns):
                    l_words = []
                    for w_el in line_el.findall("x:word", ns):
                        w_txt = w_el.text or ""
                        if w_txt:
                            l_words.append(w_txt)
                            words.append({
                                "text": w_txt,
                                "x0": float(w_el.attrib.get("xMin", "0")),
                                "y0": float(w_el.attrib.get("yMin", "0")),
                                "x1": float(w_el.attrib.get("xMax", "0")),
                                "y1": float(w_el.attrib.get("yMax", "0")),
                            })
                    if l_words:
                        lines.append(" ".join(l_words))
                text = "\n".join(lines).strip()
                if text:
                    blocks.append({
                        "x0": bx0,
                        "y0": by0,
                        "x1": bx1,
                        "y1": by1,
                        "text": text,
                        "lines": lines,
                        "words": words,
                    })
        pages.append({"width": pw, "height": ph, "blocks": blocks})
    return pages


def sort_blocks_multicolumn(blocks, page_width):
    """Order blocks column-by-column for multi-column academic papers."""
    if not blocks:
        return []

    mid_x = page_width * 0.5
    full_width = []
    left_col = []
    right_col = []

    for b in blocks:
        width = b["x1"] - b["x0"]
        if width > page_width * 0.58 or (b["x0"] < mid_x * 0.75 and b["x1"] > mid_x * 1.25):
            full_width.append(b)
        elif (b["x0"] + b["x1"]) / 2.0 < mid_x:
            left_col.append(b)
        else:
            right_col.append(b)

    if len(left_col) < 2 or len(right_col) < 2:
        return sorted(blocks, key=lambda b: (round(b["y0"], 1), round(b["x0"], 1)))

    col_top = min(b["y0"] for b in (left_col + right_col))
    top_full = sorted([b for b in full_width if b["y0"] <= col_top + 10], key=lambda b: b["y0"])
    bottom_full = sorted([b for b in full_width if b["y0"] > col_top + 10], key=lambda b: b["y0"])
    left_sorted = sorted(left_col, key=lambda b: (b["y0"], b["x0"]))
    right_sorted = sorted(right_col, key=lambda b: (b["y0"], b["x0"]))

    return top_full + left_sorted + right_sorted + bottom_full


def ocr_single_page(pdf_path, page_num):
    """Render one page with pdftoppm and run tesseract CLI on it."""
    if not has_tesseract_binary() or not shutil.which("pdftoppm"):
        return ""
    with tempfile.TemporaryDirectory() as tmpdir:
        prefix = os.path.join(tmpdir, "page")
        subprocess.run(
            ["pdftoppm", "-png", "-r", "200", "-f", str(page_num), "-l", str(page_num), pdf_path, prefix],
            capture_output=True,
            check=False,
        )
        pngs = sorted(f for f in os.listdir(tmpdir) if f.endswith(".png"))
        if not pngs:
            return ""
        img_path = os.path.join(tmpdir, pngs[0])
        proc = subprocess.run(
            ["tesseract", img_path, "stdout"],
            capture_output=True,
            text=True,
            check=False,
        )
        return proc.stdout.strip() if proc.returncode == 0 else ""


def extract_page_text_ordered(pdf_path, page_num, use_ocr=False):
    pages = run_pdftotext_bbox(pdf_path, page_num, page_num)
    text = ""
    if pages:
        p = pages[0]
        ordered = sort_blocks_multicolumn(p["blocks"], p["width"])
        text = "\n\n".join(b["text"] for b in ordered if b["text"]).strip()

    ocr_used = False
    if len(text) < 25 and use_ocr:
        ocr_text = ocr_single_page(pdf_path, page_num)
        if ocr_text:
            text = ocr_text
            ocr_used = True

    return text, ocr_used


def extract_outline_recursive(reader, outline, level=1, out=None):
    if out is None:
        out = []
    for item in outline:
        if isinstance(item, list):
            extract_outline_recursive(reader, item, level + 1, out)
        else:
            title = getattr(item, "title", None) or (item.get("/Title") if isinstance(item, dict) else None)
            if not title:
                continue
            try:
                page_idx = reader.get_destination_page_number(item)
                page_num = max(1, (page_idx or 0) + 1)
            except Exception:
                page_num = 1
            out.append({"level": level, "title": str(title).strip(), "page": page_num})
    return out


def extract_first_page_structure(pdf_path):
    layout_pages = run_pdftotext_bbox(pdf_path, 1, 1)
    text, _ = extract_page_text_ordered(pdf_path, 1, use_ocr=False)
    if not text:
        return {"title": "", "authors": "", "abstract": "", "titleConfidence": "low"}

    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    title = ""
    title_confidence = "low"
    if layout_pages:
        page = layout_pages[0]
        page_height = page["height"] or 792
        candidates = []
        for block in page["blocks"]:
            candidate = re.sub(r"\s+", " ", block["text"]).strip(" -–—")
            lowered = candidate.lower()
            if not 12 <= len(candidate) <= 240 or block["y0"] > page_height * 0.38:
                continue
            if re.search(r"\b(abstract|university|department|institute|proceedings|journal of|arxiv|doi:|received|accepted|copyright|email)\b|@", lowered):
                continue
            words = re.findall(r"[\w'-]+", candidate)
            if len(words) < 3:
                continue
            # A title normally occupies a prominent, early, fairly wide block.
            score = 4.0 - (block["y0"] / page_height) * 5.0
            score += min((block["x1"] - block["x0"]) / page["width"], 0.8)
            score += min(len(words), 18) * 0.035
            if candidate.isupper():
                score -= 0.5
            candidates.append((score, candidate))
        if candidates:
            title = max(candidates, key=lambda item: item[0])[1]
            title_confidence = "medium"
    if not title:
        # Ignore running headers and section labels when layout information is absent.
        title = next((line for line in lines if 12 <= len(line) <= 240 and not SECTION_RE.match(line)), "")
    authors = ""

    abstract_idx = None
    for idx, ln in enumerate(lines):
        if re.match(r"^Abstract\b[:.\-—\s]*", ln, re.IGNORECASE):
            abstract_idx = idx
            break

    if abstract_idx is not None and abstract_idx > 1:
        authors = ", ".join(lines[1:min(abstract_idx, 4)])
    elif len(lines) > 1:
        authors = lines[1]

    abstract = ""
    m = re.search(
        r"(?:^|\n)\s*Abstract\s*[:.\-—]?\s*\n?([\s\S]{40,2200}?)(?=\n\s*(?:\d+\.?\s+Introduction|I\.?\s+Introduction|Keywords|Index Terms)\b|\n\n\n)",
        text,
        re.IGNORECASE,
    )
    if m:
        abstract = re.sub(r"\s+", " ", m.group(1)).strip()

    return {"title": title, "authors": authors, "abstract": abstract, "titleConfidence": title_confidence}


def detect_sections_heuristic(pdf_path, page_count, max_pages_scan=60):
    sections = []
    seen = set()
    limit = min(page_count, max_pages_scan)
    pages = run_pdftotext_bbox(pdf_path, 1, limit)
    for page_idx, p in enumerate(pages):
        for b in p["blocks"]:
            for raw_line in b["lines"]:
                line = raw_line.strip()
                if len(line) < 3 or len(line) > 100:
                    continue
                if SECTION_RE.match(line) or NUMBERED_HEADING_RE.match(line):
                    key = (line.lower(), page_idx + 1)
                    if key not in seen:
                        seen.add(key)
                        sections.append({
                            "title": line,
                            "page": page_idx + 1,
                            "level": 2 if re.match(r"^\d+\.\d+", line) else 1,
                        })
    return sections


def extract_references(reader):
    collecting = False
    ref_buffer = []

    for page in reader.pages:
        try:
            text = page.extract_text() or ""
        except Exception:
            text = ""
        for line in text.splitlines():
            stripped = line.strip()
            if not collecting and re.match(r"^(?:\d+(?:\.\d+)*\.?\s+)?(References|Bibliography)\s*:?\s*$", stripped, re.IGNORECASE):
                collecting = True
                continue
            if collecting:
                if re.match(r"^(Appendix|Supplementary)\b", stripped, re.IGNORECASE):
                    collecting = False
                    break
                if stripped:
                    ref_buffer.append(stripped)

    if not ref_buffer:
        return []

    # Preserve wrapped citations by starting a new entry only at recognizable
    # numbered labels or author/year starts; join continuation lines to the prior one.
    start_re = re.compile(r"^(?:\[\s*\d+\s*\]|\d{1,3}[.)])\s+|^[A-Z][^\n]{1,100}?\(\d{4}[a-z]?\)[.,]?")
    refs = []
    for line in ref_buffer:
        line = re.sub(r"\s+", " ", line).strip()
        if not line:
            continue
        if start_re.match(line) and refs:
            refs.append(line)
        elif refs:
            refs[-1] += " " + line
        elif start_re.match(line):
            refs.append(line)
        elif re.search(r"\b(?:doi\.org/|doi:\s*)10\.\d{4,9}/", line, re.IGNORECASE):
            refs.append(line)
    # Some proceedings use unnumbered entries with no year parentheses.
    if not refs:
        joined = "\n".join(ref_buffer)
        refs = [re.sub(r"\s+", " ", entry).strip() for entry in re.split(r"(?=\[\d+\]\s*)", joined) if len(entry.strip()) > 20]
    return [ref for ref in refs if len(ref) > 20][:80]


def cmd_analyze(pdf_path):
    reader = PdfReader(pdf_path)
    meta = reader.metadata or {}
    page_count = len(reader.pages)
    file_size = os.path.getsize(pdf_path)

    toc = []
    try:
        if reader.outline:
            toc = extract_outline_recursive(reader, reader.outline)
    except Exception:
        toc = []

    first_struct = extract_first_page_structure(pdf_path) if page_count > 0 else {}
    embedded_title = str(meta.get("/Title") or "").strip()
    page_title = first_struct.get("title") or ""
    normalize_title = lambda value: re.sub(r"[^a-z0-9]", "", str(value).lower())
    embedded_norm = normalize_title(embedded_title)
    page_norm = normalize_title(" ".join((p.extract_text() or "") for p in reader.pages[:1]))
    metadata_title_matches_page = bool(embedded_norm and len(embedded_norm) >= 12 and embedded_norm in page_norm)
    if metadata_title_matches_page:
        title, title_source, title_confidence = embedded_title, "PDF metadata confirmed on first page", "high"
    elif page_title:
        title, title_source, title_confidence = page_title, "first-page layout", first_struct.get("titleConfidence", "medium")
    elif embedded_title and len(embedded_title) >= 12 and normalize_title(embedded_title) not in normalize_title(os.path.basename(pdf_path)):
        title, title_source, title_confidence = embedded_title, "PDF metadata (unconfirmed)", "low"
    else:
        title, title_source, title_confidence = os.path.basename(pdf_path), "filename fallback", "low"
    authors = str(meta.get("/Author") or "").strip() or first_struct.get("authors") or ""
    abstract = first_struct.get("abstract") or ""

    first_pages_text = "\n".join((page.extract_text() or "") for page in reader.pages[:3])
    doi_match = re.search(r"(?:https?://(?:dx\.)?doi\.org/|\bdoi\s*:\s*)?(10\.\d{4,9}/[^\s<>\"{}|\\^`]+)", first_pages_text, re.IGNORECASE)
    doi = doi_match.group(1).rstrip(".,;:)") if doi_match else ""
    if not doi:
        doi = str(meta.get("/doi") or meta.get("/DOI") or "").strip()

    sections = toc if toc else detect_sections_heuristic(pdf_path, page_count)
    references = extract_references(reader)

    sample_pages = min(5, page_count)
    scanned_pages = []
    total_chars = 0
    for i in range(sample_pages):
        page_obj = reader.pages[i]
        txt = (page_obj.extract_text() or "").strip()
        total_chars += len(txt)
        has_images = len(getattr(page_obj, "images", []) or []) > 0
        if len(txt) < 30 and has_images:
            scanned_pages.append(i + 1)

    is_scanned = sample_pages > 0 and (len(scanned_pages) >= max(1, sample_pages // 2) or total_chars < 50)

    return {
        "ok": True,
        "metadata": {
            "title": title,
            "titleSource": title_source,
            "titleConfidence": title_confidence,
            "authors": authors,
            "doi": doi,
            "subject": str(meta.get("/Subject") or "").strip(),
            "keywords": str(meta.get("/Keywords") or "").strip(),
            "creator": str(meta.get("/Creator") or "").strip(),
            "producer": str(meta.get("/Producer") or "").strip(),
            "creationDate": str(meta.get("/CreationDate") or "").strip(),
            "pageCount": page_count,
            "fileSize": file_size,
        },
        "abstract": abstract,
        "toc": toc,
        "sections": sections,
        "references": references,
        "isScanned": is_scanned,
        "scannedSamplePages": scanned_pages,
        "ocrAvailable": has_tesseract_binary(),
    }


def cmd_metadata_context(pdf_path):
    """Collect bounded source evidence for AI-assisted bibliographic cleanup."""
    reader = PdfReader(pdf_path)
    page_count = len(reader.pages)
    first_pages = []
    for page_num in range(1, min(page_count, 3) + 1):
        text, _ = extract_page_text_ordered(pdf_path, page_num, use_ocr=False)
        first_pages.append({"page": page_num, "text": text[:5000]})

    outline = []
    try:
        if reader.outline:
            outline = extract_outline_recursive(reader, reader.outline)
    except Exception:
        outline = []
    detected_headings = detect_sections_heuristic(pdf_path, page_count, max_pages_scan=60)
    references = extract_references(reader)
    return {
        "ok": True,
        "pageCount": page_count,
        "embeddedTitle": str((reader.metadata or {}).get("/Title") or "").strip(),
        "firstPages": first_pages,
        "outline": outline[:100],
        "detectedHeadings": detected_headings[:100],
        "references": references[:25],
    }


def cmd_page_text(pdf_path, page_num, use_ocr=False):
    reader = PdfReader(pdf_path)
    total = len(reader.pages)
    p_num = max(1, min(total, int(page_num)))
    text, ocr_used = extract_page_text_ordered(pdf_path, p_num, use_ocr=use_ocr)
    return {
        "ok": True,
        "page": p_num,
        "text": text,
        "ocrUsed": ocr_used,
        "ocrAvailable": has_tesseract_binary(),
    }


def cmd_search(pdf_path, query, max_results=100):
    if not query or not query.strip():
        return {"ok": True, "results": []}

    reader = PdfReader(pdf_path)
    total = len(reader.pages)
    q = query.strip()
    q_lower = q.lower()
    q_tokens = [t for t in re.split(r"\s+", q_lower) if t]
    results = []

    # Process in chunks of 20 pages so memory stays low even on huge PDFs
    chunk_size = 20
    for start in range(1, total + 1, chunk_size):
        end = min(total, start + chunk_size - 1)
        pages = run_pdftotext_bbox(pdf_path, start, end)
        for offset, p in enumerate(pages):
            page_num = start + offset
            pw = p["width"] or 1.0
            ph = p["height"] or 1.0
            all_words = []
            for b in p["blocks"]:
                all_words.extend(b["words"])

            matched_rects = []
            for idx, w in enumerate(all_words):
                if q_tokens and q_tokens[0] in w["text"].lower():
                    # Check multi-word phrase match
                    ok = True
                    span_words = [w]
                    for ti in range(1, len(q_tokens)):
                        if idx + ti >= len(all_words) or q_tokens[ti] not in all_words[idx + ti]["text"].lower():
                            ok = False
                            break
                        span_words.append(all_words[idx + ti])
                    if ok:
                        x0 = min(sw["x0"] for sw in span_words)
                        y0 = min(sw["y0"] for sw in span_words)
                        x1 = max(sw["x1"] for sw in span_words)
                        y1 = max(sw["y1"] for sw in span_words)
                        matched_rects.append({
                            "leftPct": x0 / pw,
                            "topPct": y0 / ph,
                            "widthPct": (x1 - x0) / pw,
                            "heightPct": (y1 - y0) / ph,
                        })

            if not matched_rects:
                continue

            full_text = " ".join(w["text"] for w in all_words)
            pos = full_text.lower().find(q_lower)
            if pos >= 0:
                s_idx = max(0, pos - 45)
                e_idx = min(len(full_text), pos + len(q) + 65)
                snippet = full_text[s_idx:e_idx].strip()
            else:
                snippet = q

            results.append({
                "page": page_num,
                "count": len(matched_rects),
                "snippet": snippet,
                "rects": matched_rects,
            })
            if len(results) >= max_results:
                return {"ok": True, "results": results}

    return {"ok": True, "results": results}


def main():
    if len(sys.argv) < 3:
        print(json.dumps({"ok": False, "error": "Usage: pdf_processor.py <analyze|metadata-context|page-text|search> <pdf_path> [...]"}))
        sys.exit(1)

    cmd = sys.argv[1]
    pdf_path = sys.argv[2]

    try:
        if cmd == "analyze":
            res = cmd_analyze(pdf_path)
        elif cmd == "metadata-context":
            res = cmd_metadata_context(pdf_path)
        elif cmd == "page-text":
            page_num = int(sys.argv[3]) if len(sys.argv) > 3 else 1
            use_ocr = "--ocr" in sys.argv
            res = cmd_page_text(pdf_path, page_num, use_ocr=use_ocr)
        elif cmd == "search":
            query = sys.argv[3] if len(sys.argv) > 3 else ""
            res = cmd_search(pdf_path, query)
        else:
            res = {"ok": False, "error": f"Unknown command: {cmd}"}
        print(json.dumps(res, ensure_ascii=False))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}))
        sys.exit(1)


if __name__ == "__main__":
    main()
