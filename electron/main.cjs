const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { buildSystemPrompt, buildUserText } = require('./promptBuilder.cjs');

const CONFIG_DIR = path.join(app.getPath('userData'));
const CONFIG_PATH = path.join(CONFIG_DIR, 'config.json');
const ANNOTATIONS_DIR = path.join(CONFIG_DIR, 'annotations');
const RAG_INDEX_DIR = path.join(CONFIG_DIR, 'rag_index');
const MEMORY_DIR = path.join(CONFIG_DIR, 'memory');
const PYTHON_SCRIPT = path.join(__dirname, '../python/pdf_processor.py');
const RAG_SCRIPT = path.join(__dirname, '../python/paper_rag.py');
const MATH_FIG_SCRIPT = path.join(__dirname, '../python/math_and_figure.py');

function getPythonBin() {
  const venvPy = path.join(__dirname, '../.venv/bin/python3');
  if (fs.existsSync(venvPy)) return venvPy;
  return 'python3';
}

function runPythonScript(scriptPath, args) {
  return new Promise((resolve, reject) => {
    execFile(
      getPythonBin(),
      [scriptPath, ...args],
      { maxBuffer: 25 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err && !stdout) {
          return reject(new Error(stderr || err.message));
        }
        try {
          const parsed = JSON.parse(stdout);
          if (!parsed.ok) {
            return reject(new Error(parsed.error || 'Python processing failed'));
          }
          resolve(parsed);
        } catch (parseErr) {
          reject(new Error(`Invalid JSON from Python processor: ${stdout || stderr}`));
        }
      }
    );
  });
}

function runPythonPdf(args) {
  return runPythonScript(PYTHON_SCRIPT, args);
}

function ragIndexFileFor(filePath) {
  const hash = crypto.createHash('sha256').update(filePath).digest('hex').slice(0, 24);
  return path.join(RAG_INDEX_DIR, `${hash}.json`);
}

function defaultConfig() {
  return {
    provider: 'gemini',
    systemPrompt:
      'You are an expert research assistant helping the user read an academic paper. Be clear, concise, and mathematically accurate. Use LaTeX ($...$ for inline, $$...$$ for display) when explaining equations.',
    providers: {
      gemini: { apiKey: process.env.GEMINI_API_KEY || '', model: 'gemini-3-flash-preview' },
      openai: { apiKey: process.env.OPENAI_API_KEY || '', model: 'gpt-5-mini' },
      anthropic: { apiKey: process.env.ANTHROPIC_API_KEY || '', model: 'claude-sonnet-4-5' },
      openrouter: { apiKey: process.env.OPENROUTER_API_KEY || '', model: 'google/gemini-3-flash-preview' },
      ollama: { apiKey: '', model: 'llama3.2-vision', baseUrl: 'http://localhost:11434/v1' },
      custom: { apiKey: '', model: 'default', baseUrl: 'http://localhost:8000/v1' }
    }
  };
}

function loadConfig() {
  const base = defaultConfig();
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const saved = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
      // Migrate legacy flat config if present
      if (saved.apiKey && !saved.providers) {
        base.providers.gemini.apiKey = saved.apiKey;
      }
      if (saved.model && !saved.providers) {
        base.providers.gemini.model = saved.model;
      }
      return {
        ...base,
        ...saved,
        providers: {
          ...base.providers,
          ...(saved.providers || {}),
          gemini: { ...base.providers.gemini, ...(saved.providers?.gemini || {}) },
          openai: { ...base.providers.openai, ...(saved.providers?.openai || {}) },
          anthropic: { ...base.providers.anthropic, ...(saved.providers?.anthropic || {}) },
          openrouter: { ...base.providers.openrouter, ...(saved.providers?.openrouter || {}) },
          ollama: { ...base.providers.ollama, ...(saved.providers?.ollama || {}) },
          custom: { ...base.providers.custom, ...(saved.providers?.custom || {}) }
        }
      };
    }
  } catch (err) {
    console.error('Failed to read config:', err);
  }
  return base;
}

function saveConfig(newConfig) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  const current = loadConfig();
  const merged = {
    ...current,
    ...newConfig,
    providers: {
      ...current.providers,
      ...(newConfig.providers || {})
    }
  };
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(merged, null, 2), 'utf-8');
  return merged;
}

// Track open file handles for range-based streaming of large PDFs
const openHandles = new Map();
let nextHandleId = 1;

let mainWindow = null;

