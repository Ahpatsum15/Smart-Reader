const modesData = require('../shared/explanationModes.json');

const GROUNDING_RULES = `
GROUNDING & CITATION RULES:
1. Base your answer primarily on the provided paper passages, highlighted excerpt, and image snip.
2. Cite exact page numbers and section titles inline like [Page X, Section: Y] for every claim from the paper.
3. NEVER fabricate citations, page numbers, section titles, or experimental results.
4. If the provided paper passages do not contain enough information to answer the question, explicitly state: "The paper does not contain enough information to answer this."
5. Clearly separate paper facts (cited with [Page X, Section: Y]) from any external background explanation (explicitly prefix external explanation with "[External knowledge]").
`.trim();

const FIGURE_RULES = `
SCIENTIFIC FIGURE & GRAPH RULES:
When analyzing any figure, plot, table, or diagram image:
1. Explicitly separate:
   - **Directly Observable**: axes, labels, legends, trends, table entries, or diagram nodes actually visible in the image.
   - **Inferred from Context**: meaning supported by the figure caption and surrounding paper text [Page X, Section: Y].
   - **Uncertain / Not Readable**: anything blurry, unlabeled, or ambiguous.
2. NEVER invent or guess exact numerical values from a graph if tick labels or data labels are not clearly readable.
3. Connect the visual findings to the paper's claims or conclusions.
`.trim();

const EQUATION_RULES = `
MATHEMATICAL EQUATION INTELLIGENCE RULES:
1. If an image of an equation is provided, transcribe it into clean LaTeX first.
2. Explicitly distinguish **symbolic verification** (algebraic/calculus equivalence checked via SymPy) from **formal proof verification**.
3. NEVER claim an equation is mathematically valid or proved merely because it looks plausible.
`.trim();

function getModeConfig(modeId) {
  return modesData.modes.find((m) => m.id === modeId) || modesData.modes[0];
}

function getDepthConfig(depthId) {
  return modesData.depths.find((d) => d.id === depthId) || modesData.depths[1];
}

function buildSystemPrompt(baseSystemPrompt, modeId = 'general', depthId = 'balanced', options = {}) {
  const mode = getModeConfig(modeId);
  const depth = getDepthConfig(depthId);
  const parts = [
    baseSystemPrompt || 'You are an expert academic paper reading assistant.',
    mode.instruction,
    depth.instruction,
    GROUNDING_RULES
  ];
  if (options.hasImage || modeId === 'figure_analysis') {
    parts.push(FIGURE_RULES);
  }
  if (modeId === 'mathematical' || modeId === 'derivation' || modeId === 'proof_analysis') {
    parts.push(EQUATION_RULES);
  }
  return parts.filter(Boolean).join('\n\n');
}

function buildUserText(msg) {
  let text = '';
  if (msg.paperTitle) text += `Paper: ${msg.paperTitle}\n`;
  if (msg.page) text += `Current Page: ${msg.page}\n`;
  if (msg.mode && msg.mode !== 'general') {
    const mode = getModeConfig(msg.mode);
    text += `Requested Mode: ${mode.label}\n`;
  }
  if (msg.depth) {
    const depth = getDepthConfig(msg.depth);
    text += `Requested Depth: ${depth.label}\n`;
  }
  if (msg.quoteText) text += `\nHighlighted excerpt:\n"""\n${msg.quoteText}\n"""\n`;
  if (msg.pageContext && !msg.imageBase64) {
    text += `\nSurrounding page context:\n"""\n${msg.pageContext.slice(0, 2500)}\n"""\n`;
  }
  if (msg.figureContext) {
    if (msg.figureContext.captions && msg.figureContext.captions.length > 0) {
      text += `\nExtracted Figure/Table Captions on Page ${msg.figureContext.page}:\n`;
      msg.figureContext.captions.forEach((c) => {
        text += `- [${c.label}]: ${c.caption}\n`;
      });
    }
    if (msg.figureContext.referencingParagraphs && msg.figureContext.referencingParagraphs.length > 0) {
      text += `\nParagraphs referencing this figure/table:\n`;
      msg.figureContext.referencingParagraphs.forEach((rp) => {
        text += `[Page ${rp.page} | ${rp.ref}]: ${rp.text}\n`;
      });
    }
  }
  if (msg.retrievedPassages && msg.retrievedPassages.length > 0) {
    text += `\nRetrieved relevant passages from the paper:\n`;
    msg.retrievedPassages.forEach((p, i) => {
      text += `\n[Passage ${i + 1} | Page ${p.page} | Section: ${p.section}]\n${p.text}\n`;
    });
  }
  const userRequest = (msg.prompt || msg.text || '').trim() || getModeConfig(msg.mode).defaultPrompt;
  text += `\nUser request: ${userRequest}`;
  return text.trim();
}

module.exports = {
  GROUNDING_RULES,
  getModeConfig,
  getDepthConfig,
  buildSystemPrompt,
  buildUserText
};
