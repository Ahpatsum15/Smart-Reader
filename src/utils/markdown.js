import { marked } from 'marked';
import katex from 'katex';

marked.setOptions({
  breaks: true,
  gfm: true
});

function renderKatex(tex, displayMode) {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: false
    });
  } catch {
    return tex;
  }
}

export function renderMarkdownWithMath(rawText) {
  if (!rawText) return '';

  // Protect code blocks first so $ inside code isn't treated as math
  const codeBlocks = [];
  let text = rawText.replace(/```[\s\S]*?```|`[^`\n]+`/g, (match) => {
    const idx = codeBlocks.length;
    codeBlocks.push(match);
    return `@@CODE_BLOCK_${idx}@@`;
  });

  const mathBlocks = [];
  const stashMath = (tex, display) => {
    const idx = mathBlocks.length;
    mathBlocks.push(renderKatex(tex, display));
    return `@@MATH_BLOCK_${idx}@@`;
  };

  // Display math: $$...$$ and \[...\]
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => stashMath(tex, true));
  text = text.replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => stashMath(tex, true));

  // Inline math: \(...\) and $...$
  text = text.replace(/\\\(([\s\S]+?)\\\)/g, (_, tex) => stashMath(tex, false));
  text = text.replace(/\$([^\n$]+?)\$/g, (_, tex) => stashMath(tex, false));

  // Restore code blocks before markdown parsing
  text = text.replace(/@@CODE_BLOCK_(\d+)@@/g, (_, idx) => codeBlocks[Number(idx)]);

  let html = marked.parse(text);

  // Restore rendered KaTeX HTML
  html = html.replace(/@@MATH_BLOCK_(\d+)@@/g, (_, idx) => mathBlocks[Number(idx)]);

  return html;
}