function getInitialPdfFromArgs() {
  const args = process.argv.slice(1);
  for (const arg of args) {
    if (arg && !arg.startsWith('-') && arg.toLowerCase().endsWith('.pdf') && fs.existsSync(arg)) {
      return path.resolve(arg);
    }
  }
  return null;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1520,
    height: 940,
    minWidth: 1024,
    minHeight: 660,
    title: 'Smart Reader',
    backgroundColor: '#111318',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  const isDev =
    !app.isPackaged &&
    process.env.ELECTRON_DEV !== '0' &&
    fs.existsSync(path.join(__dirname, '../dist/index.html')) === false;
  if (process.env.VITE_DEV_SERVER_URL || isDev) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.webContents.on('did-finish-load', () => {
    const initialPdf = getInitialPdfFromArgs();
    if (initialPdf) {
      mainWindow.webContents.send('open-pdf-path', initialPdf);
    }
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  for (const fh of openHandles.values()) {
    fh.close().catch(() => {});
  }
  openHandles.clear();
  if (process.platform !== 'darwin') app.quit();
});

// File dialog & range-based PDF streaming
ipcMain.handle('dialog:openPdf', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open Scientific PDF',
    filters: [{ name: 'PDF Files', extensions: ['pdf'] }],
    properties: ['openFile']
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const filePath = result.filePaths[0];
  const stat = await fs.promises.stat(filePath);
  return {
    filePath,
    fileName: path.basename(filePath),
    fileSize: stat.size
  };
});

ipcMain.handle('pdf:statFile', async (_event, filePath) => {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error('PDF file not found');
  }
  const stat = await fs.promises.stat(filePath);
  return {
    filePath,
    fileName: path.basename(filePath),
    fileSize: stat.size
  };
});

ipcMain.handle('pdf:openHandle', async (_event, filePath) => {
  const fh = await fs.promises.open(filePath, 'r');
  const stat = await fh.stat();
  const id = nextHandleId++;
  openHandles.set(id, fh);
  return { handleId: id, fileSize: stat.size };
});

ipcMain.handle('pdf:readRange', async (_event, { handleId, start, end }) => {
  const fh = openHandles.get(handleId);
  if (!fh) throw new Error('PDF file handle closed');
  const length = Math.max(0, end - start);
  const buf = Buffer.allocUnsafe(length);
  const { bytesRead } = await fh.read(buf, 0, length, start);
  return new Uint8Array(buf.buffer, buf.byteOffset, bytesRead);
});

ipcMain.handle('pdf:closeHandle', async (_event, handleId) => {
  const fh = openHandles.get(handleId);
  if (fh) {
    openHandles.delete(handleId);
    await fh.close().catch(() => {});
  }
});

// Scientific PDF Python backend
ipcMain.handle('pdf:analyze', async (_event, filePath) => {
  return runPythonPdf(['analyze', filePath]);
});

ipcMain.handle('pdf:pageText', async (_event, { filePath, page, ocr }) => {
  const args = ['page-text', filePath, String(page)];
  if (ocr) args.push('--ocr');
  return runPythonPdf(args);
});

ipcMain.handle('pdf:search', async (_event, { filePath, query }) => {
  return runPythonPdf(['search', filePath, query]);
});

// Paper-Aware RAG Indexing & Retrieval
ipcMain.handle('rag:index', async (_event, filePath) => {
  if (!filePath) throw new Error('Missing filePath');
  const cachePath = ragIndexFileFor(filePath);
  return runPythonScript(RAG_SCRIPT, ['index', filePath, cachePath]);
});

// Mathematical Equation Intelligence & Figure Context
ipcMain.handle('math:extract', async (_event, filePath) => {
  if (!filePath) throw new Error('Missing filePath');
  return runPythonScript(MATH_FIG_SCRIPT, ['extract-math', filePath]);
});

ipcMain.handle('math:verify', async (_event, { expr, substitutions }) => {
  const args = ['verify-eq', expr || ''];
  if (substitutions) args.push(JSON.stringify(substitutions));
  return runPythonScript(MATH_FIG_SCRIPT, args);
});

ipcMain.handle('figure:context', async (_event, { filePath, page, hint }) => {
  if (!filePath) return { ok: true, captions: [], referencingParagraphs: [] };
  return runPythonScript(MATH_FIG_SCRIPT, ['figure-context', filePath, String(page || 1), hint || '']);
});

// Per-Paper Reading Memory (isolated by filePath hash)
function memoryFileFor(filePath) {
  const hash = crypto.createHash('sha256').update(filePath).digest('hex').slice(0, 24);
  return path.join(MEMORY_DIR, `${hash}.json`);
}

