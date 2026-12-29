import type { AppSettings, LLMProviderId } from './types';

export interface LLMCompletionRequest {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface LLMCompletionResponse {
  text: string;
  model: string;
  provider: LLMProviderId;
}

export interface LLMProvider {
  readonly id: LLMProviderId;
  readonly model: string;
  completeJson(request: LLMCompletionRequest): Promise<LLMCompletionResponse>;
}

export class LLMProviderError extends Error {
  readonly status?: number;
  readonly provider: LLMProviderId;

  constructor(provider: LLMProviderId, message: string, status?: number) {
    super(message);
    this.name = 'LLMProviderError';
    this.provider = provider;
    this.status = status;
  }
}

export class OpenAIProvider implements LLMProvider {
  readonly id: LLMProviderId = 'openai';
  readonly model: string;
  private readonly apiKey: string;

  constructor(apiKey: string, model: string) {
    this.apiKey = apiKey.trim();
    this.model = model.trim() || 'gpt-4.1-mini';
  }

  async completeJson(request: LLMCompletionRequest): Promise<LLMCompletionResponse> {
    if (!this.apiKey) {
      throw new LLMProviderError(this.id, 'OpenAI API key is missing.');
    }

    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: request.temperature ?? 0.2,
        max_tokens: request.maxTokens ?? 4096,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: request.systemPrompt },
          { role: 'user', content: request.userPrompt },
        ],
      }),
      signal: request.signal,
    });

    if (!res.ok) {
      const errBody = await safeReadText(res);
      throw new LLMProviderError(
        this.id,
        `OpenAI API error (${res.status}): ${extractApiErrorMessage(errBody)}`,
        res.status,
      );
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim() ?? '';
    if (!text) {
      throw new LLMProviderError(this.id, 'OpenAI returned an empty response.');
    }

    return { text, model: this.model, provider: this.id };
  }
}

export class AnthropicProvider implements LLMProvider {
  readonly id: LLMProviderId = 'anthropic';
  readonly model: string;
  private readonly apiKey: string;

  constructor(apiKey: string, model: string) {
    this.apiKey = apiKey.trim();
    this.model = model.trim() || 'claude-sonnet-4-20250514';
  }

  async completeJson(request: LLMCompletionRequest): Promise<LLMCompletionResponse> {
    if (!this.apiKey) {
      throw new LLMProviderError(this.id, 'Anthropic API key is missing.');
    }

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: request.maxTokens ?? 4096,
        temperature: request.temperature ?? 0.2,
        system: request.systemPrompt,
        messages: [
          {
            role: 'user',
            content: `${request.userPrompt}\n\nRespond with valid JSON only. Do not include markdown fences or commentary.`,
          },
        ],
      }),
      signal: request.signal,
    });

    if (!res.ok) {
      const errBody = await safeReadText(res);
      throw new LLMProviderError(
        this.id,
        `Anthropic API error (${res.status}): ${extractApiErrorMessage(errBody)}`,
        res.status,
      );
    }

    const data = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const text =
      data.content
        ?.filter((c) => c.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text)
        .join('\n')
        .trim() ?? '';

    if (!text) {
      throw new LLMProviderError(this.id, 'Anthropic returned an empty response.');
    }

    return { text, model: this.model, provider: this.id };
  }
}

export class GeminiProvider implements LLMProvider {
  readonly id: LLMProviderId = 'gemini';
  readonly model: string;
  private readonly apiKey: string;

  constructor(apiKey: string, model: string) {
    this.apiKey = apiKey.trim();
    const cleaned = model.trim();
    this.model =
      !cleaned || cleaned === 'gemini-2.5-flash' ? 'gemini-3.5-flash-lite' : cleaned;
  }

  async completeJson(request: LLMCompletionRequest): Promise<LLMCompletionResponse> {
    if (!this.apiKey) {
      throw new LLMProviderError(this.id, 'Gemini API key is missing.');
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      this.model,
    )}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: request.systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: request.userPrompt }],
          },
        ],
        generationConfig: {
          temperature: request.temperature ?? 0.2,
          maxOutputTokens: request.maxTokens ?? 4096,
          responseMimeType: 'application/json',
        },
      }),
      signal: request.signal,
    });

    if (!res.ok) {
      const errBody = await safeReadText(res);
      throw new LLMProviderError(
        this.id,
        `Gemini API error (${res.status}): ${extractApiErrorMessage(errBody)}`,
        res.status,
      );
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const text =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('\n')
        .trim() ?? '';

    if (!text) {
      throw new LLMProviderError(this.id, 'Gemini returned an empty response.');
    }

    return { text, model: this.model, provider: this.id };
  }
}

