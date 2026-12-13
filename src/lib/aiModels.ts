export type AiModelProvider = 'gemini' | 'custom-api';
export type AiModelCapability = 'general' | 'speech';

export interface AiChatModelConfig {
  id: string;
  label: string;
  modelId: string;
  provider: AiModelProvider;
  capability?: AiModelCapability;
  endpointUrl?: string;
  systemPrompt?: string;
  isBuiltIn?: boolean;
}

export interface ChatTurnMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ActiveAiRoutingPayload {
  provider: AiModelProvider;
  modelId: string;
  endpointUrl?: string;
  systemPrompt?: string;
  speechProvider: AiModelProvider;
  speechModelId: string;
  speechEndpointUrl?: string;
}

export const CUSTOM_AI_MODELS_STORAGE_KEY = 'kestrel_custom_ai_models';
export const SELECTED_AI_MODEL_STORAGE_KEY = 'kestrel_selected_ai_model_id';
export const SELECTED_SPEECH_MODEL_STORAGE_KEY = 'kestrel_selected_speech_ai_model_id';

export const BUILT_IN_AI_MODELS: AiChatModelConfig[] = [
  {
    id: 'builtin_gemini_hydrogen',
    label: 'Gemini 4 Hydrogen (Default)',
    modelId: 'gemini-4-hydrogen',
    provider: 'gemini',
    capability: 'general',
    systemPrompt:
      'You are Kestrel CRM Copilot, an experienced small-business revenue and sales operations advisor. Give crisp, actionable answers grounded in provided CRM context.',
    isBuiltIn: true,
  },
  {
    id: 'builtin_gemini_flash_lite',
    label: 'Gemini 3.1 Flash Lite',
    modelId: 'gemini-3.1-flash-lite',
    provider: 'gemini',
    capability: 'general',
    systemPrompt:
      'You are Kestrel CRM Copilot. Keep answers concise, accurate, and ready for fast daily sales execution.',
    isBuiltIn: true,
  },
];

export const BUILT_IN_SPEECH_MODELS: AiChatModelConfig[] = [
  {
    id: 'builtin_gemini_transcribe',
    label: 'Gemini 3.5 Transcribe (Speech-to-Text)',
    modelId: 'gemini-3.5-transcribe',
    provider: 'gemini',
    capability: 'speech',
    isBuiltIn: true,
  },
];

export const DEPRECATED_GEMINI_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-1.5-flash-8b',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
  'gemini-2.0-flash-lite',
]);