ipcMain.handle('memory:load', async (_event, filePath) => {
  if (!filePath) return null;
  const p = memoryFileFor(filePath);
  try {
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, 'utf-8'));
    }
  } catch (err) {
    console.error('Failed to load reading memory:', err);
  }
  return null;
});

ipcMain.handle('memory:save', async (_event, { filePath, memory }) => {
  if (!filePath || !memory) return;
  fs.mkdirSync(MEMORY_DIR, { recursive: true });
  fs.writeFileSync(memoryFileFor(filePath), JSON.stringify(memory, null, 2), 'utf-8');
});

ipcMain.handle('memory:clear', async (_event, filePath) => {
  if (!filePath) return;
  const p = memoryFileFor(filePath);
  if (fs.existsSync(p)) {
    fs.unlinkSync(p);
  }
});

// Local non-destructive annotations storage per PDF path
function annotationFileFor(filePath) {
  const hash = crypto.createHash('sha256').update(filePath).digest('hex').slice(0, 24);
  return path.join(ANNOTATIONS_DIR, `${hash}.json`);
}

ipcMain.handle('annotations:load', async (_event, filePath) => {
  if (!filePath) return [];
  const p = annotationFileFor(filePath);
  try {
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, 'utf-8'));
    }
  } catch (err) {
    console.error('Failed to load annotations:', err);
  }
  return [];
});

ipcMain.handle('annotations:save', async (_event, { filePath, annotations }) => {
  if (!filePath) return;
  fs.mkdirSync(ANNOTATIONS_DIR, { recursive: true });
  fs.writeFileSync(annotationFileFor(filePath), JSON.stringify(annotations, null, 2), 'utf-8');
});

// Config
ipcMain.handle('config:get', () => loadConfig());
ipcMain.handle('config:save', (_event, cfg) => saveConfig(cfg));

// Multi-Provider AI Handler (uses buildSystemPrompt & buildUserText from ./promptBuilder.cjs)

async function callGemini({ apiKey, model, systemPrompt, history, current }) {
  if (!apiKey) throw new Error('Missing Gemini API key. Open Settings to configure it.');
  const contents = [];

  for (const msg of history) {
    const parts = [];
    if (msg.imageBase64) {
      parts.push({
        inlineData: {
          mimeType: 'image/png',
          data: msg.imageBase64.replace(/^data:image\/\w+;base64,/, '')
        }
      });
    }
    const text = msg.role === 'user' ? buildUserText(msg) : msg.text || '';
    if (text) parts.push({ text });
    if (parts.length > 0) contents.push({ role: msg.role === 'assistant' ? 'model' : 'user', parts });
  }

  const currentParts = [];
  if (current.imageBase64) {
    currentParts.push({
      inlineData: {
        mimeType: 'image/png',
        data: current.imageBase64.replace(/^data:image\/\w+;base64,/, '')
      }
    });
  }
  currentParts.push({ text: buildUserText(current) });
  contents.push({ role: 'user', parts: currentParts });

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: { temperature: 0.3 }
    })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `Gemini API error (${res.status})`);
  return (
    data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('')
      .trim() || 'No response returned.'
  );
}

async function callOpenAICompatible({ baseUrl, apiKey, model, systemPrompt, history, current, extraHeaders = {}, requireKey = true }) {
  if (requireKey && !apiKey) {
    throw new Error('Missing API key for selected provider. Open Settings to configure it.');
  }

  const messages = [{ role: 'system', content: systemPrompt }];
  const toOpenAIContent = (msg, isCurrent = false) => {
    const txt = msg.role === 'assistant' ? msg.text || '' : buildUserText(msg);
    if (msg.imageBase64 && (msg.role === 'user' || isCurrent)) {
      return [
        { type: 'text', text: txt },
        { type: 'image_url', image_url: { url: msg.imageBase64 } }
      ];
    }
    return txt;
  };

  for (const msg of history) {
    messages.push({
      role: msg.role === 'assistant' ? 'assistant' : 'user',
      content: toOpenAIContent(msg)
    });
  }
  messages.push({ role: 'user', content: toOpenAIContent(current, true) });

  const endpoint = `${baseUrl.replace(/\/$/, '')}/chat/completions`;
  const headers = { 'Content-Type': 'application/json', ...extraHeaders };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ model, messages, temperature: 0.3 })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `API error (${res.status})`);
  return data?.choices?.[0]?.message?.content?.trim() || 'No response returned.';
}

