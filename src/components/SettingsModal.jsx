import React, { useEffect, useState } from 'react';
import { PROVIDERS, getProviderMeta } from '../utils/providers.js';

export default function SettingsModal({ config, onSave, onClose, openDocs = [], onDeleteConversations, onDeleteDocumentData }) {
  const [provider, setProvider] = useState(config?.provider || 'gemini');
  const [tab, setTab] = useState('provider');
  const [saveError, setSaveError] = useState('');
  const [privacyDocs, setPrivacyDocs] = useState(openDocs);
  const [privacy, setPrivacy] = useState(() => ({ processingMode: 'cloud', allowCloudRequests: false, autoDeleteScreenshots: true, documentRetentionDays: 0, conversationRetentionDays: 0, localIndexing: true, providerPermissions: Object.fromEntries(Object.keys(PROVIDERS).map(id => [id, true])), ...(config?.privacy || {}) }));
  const [providersState, setProvidersState] = useState(() => {
    const initial = {};
    for (const pid of Object.keys(PROVIDERS)) {
      const meta = PROVIDERS[pid];
      const existing = config?.providers?.[pid] || {};
      initial[pid] = {
        apiKey: '',
        hasApiKey: Boolean(existing.hasApiKey || existing.apiKey),
        credentialSource: existing.credentialSource || 'none',
        clearApiKey: false,
        model: existing.model || meta.defaultModel,
        baseUrl: existing.baseUrl || meta.defaultBaseUrl || ''
      };
    }
    return initial;
  });

  const [systemPrompt, setSystemPrompt] = useState(
    config?.systemPrompt ||
      'You are an expert research assistant helping the user read an academic paper. Be clear, concise, and mathematically accurate. Use LaTeX ($...$ for inline, $$...$$ for display) when explaining equations.'
  );

  const meta = getProviderMeta(provider);
  const current = providersState[provider] || {};
  const isPresetModel = meta.models.some((m) => m.id === current.model);

  const updateCurrent = (patch) => {
    setProvidersState((prev) => ({
      ...prev,
      [provider]: { ...prev[provider], ...patch }
    }));
  };

  useEffect(() => {
    if (tab !== 'privacy') return;
    window.smartReader?.listPrivacyDocuments().then(indexed => {
      const docs = new Map([...(indexed || []), ...openDocs].map(doc => [doc.filePath, doc]));
      setPrivacyDocs([...docs.values()]);
    }).catch(() => setPrivacyDocs(openDocs));
  }, [tab, openDocs]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaveError('');
    try {
      await onSave({ provider, providers: providersState, privacy, systemPrompt: systemPrompt.trim() });
    } catch (err) { setSaveError(err.message || 'Settings could not be saved'); }
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form
        className="modal"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={handleSave}
      >
        <h3>AI Provider & Model Settings</h3>

        <div className="privacy-tabs"><button type="button" className={`btn ${tab==='provider'?'btn-active':''}`} onClick={()=>setTab('provider')}>Provider</button><button type="button" className={`btn ${tab==='privacy'?'btn-active':''}`} onClick={()=>setTab('privacy')}>Privacy & Security</button></div>
        {saveError && <div className="study-error">{saveError}</div>}

        {tab === 'provider' && <>

        <div className="field">
          <label>Provider</label>
          <select value={provider} onChange={(e) => setProvider(e.target.value)}>
            {Object.values(PROVIDERS).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {meta.hasBaseUrl && (
          <div className="field">
            <label>Base URL</label>
            <input
              type="text"
              placeholder={meta.defaultBaseUrl}
              value={current.baseUrl || ''}
              onChange={(e) => updateCurrent({ baseUrl: e.target.value })}
            />
          </div>
        )}

        <div className="field">
          <label>
            API Key {!meta.requiresKey && <span style={{ color: '#6c768a' }}>(optional)</span>}
          </label>
          <input
            type="password"
            placeholder={current.credentialSource === 'environment' ? 'Provided by environment; leave blank to use it' : current.hasApiKey ? 'Saved in OS credential storage; leave blank to keep it' : meta.keyPlaceholder || 'API key'}
            value={current.apiKey || ''}
            onChange={(e) => updateCurrent({ apiKey: e.target.value, clearApiKey: false })}
            autoFocus={meta.requiresKey}
          />
          {current.hasApiKey && current.credentialSource !== 'environment' && <button type="button" className="btn" onClick={()=>updateCurrent({apiKey:'',hasApiKey:false,clearApiKey:true})}>Clear saved key</button>}
          {meta.envHint && (
            <span style={{ fontSize: 11.5, color: '#9aa4b8' }}>
              Saved with the operating system credential store when available. Environment variable: <code>{meta.envHint}</code>
            </span>
          )}
        </div>

        {meta.models.length > 0 && (
          <div className="field">
            <label>Model</label>
            <select
              value={isPresetModel ? current.model : '__custom__'}
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  updateCurrent({ model: e.target.value });
                }
              }}
            >
              {meta.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} ({m.id})
                </option>
              ))}
              {!isPresetModel && <option value="__custom__">Custom: {current.model}</option>}
            </select>
          </div>
        )}

        <div className="field">
          <label>Model ID (override or custom)</label>
          <input
            type="text"
            placeholder={meta.defaultModel}
            value={current.model || ''}
            onChange={(e) => updateCurrent({ model: e.target.value })}
          />
        </div>
        </>}

        {tab === 'privacy' && <div className="privacy-settings">
          <div className="field"><label>Processing mode</label><select value={privacy.processingMode} onChange={e=>setPrivacy({...privacy,processingMode:e.target.value})}><option value="cloud">Cloud allowed by explicit permission</option><option value="local-only">Local-only providers</option></select></div>
          <label className="privacy-check"><input type="checkbox" checked={Boolean(privacy.allowCloudRequests)} onChange={e=>setPrivacy({...privacy,allowCloudRequests:e.target.checked})}/><span><b>Allow external AI requests</b><small>When enabled, the selected provider can receive your prompt, highlighted text, relevant indexed passages, conversation history, and any selected image snip. Extracted DOI values may also be sent to Crossref for bibliographic verification. The original PDF file is not uploaded by the AI request handler.</small></span></label>
          <p className="privacy-limitations">Zotero Web API sync sends your Zotero user ID and API key to Zotero; note export sends the selected note content. Local Zotero SQLite reading does not use the web API.</p>
          <label className="privacy-check"><input type="checkbox" checked={Boolean(privacy.autoDeleteScreenshots)} onChange={e=>setPrivacy({...privacy,autoDeleteScreenshots:e.target.checked})}/><span><b>Automatically delete screenshot data from local history</b><small>Snips are sent only if you submit them; when enabled, image data is removed from saved conversations and annotations.</small></span></label>
          <label className="privacy-check"><input type="checkbox" checked={Boolean(privacy.localIndexing)} onChange={e=>setPrivacy({...privacy,localIndexing:e.target.checked})}/><span><b>Local paper indexing</b><small>Build local retrieval indexes for cross-page and cross-paper search. Turning this off removes existing paper indexes.</small></span></label>
          <div className="field"><label>Document extracted-data retention</label><select value={privacy.documentRetentionDays} onChange={e=>setPrivacy({...privacy,documentRetentionDays:Number(e.target.value)})}><option value={0}>Keep until deleted</option><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option></select></div>
          <div className="field"><label>Conversation retention</label><select value={privacy.conversationRetentionDays} onChange={e=>setPrivacy({...privacy,conversationRetentionDays:Number(e.target.value)})}><option value={0}>Keep until deleted</option><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option></select></div>
          <div className="privacy-permissions"><b>Provider permissions</b>{Object.entries(PROVIDERS).map(([id,p])=><label key={id}><input type="checkbox" checked={privacy.providerPermissions?.[id] !== false} onChange={e=>setPrivacy({...privacy,providerPermissions:{...privacy.providerPermissions,[id]:e.target.checked}})}/>{p.name}</label>)}<label><input type="checkbox" checked={privacy.providerPermissions?.zoteroWeb !== false} onChange={e=>setPrivacy({...privacy,providerPermissions:{...privacy.providerPermissions,zoteroWeb:e.target.checked}})}/>Zotero Web API</label></div>
          <div className="privacy-data-controls"><b>Delete local data</b><p>Deleting extracted data removes local indexes, reading memory, annotations, linked notes, and study items. It does not delete the original PDF file.</p>{privacyDocs.map(d=><button type="button" className="btn" key={d.filePath} onClick={async()=>{const deleted=await onDeleteDocumentData?.(d);if(deleted)setPrivacyDocs(prev=>prev.filter(item=>item.filePath!==d.filePath));}}>{d.title || d.fileName || d.filePath}: delete local data</button>)}<button type="button" className="btn" onClick={onDeleteConversations}>Delete all saved conversations</button></div>
          <p className="privacy-limitations">Security limits: local files remain accessible to your OS account and backups. Local-only processing requires a loopback Ollama/custom endpoint. Imported text and images are untrusted; prompt-injection defenses are best-effort. Cloud providers may retain submitted data under their own terms.</p>
        </div>}

        <div className="field">
          <label>Assistant Instructions</label>
          <textarea
            rows={3}
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
          />
        </div>

        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save Settings
          </button>
        </div>
      </form>
    </div>
  );
}
