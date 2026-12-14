#!/usr/bin/env python3
"""
End-to-end tests for Smart Reader's scientific PDF processor:
1. Academic paper metadata, title, authors, abstract, sections, references
2. Multi-column academic layout reading order
3. Mathematical paper symbols & search
4. Scanned (image-only) PDF detection
5. Large document (60 pages) analysis & search performance
"""

import io
import os
import sys
import tempfile
import time
import unittest
from PIL import Image
from pypdf import PdfWriter

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "../python"))
import pdf_processor  # noqa: E402


def escape_pdf_text(s):
    return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def make_text_pdf(pages_ops, metadata=None):
    """
    Create a valid PDF from a list of per-page drawing commands:
    each item in pages_ops is a list of (x, y, font_size, text).
    """
    writer = PdfWriter()
    if metadata:
        writer.add_metadata(metadata)

    for ops in pages_ops:
        page = writer.add_blank_page(width=612, height=792)
        stream_lines = ["BT"]
        for x, y, size, txt in ops:
            stream_lines.append(f"/F1 {size} Tf")
            stream_lines.append(f"1 0 0 1 {x} {y} Tm")
            stream_lines.append(f"({escape_pdf_text(txt)}) Tj")
        stream_lines.append("ET")
        content = "\n".join(stream_lines).encode("latin-1", errors="replace")

        from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

        font_dict = DictionaryObject({
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
        })
        resources = DictionaryObject({
            NameObject("/Font"): DictionaryObject({NameObject("/F1"): font_dict})
        })
        page[NameObject("/Resources")] = resources

        stream_obj = DecodedStreamObject()
        stream_obj.set_data(content)
        page[NameObject("/Contents")] = writer._add_object(stream_obj)

    tmp = tempfile.NamedTemporaryFile(suffix=".pdf", delete=False)
    writer.write(tmp)
    tmp.close()
    return tmp.name


def make_scanned_pdf(num_pages=2):
    """Create an image-only PDF (no selectable text) to simulate a scanned paper."""
    writer = PdfWriter()
    for _ in range(num_pages):
        img = Image.new("RGB", (600, 800), color=(245, 245, 245))
        buf = io.BytesIO()
        img.save(buf, format="PDF")
        buf.seek(0)
        from pypdf import PdfReader
        img_reader = PdfReader(buf)
        writer.add_page(img_reader.pages[0])

    tmp = tempfile.NamedTemporaryFile(suffix=".pdf", delete=False)
    writer.write(tmp)
    tmp.close()
    return tmp.name


class TestScientificPdfProcessor(unittest.TestCase):
    def setUp(self):
        self.temp_files = []

    def tearDown(self):
        for p in self.temp_files:
            if os.path.exists(p):
                os.unlink(p)

    def test_academic_paper_metadata_and_structure(self):
        pages = [
            [
                (72, 740, 18, "Attention Is All You Need Test"),
                (72, 715, 11, "Ashish Vaswani, Noam Shazeer"),
                (72, 690, 12, "Abstract"),
                (72, 672, 10, "We propose a new simple network architecture based solely on attention mechanisms."),
                (72, 640, 13, "1. Introduction"),
                (72, 622, 10, "Recurrent neural networks have been firmly established in sequence modeling."),
            ],
            [
                (72, 740, 13, "2. Methodology"),
                (72, 720, 10, "Scaled Dot-Product Attention computes weights from queries and keys."),
                (72, 680, 13, "References"),
                (72, 660, 10, "[1] Bahdanau et al. Neural machine translation by jointly learning to align. 2015."),
                (72, 642, 10, "[2] Hochreiter and Schmidhuber. Long short-term memory. Neural computation, 1997."),
            ],
        ]
        pdf_path = make_text_pdf(
            pages,
            metadata={"/Title": "Attention Is All You Need Test", "/Author": "Vaswani et al."},
        )
        self.temp_files.append(pdf_path)

        res = pdf_processor.cmd_analyze(pdf_path)
        self.assertTrue(res["ok"])
        self.assertEqual(res["metadata"]["title"], "Attention Is All You Need Test")
        self.assertEqual(res["metadata"]["authors"], "Vaswani et al.")
        self.assertEqual(res["metadata"]["pageCount"], 2)
        self.assertIn("attention mechanisms", res["abstract"])
        self.assertFalse(res["isScanned"])
        section_titles = [s["title"] for s in res["sections"]]
        self.assertTrue(any("Introduction" in t for t in section_titles))
        self.assertTrue(any("Methodology" in t for t in section_titles))
        self.assertGreaterEqual(len(res["references"]), 2)

    def test_multicolumn_layout_order(self):
        pages = [
            [
                # Full-width title
                (72, 750, 16, "Multi-Column Scientific Paper"),
                # Left column blocks (x=60..260)
                (60, 680, 10, "LEFT_COL_TOP first paragraph"),
                (60, 640, 10, "LEFT_COL_MID second paragraph"),
                (60, 600, 10, "LEFT_COL_BOT third paragraph"),
                # Right column blocks (x=330..540)
                (330, 680, 10, "RIGHT_COL_TOP fourth paragraph"),
                (330, 640, 10, "RIGHT_COL_MID fifth paragraph"),
                (330, 600, 10, "RIGHT_COL_BOT sixth paragraph"),
            ]
        ]
        pdf_path = make_text_pdf(pages)
        self.temp_files.append(pdf_path)

        res = pdf_processor.cmd_page_text(pdf_path, 1)
        text = res["text"]
        self.assertLess(text.index("LEFT_COL_BOT"), text.index("RIGHT_COL_TOP"))

    def test_mathematical_paper_and_search(self):
        pages = [
            [
                (72, 720, 12, "3. Mathematical Formulation"),
                (72, 690, 10, "Loss L(theta) = sum_i || y_i - f(x_i; theta) ||^2 + lambda ||theta||_2^2"),
                (72, 660, 10, "Gradient descent updates theta <- theta - eta * grad L(theta)."),
            ]
        ]
        pdf_path = make_text_pdf(pages)
        self.temp_files.append(pdf_path)

        search_res = pdf_processor.cmd_search(pdf_path, "Gradient descent")
        self.assertTrue(search_res["ok"])
        self.assertEqual(len(search_res["results"]), 1)
        self.assertEqual(search_res["results"][0]["page"], 1)
        self.assertGreater(len(search_res["results"][0]["rects"]), 0)

    def test_scanned_pdf_detection(self):
        pdf_path = make_scanned_pdf(num_pages=2)
        self.temp_files.append(pdf_path)

        res = pdf_processor.cmd_analyze(pdf_path)
        self.assertTrue(res["ok"])
        self.assertTrue(res["isScanned"])
        self.assertEqual(res["metadata"]["pageCount"], 2)

    def test_large_document_performance(self):
        pages = [
            [(72, 720, 10, f"Page {i + 1} content about transformer scaling laws.")]
            for i in range(60)
        ]
        pages[45].append((72, 680, 10, "Needle token: QUANTUM_SCALING_BENCHMARK"))
        pdf_path = make_text_pdf(pages)
        self.temp_files.append(pdf_path)

        t0 = time.time()
        analyze_res = pdf_processor.cmd_analyze(pdf_path)
        search_res = pdf_processor.cmd_search(pdf_path, "QUANTUM_SCALING_BENCHMARK")
        elapsed = time.time() - t0

        self.assertEqual(analyze_res["metadata"]["pageCount"], 60)
        self.assertEqual(len(search_res["results"]), 1)
        self.assertEqual(search_res["results"][0]["page"], 46)
        self.assertLess(elapsed, 10.0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