async function callAnthropic({ apiKey, model, systemPrompt, history, current }) {
  if (!apiKey) throw new Error('Missing Anthropic API key. Open Settings to configure it.');

  const toAnthropicContent = (msg, isCurrent = false) => {
    const blocks = [];
    if (msg.imageBase64 && (msg.role === 'user' || isCurrent)) {
      blocks.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: 'image/png',
          data: msg.imageBase64.replace(/^data:image\/\w+;base64,/, '')
        }
      });
    }
    const txt = msg.role === 'assistant' ? msg.text || '' : buildUserText(msg);
    if (txt) blocks.push({ type: 'text', text: txt });
    return blocks;
  };

  const messages = [];
  for (const msg of history) {
    messages.push({
      role: msg.role === 'assistant' ? 'assistant' : 'user',
      content: toAnthropicContent(msg)
    });
  }
  messages.push({ role: 'user', content: toAnthropicContent(current, true) });

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      system: systemPrompt,
      messages
    })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `Anthropic API error (${res.status})`);
  return (
    data?.content
      ?.filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('')
      .trim() || 'No response returned.'
  );
}

ipcMain.handle('ai:ask', async (_event, payload) => {
  const config = loadConfig();
  const provider = payload.provider || config.provider || 'gemini';
  const pCfg = config.providers?.[provider] || {};
  const apiKey = (payload.apiKey ?? pCfg.apiKey ?? '').trim();
  const model = (payload.model ?? pCfg.model ?? '').trim();
  const baseSystemPrompt = config.systemPrompt || 'You are a helpful academic paper reading assistant.';
  const modeId = payload.mode || 'general';
  const depthId = payload.depth || 'balanced';
  const hasImage = Boolean(payload.imageBase64 || (payload.extraImages && payload.extraImages.length > 0));
  const systemPrompt = buildSystemPrompt(baseSystemPrompt, modeId, depthId, { hasImage });
  const history = payload.history || [];

  // Retrieve relevant passages from indexed paper if available
  let retrievedPassages = [];
  if (payload.filePath) {
    const indexPath = ragIndexFileFor(payload.filePath);
    if (fs.existsSync(indexPath)) {
      const combinedQuery = [payload.prompt, payload.quoteText].filter(Boolean).join(' ').slice(0, 600);
      try {
        const ragRes = await runPythonScript(RAG_SCRIPT, ['query', indexPath, combinedQuery, '5']);
        retrievedPassages = ragRes.passages || [];
      } catch (err) {
        console.error('RAG query failed:', err);
      }
    }
  }

  // Extract figure captions & referencing paragraphs when an image snip is sent
  let figureContext = null;
  if (hasImage && payload.filePath && payload.page) {
    try {
      figureContext = await runPythonScript(MATH_FIG_SCRIPT, [
        'figure-context',
        payload.filePath,
        String(payload.page),
        payload.prompt || ''
      ]);
    } catch (err) {
      console.error('Figure context extraction failed:', err);
    }
  }

  const enrichedCurrent = {
    ...payload,
    retrievedPassages,
    figureContext
  };

  let answer = '';
  if (provider === 'gemini') {
    answer = await callGemini({
      apiKey,
      model: model || 'gemini-3-flash-preview',
      systemPrompt,
      history,
      current: enrichedCurrent
    });
  } else if (provider === 'openai') {
    answer = await callOpenAICompatible({
      baseUrl: 'https://api.openai.com/v1',
      apiKey,
      model: model || 'gpt-5-mini',
      systemPrompt,
      history,
      current: enrichedCurrent
    });
  } else if (provider === 'anthropic') {
    answer = await callAnthropic({
      apiKey,
      model: model || 'claude-sonnet-4-5',
      systemPrompt,
      history,
      current: enrichedCurrent
    });
  } else if (provider === 'openrouter') {
    answer = await callOpenAICompatible({
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey,
      model: model || 'google/gemini-3-flash-preview',
      systemPrompt,
      history,
      current: enrichedCurrent,
      extraHeaders: { 'HTTP-Referer': 'https://smart-reader.local', 'X-Title': 'Smart Reader' }
    });
  } else if (provider === 'ollama') {
    answer = await callOpenAICompatible({
      baseUrl: pCfg.baseUrl || 'http://localhost:11434/v1',
      apiKey,
      model: model || 'llama3.2-vision',
      systemPrompt,
      history,
      current: enrichedCurrent,
      requireKey: false
    });
  } else {
    answer = await callOpenAICompatible({
      baseUrl: pCfg.baseUrl || 'http://localhost:8000/v1',
      apiKey,
      model: model || 'default',
      systemPrompt,
      history,
      current: enrichedCurrent,
      requireKey: false
    });
  }

  return { answer, provider, model, sources: retrievedPassages };
});
