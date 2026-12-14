const test = require('node:test');
const assert = require('node:assert/strict');
const modesData = require('../shared/explanationModes.json');
const {
  GROUNDING_RULES,
  buildSystemPrompt,
  buildUserText
} = require('../electron/promptBuilder.cjs');

const REQUIRED_MODE_IDS = [
  'simple',
  'technical',
  'mathematical',
  'derivation',
  'proof_analysis',
  'critical_analysis',
  'example',
  'connections',
  'summarize',
  'translate'
];

test('all 10 specialized explanation modes and 3 depths exist', () => {
  const ids = new Set(modesData.modes.map((m) => m.id));
  for (const reqId of REQUIRED_MODE_IDS) {
    assert.ok(ids.has(reqId), `Missing mode: ${reqId}`);
  }
  assert.deepEqual(
    modesData.depths.map((d) => d.id),
    ['concise', 'balanced', 'deep']
  );
});

test('each mode builds a structured system prompt with grounding rules and depth', () => {
  for (const modeId of REQUIRED_MODE_IDS) {
    for (const depth of ['concise', 'balanced', 'deep']) {
      const prompt = buildSystemPrompt('Base assistant', modeId, depth);
      assert.ok(prompt.includes('GROUNDING & CITATION RULES'), `${modeId} missing grounding`);
      assert.ok(prompt.includes('DEPTH:'), `${modeId}/${depth} missing depth instruction`);
    }
  }

  const mathPrompt = buildSystemPrompt('', 'mathematical', 'deep');
  assert.match(mathPrompt, /Notation/i);
  assert.match(mathPrompt, /Assumptions/i);

  const derivePrompt = buildSystemPrompt('', 'derivation', 'deep');
  assert.match(derivePrompt, /Reconstructed Steps/i);
  assert.match(derivePrompt, /Justification/i);

  const proofPrompt = buildSystemPrompt('', 'proof_analysis', 'deep');
  for (const section of [
    'Theorem',
    'Assumptions',
    'Proof Strategy',
    'Intermediate Lemmas',
    'Logical Dependencies',
    'Potential Gaps'
  ]) {
    assert.ok(proofPrompt.includes(section), `Proof analysis missing ${section}`);
  }

  const critPrompt = buildSystemPrompt('', 'critical_analysis', 'balanced');
  assert.match(critPrompt, /WITHOUT automatically treating the authors' claims as incorrect/i);
});

test('buildUserText combines selection, retrieved passages, mode, and depth', () => {
  const userText = buildUserText({
    paperTitle: 'Attention Is All You Need',
    page: 4,
    mode: 'derivation',
    depth: 'deep',
    quoteText: 'Attention(Q, K, V) = softmax(QK^T / sqrt(d_k)) V',
    retrievedPassages: [
      { page: 4, section: '3.2.1 Scaled Dot-Product Attention', text: 'We scale the dot products by 1/sqrt(d_k).' }
    ],
    prompt: ''
  });

  assert.match(userText, /Requested Mode: Step-by-step derivation/);
  assert.match(userText, /Requested Depth: Deep \/ Rigorous/);
  assert.match(userText, /Highlighted excerpt:/);
  assert.match(userText, /\[Passage 1 \| Page 4 \| Section: 3\.2\.1 Scaled Dot-Product Attention\]/);
  assert.match(userText, /User request: Provide a complete step-by-step derivation/);
});
