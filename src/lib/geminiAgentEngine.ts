// src/lib/geminiAgentEngine.ts

interface GeminiGenerateOptions {
  apiKey: string;
  prompt: string;
  temperature?: number;
  maxTokens?: number;
  responseJsonSchema?: boolean;
}

const IDEMPOTENCY_CACHE = new Map<string, string>();

function hashKey(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return String(hash);
}

const SLEEP = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function callResilientGemini(
  opts: GeminiGenerateOptions,
  onRateLimitWarn?: (msg: string) => void
): Promise<string> {
  const { apiKey, prompt, temperature = 0.3, maxTokens = 2048, responseJsonSchema = false } = opts;
  const cleanKey = apiKey.trim().replace(/[,; ]+$/, '');

  if (!cleanKey) {
    throw new Error('API_KEY_MISSING: Gemini API Key is required.');
  }

  const promptHash = hashKey(`${prompt}_${maxTokens}_${temperature}`);
  if (IDEMPOTENCY_CACHE.has(promptHash)) {
    return IDEMPOTENCY_CACHE.get(promptHash)!;
  }

  // Model fallback chain: Production fast to standard fallback
  const models = ['gemini-1.5-flash', 'gemini-1.5-flash-latest', 'gemini-1.5-pro'];
  const maxRetries = 4;
  let attempt = 0;

  const payload: any = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens,
    },
  };

  if (responseJsonSchema) {
    payload.generationConfig.responseMimeType = 'application/json';
  }

  for (const model of models) {
    attempt = 0;
    while (attempt < maxRetries) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          cleanKey
        )}`;

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (res.status === 429 || res.status === 503) {
          attempt++;
          const jitter = Math.floor(Math.random() * 500);
          const backoff = Math.pow(2, attempt) * 1000 + jitter;
          if (onRateLimitWarn) {
            onRateLimitWarn(`API Rate-limit reached (429). Pacing agent backoff: ${(backoff / 1000).toFixed(1)}s...`);
          }
          await SLEEP(backoff);
          continue;
        }

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData?.error?.message || `HTTP ${res.status}`);
        }

        const data = await res.json();
        const textOutput = data?.candidates?.[0]?.content?.parts?.[0]?.text;

        if (typeof textOutput === 'string' && textOutput.trim().length > 0) {
          const finalClean = textOutput.trim();
          IDEMPOTENCY_CACHE.set(promptHash, finalClean);
          return finalClean;
        }

        throw new Error('Malformed or empty response received from LLM.');
      } catch (err: any) {
        if (attempt >= maxRetries - 1) {
          break; // Fallback to next model in array
        }
        attempt++;
        await SLEEP(1200);
      }
    }
  }

  throw new Error('SERVICE_DEGRADED: All Gemini models failed or quota exhausted. Try again in 60s.');
}