export const PROVIDERS = {
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    requiresKey: true,
    keyPlaceholder: 'AIza...',
    envHint: 'GEMINI_API_KEY',
    defaultModel: 'gemini-3-flash-preview',
    models: [
      { id: 'gemini-3-pro-preview', label: 'Gemini 3 Pro (Preview)' },
      { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash (Preview)' },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
      { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash Lite' }
    ]
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    requiresKey: true,
    keyPlaceholder: 'sk-...',
    envHint: 'OPENAI_API_KEY',
    defaultModel: 'gpt-5-mini',
    models: [
      { id: 'gpt-5', label: 'GPT-5' },
      { id: 'gpt-5-mini', label: 'GPT-5 Mini' },
      { id: 'gpt-4.1', label: 'GPT-4.1' },
      { id: 'o4-mini', label: 'o4-mini (Reasoning)' },
      { id: 'gpt-4o', label: 'GPT-4o' }
    ]
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic Claude',
    requiresKey: true,
    keyPlaceholder: 'sk-ant-...',
    envHint: 'ANTHROPIC_API_KEY',
    defaultModel: 'claude-sonnet-4-5',
    models: [
      { id: 'claude-sonnet-4-5', label: 'Claude Sonnet 4.5' },
      { id: 'claude-opus-4-5', label: 'Claude Opus 4.5' },
      { id: 'claude-haiku-4-5', label: 'Claude Haiku 4.5' },
      { id: 'claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet' }
    ]
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    requiresKey: true,
    keyPlaceholder: 'sk-or-...',
    envHint: 'OPENROUTER_API_KEY',
    defaultModel: 'google/gemini-3-flash-preview',
    models: [
      { id: 'google/gemini-3-pro-preview', label: 'Gemini 3 Pro (via OpenRouter)' },
      { id: 'google/gemini-3-flash-preview', label: 'Gemini 3 Flash (via OpenRouter)' },
      { id: 'anthropic/claude-sonnet-4.5', label: 'Claude Sonnet 4.5 (via OpenRouter)' },
      { id: 'openai/gpt-5', label: 'GPT-5 (via OpenRouter)' },
      { id: 'deepseek/deepseek-r1', label: 'DeepSeek R1' }
    ]
  },
  ollama: {
    id: 'ollama',
    name: 'Ollama (Local)',
    requiresKey: false,
    hasBaseUrl: true,
    defaultBaseUrl: 'http://localhost:11434/v1',
    defaultModel: 'llama3.2-vision',
    models: [
      { id: 'llama3.2-vision', label: 'Llama 3.2 Vision (Multimodal)' },
      { id: 'qwen2.5:14b', label: 'Qwen 2.5 14B' },
      { id: 'gemma3:12b', label: 'Gemma 3 12B' },
      { id: 'deepseek-r1:14b', label: 'DeepSeek R1 14B' }
    ]
  },
  custom: {
    id: 'custom',
    name: 'Custom OpenAI-Compatible',
    requiresKey: false,
    hasBaseUrl: true,
    defaultBaseUrl: 'http://localhost:8000/v1',
    keyPlaceholder: 'Optional API key',
    defaultModel: 'default',
    models: []
  }
};

export function getProviderMeta(providerId) {
  return PROVIDERS[providerId] || PROVIDERS.gemini;
}
