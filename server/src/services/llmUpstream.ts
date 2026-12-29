import type { ServerConfig } from '../config.js';

export interface ProxyCompletionInput {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  model?: string;
}

export interface ProxyCompletionOutput {
  text: string;
  model: string;
  provider: ServerConfig['managedLlmProvider'];
}

export async function callUpstreamLLM(
  input: ProxyCompletionInput,
  config: ServerConfig,
  fetchFn: typeof fetch = fetch,
): Promise<ProxyCompletionOutput> {
  const model =
    input.model && input.model !== 'auto' ? input.model : config.managedLlmModel;
  const temperature = input.temperature ?? 0.2;
  const maxTokens = Math.min(4096, Math.max(256, input.maxTokens ?? 4096));

  switch (config.managedLlmProvider) {
    case 'openai': {
      if (!config.openaiApiKey) {
        throw new Error('Server OPENAI_API_KEY is not configured.');
      }
      const res = await fetchFn('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.openaiApiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature,
          max_tokens: maxTokens,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: input.systemPrompt },
            { role: 'user', content: input.userPrompt },
          ],
        }),
      });
      if (!res.ok) {
        throw new Error(`Upstream OpenAI error (${res.status}): ${await res.text()}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim() ?? '';
      if (!text) throw new Error('Upstream OpenAI returned empty content.');
      return { text, model, provider: 'openai' };
    }

    case 'gemini': {
      if (!config.geminiApiKey) {
        throw new Error('Server GEMINI_API_KEY is not configured.');
      }
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model,
      )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;
      const res = await fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: input.systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: input.userPrompt }] }],
          generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,
            responseMimeType: 'application/json',
          },
        }),
      });
      if (!res.ok) {
        throw new Error(`Upstream Gemini error (${res.status}): ${await res.text()}`);
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? '')
          .join('\n')
          .trim() ?? '';
      if (!text) throw new Error('Upstream Gemini returned empty content.');
      return { text, model, provider: 'gemini' };
    }

    case 'anthropic': {
      if (!config.anthropicApiKey) {
        throw new Error('Server ANTHROPIC_API_KEY is not configured.');
      }
      const res = await fetchFn('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': config.anthropicApiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          temperature,
          system: input.systemPrompt,
          messages: [
            {
              role: 'user',
              content: `${input.userPrompt}\n\nRespond with valid JSON only.`,
            },
          ],
        }),
      });
      if (!res.ok) {
        throw new Error(`Upstream Anthropic error (${res.status}): ${await res.text()}`);
      }
      const data = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      const text =
        data.content
          ?.filter((c) => c.type === 'text')
          .map((c) => c.text ?? '')
          .join('\n')
          .trim() ?? '';
      if (!text) throw new Error('Upstream Anthropic returned empty content.');
      return { text, model, provider: 'anthropic' };
    }
  }
}
