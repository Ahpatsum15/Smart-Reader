const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('smartReader', {
  openPdfDialog: () => ipcRenderer.invoke('dialog:openPdf'),
  statPdfFile: (filePath) => ipcRenderer.invoke('pdf:statFile', filePath),
  openPdfHandle: (filePath) => ipcRenderer.invoke('pdf:openHandle', filePath),
  readPdfRange: (args) => ipcRenderer.invoke('pdf:readRange', args),
  closePdfHandle: (handleId) => ipcRenderer.invoke('pdf:closeHandle', handleId),

  analyzePdf: (filePath) => ipcRenderer.invoke('pdf:analyze', filePath),
  indexPaperRag: (filePath) => ipcRenderer.invoke('rag:index', filePath),
  extractMath: (filePath) => ipcRenderer.invoke('math:extract', filePath),
  verifyEquation: (args) => ipcRenderer.invoke('math:verify', args),
  getFigureContext: (args) => ipcRenderer.invoke('figure:context', args),
  loadMemory: (filePath) => ipcRenderer.invoke('memory:load', filePath),
  saveMemory: (args) => ipcRenderer.invoke('memory:save', args),
  clearMemory: (filePath) => ipcRenderer.invoke('memory:clear', filePath),
  getPageText: (args) => ipcRenderer.invoke('pdf:pageText', args),
  searchPdf: (args) => ipcRenderer.invoke('pdf:search', args),

  loadAnnotations: (filePath) => ipcRenderer.invoke('annotations:load', filePath),
  saveAnnotations: (args) => ipcRenderer.invoke('annotations:save', args),

  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (cfg) => ipcRenderer.invoke('config:save', cfg),
  askAI: (payload) => ipcRenderer.invoke('ai:ask', payload),

  onOpenPdfPath: (cb) => {
    const listener = (_event, filePath) => cb(filePath);
    ipcRenderer.on('open-pdf-path', listener);
    return () => ipcRenderer.removeListener('open-pdf-path', listener);
  }
});