/**
 * Week 2 Managed Proxy provider (handles Free 3/day and Pro $8/mo without BYOK).
 */
export class ManagedProxyProvider implements LLMProvider {
  readonly id: LLMProviderId = 'managed_proxy';
  readonly model: string;
  private readonly proxyUrl: string;
  private readonly authToken: string;
  private readonly clientId: string;
  private readonly briefSessionId: string;

  constructor(
    proxyUrl: string,
    authToken: string,
    model = 'auto',
    clientId = '',
    briefSessionId = '',
  ) {
    this.proxyUrl = proxyUrl.trim().replace(/\/+$/, '');
    this.authToken = authToken.trim();
    this.model = model;
    this.clientId = clientId.trim();
    this.briefSessionId =
      briefSessionId ||
      `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  async completeJson(request: LLMCompletionRequest): Promise<LLMCompletionResponse> {
    if (!this.proxyUrl) {
      throw new LLMProviderError(this.id, 'MANAGED_PROXY_NOT_CONFIGURED');
    }

    const res = await fetch(`${this.proxyUrl}/v1/complete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.clientId ? { 'X-TabBrief-Client-Id': this.clientId } : {}),
        ...(this.authToken ? { Authorization: `Bearer ${this.authToken}` } : {}),
      },
      body: JSON.stringify({
        model: this.model,
        systemPrompt: request.systemPrompt,
        userPrompt: request.userPrompt,
        temperature: request.temperature ?? 0.2,
        maxTokens: request.maxTokens ?? 4096,
        briefSessionId: this.briefSessionId,
      }),
      signal: request.signal,
    });

    if (!res.ok) {
      const errBody = await safeReadText(res);
      if (res.status === 429) {
        throw new LLMProviderError(this.id, 'QUOTA_EXCEEDED', 429);
      }
      if (res.status === 503 && errBody.includes('CLOUD_NOT_CONFIGURED')) {
        throw new LLMProviderError(this.id, 'CLOUD_NOT_CONFIGURED', 503);
      }
      throw new LLMProviderError(
        this.id,
        `Managed Proxy error (${res.status}): ${extractApiErrorMessage(errBody)}`,
        res.status,
      );
    }

    const data = (await res.json()) as { text?: string; model?: string };
    if (!data.text) {
      throw new LLMProviderError(this.id, 'Managed Proxy returned an empty response.');
    }

    return {
      text: data.text,
      model: data.model ?? this.model,
      provider: this.id,
    };
  }
}

export function createLLMProvider(settings: AppSettings, clientId = ''): LLMProvider {
  const model = settings.models[settings.provider];
  switch (settings.provider) {
    case 'openai':
      return new OpenAIProvider(settings.credentials.openaiApiKey, model);
    case 'anthropic':
      return new AnthropicProvider(settings.credentials.anthropicApiKey, model);
    case 'gemini':
      return new GeminiProvider(settings.credentials.geminiApiKey, model);
    case 'managed_proxy':
      return new ManagedProxyProvider(
        settings.credentials.managedProxyUrl,
        settings.credentials.managedAuthToken,
        model,
        clientId,
      );
  }
}

export function hasActiveProviderCredentials(settings: AppSettings): boolean {
  switch (settings.provider) {
    case 'openai':
      return settings.credentials.openaiApiKey.trim().length > 0;
    case 'anthropic':
      return settings.credentials.anthropicApiKey.trim().length > 0;
    case 'gemini':
      return settings.credentials.geminiApiKey.trim().length > 0;
    case 'managed_proxy':
      return settings.credentials.managedProxyUrl.trim().length > 0;
  }
}

export function parseJsonResponse<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(withoutFences) as T;
  } catch {
    // Fallback: locate outermost JSON object braces
    const start = withoutFences.indexOf('{');
    const end = withoutFences.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(withoutFences.slice(start, end + 1)) as T;
    }
    throw new Error('Failed to parse structured JSON from model output.');
  }
}

async function safeReadText(res: Response): Promise<string> {
  try {
    return await res.text();
  } catch {
    return '';
  }
}

function extractApiErrorMessage(body: string): string {
  if (!body) return 'Unknown error';
  try {
    const parsed = JSON.parse(body) as {
      error?: { message?: string } | string;
      message?: string;
    };
    if (typeof parsed.error === 'string') return parsed.error;
    if (parsed.error?.message) return parsed.error.message;
    if (parsed.message) return parsed.message;
  } catch {
    // Plain text response
  }
  return body.slice(0, 240);
}