export function validateCustomModelInput(input: {
  label: string;
  modelId: string;
  provider: AiModelProvider;
  capability?: AiModelCapability;
  endpointUrl?: string;
  systemPrompt?: string;
}): { ok: true; model: AiChatModelConfig } | { ok: false; error: string } {
  const label = input.label.trim().slice(0, 60);
  const modelId = input.modelId.trim().slice(0, 120);
  const provider: AiModelProvider = input.provider === 'custom-api' ? 'custom-api' : 'gemini';
  const capability: AiModelCapability = input.capability === 'speech' ? 'speech' : 'general';
  const endpointUrl = (input.endpointUrl || '').trim().slice(0, 300);
  const systemPrompt = (input.systemPrompt || '').trim().slice(0, 1000);

  if (!label || label.length < 2) {
    return { ok: false, error: 'Please enter a display name (at least 2 characters).' };
  }
  if (!modelId || !/^[A-Za-z0-9._:/-]{2,120}$/.test(modelId)) {
    return {
      ok: false,
      error: 'Model ID must be 2–120 characters (letters, numbers, ".", "_", "-", ":", or "/").',
    };
  }
  if (provider === 'gemini' && DEPRECATED_GEMINI_MODELS.has(modelId.toLowerCase())) {
    return {
      ok: false,
      error: `"${modelId}" is deprecated. Use an active model such as "gemini-4-hydrogen" or "gemini-3.1-flash-lite".`,
    };
  }
  if (endpointUrl) {
    if (provider !== 'custom-api') {
      return {
        ok: false,
        error: 'Custom endpoint URL applies only to Custom OpenAI-Compatible API models.',
      };
    }
    try {
      const parsed = new URL(endpointUrl);
      if (parsed.protocol !== 'https:') {
        return {
          ok: false,
          error: 'Custom endpoint URL must start with https://',
        };
      }
      if (parsed.username || parsed.password) {
        return {
          ok: false,
          error: 'Do not embed credentials in the endpoint URL. Use Settings -> Secrets for API keys.',
        };
      }
    } catch {
      return { ok: false, error: 'Please enter a valid HTTPS endpoint URL.' };
    }
  }

  return {
    ok: true,
    model: {
      id: `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      label,
      modelId,
      provider,
      capability,
      ...(endpointUrl ? { endpointUrl } : {}),
      ...(systemPrompt ? { systemPrompt } : {}),
      isBuiltIn: false,
    },
  };
}

export function loadSavedCustomModels(options?: { isDemoMode?: boolean }): AiChatModelConfig[] {
  if (typeof window === 'undefined' || options?.isDemoMode) return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_AI_MODELS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is AiChatModelConfig =>
          Boolean(m) &&
          typeof m.id === 'string' &&
          typeof m.label === 'string' &&
          typeof m.modelId === 'string' &&
          (m.provider === 'gemini' || m.provider === 'custom-api')
      )
      .slice(0, 25)
      .map((m) => ({
        id: m.id,
        label: m.label.slice(0, 60),
        modelId: m.modelId.slice(0, 120),
        provider: m.provider,
        capability: m.capability === 'speech' ? 'speech' : 'general',
        endpointUrl: typeof m.endpointUrl === 'string' ? m.endpointUrl.slice(0, 300) : undefined,
        systemPrompt: typeof m.systemPrompt === 'string' ? m.systemPrompt.slice(0, 1000) : undefined,
        isBuiltIn: false,
      }));
  } catch {
    return [];
  }
}

export function saveCustomModels(
  models: AiChatModelConfig[],
  options?: { isDemoMode?: boolean }
): void {
  if (typeof window === 'undefined' || options?.isDemoMode) return;
  try {
    const customOnly = models.filter((m) => !m.isBuiltIn).slice(0, 25);
    window.localStorage.setItem(CUSTOM_AI_MODELS_STORAGE_KEY, JSON.stringify(customOnly));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSelectedModelId(options?: { isDemoMode?: boolean }): string {
  if (typeof window === 'undefined' || options?.isDemoMode) return BUILT_IN_AI_MODELS[0].id;
  try {
    return window.localStorage.getItem(SELECTED_AI_MODEL_STORAGE_KEY) || BUILT_IN_AI_MODELS[0].id;
  } catch {
    return BUILT_IN_AI_MODELS[0].id;
  }
}

export function saveSelectedModelId(
  modelConfigId: string,
  options?: { isDemoMode?: boolean }
): void {
  if (typeof window === 'undefined' || options?.isDemoMode) return;
  try {
    window.localStorage.setItem(SELECTED_AI_MODEL_STORAGE_KEY, modelConfigId);
  } catch {
    // Ignore storage errors
  }
}

export function loadSelectedSpeechModelId(options?: { isDemoMode?: boolean }): string {
  if (typeof window === 'undefined' || options?.isDemoMode) return BUILT_IN_SPEECH_MODELS[0].id;
  try {
    return (
      window.localStorage.getItem(SELECTED_SPEECH_MODEL_STORAGE_KEY) ||
      BUILT_IN_SPEECH_MODELS[0].id
    );
  } catch {
    return BUILT_IN_SPEECH_MODELS[0].id;
  }
}

export function saveSelectedSpeechModelId(
  modelConfigId: string,
  options?: { isDemoMode?: boolean }
): void {
  if (typeof window === 'undefined' || options?.isDemoMode) return;
  try {
    window.localStorage.setItem(SELECTED_SPEECH_MODEL_STORAGE_KEY, modelConfigId);
  } catch {
    // Ignore storage errors
  }
}

export function getActiveAiSelection(options?: { isDemoMode?: boolean }): ActiveAiRoutingPayload {
  const custom = loadSavedCustomModels(options);
  const generalPool = [...BUILT_IN_AI_MODELS, ...custom.filter((m) => m.capability !== 'speech')];
  const speechPool = [...BUILT_IN_SPEECH_MODELS, ...custom.filter((m) => m.capability === 'speech')];

  const selectedGeneral =
    generalPool.find((m) => m.id === loadSelectedModelId(options)) || BUILT_IN_AI_MODELS[0];
  const selectedSpeech =
    speechPool.find((m) => m.id === loadSelectedSpeechModelId(options)) || BUILT_IN_SPEECH_MODELS[0];

  return {
    provider: selectedGeneral.provider,
    modelId: selectedGeneral.modelId,
    endpointUrl: selectedGeneral.endpointUrl,
    systemPrompt: selectedGeneral.systemPrompt,
    speechProvider: selectedSpeech.provider,
    speechModelId: selectedSpeech.modelId,
    speechEndpointUrl: selectedSpeech.endpointUrl,
  };
}
