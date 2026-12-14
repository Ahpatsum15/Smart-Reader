import React, { useState } from 'react';
import { PROVIDERS, getProviderMeta } from '../utils/providers.js';

export default function SettingsModal({ config, onSave, onClose }) {
  const [provider, setProvider] = useState(config?.provider || 'gemini');
  const [providersState, setProvidersState] = useState(() => {
    const initial = {};
    for (const pid of Object.keys(PROVIDERS)) {
      const meta = PROVIDERS[pid];
      const existing = config?.providers?.[pid] || {};
      initial[pid] = {
        apiKey: existing.apiKey || '',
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

  const handleSave = (e) => {
    e.preventDefault();
    onSave({
      provider,
      providers: providersState,
      systemPrompt: systemPrompt.trim()
    });
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form
        className="modal"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={handleSave}
      >
        <h3>AI Provider & Model Settings</h3>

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
            placeholder={meta.keyPlaceholder || 'API key'}
            value={current.apiKey || ''}
            onChange={(e) => updateCurrent({ apiKey: e.target.value })}
            autoFocus={meta.requiresKey}
          />
          {meta.envHint && (
            <span style={{ fontSize: 11.5, color: '#9aa4b8' }}>
              Stored locally in user config. Env var fallback: <code>{meta.envHint}</code>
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
