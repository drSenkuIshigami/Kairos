export interface MetisModel {
  provider: 'metis';
  complete: (input: { system: string; prompt: string }) => Promise<string>;
}

export type LocalModel = MetisModel | HttpModel;

interface HttpModel {
  provider: 'openai' | 'ollama';
  model: string;
  port?: number;
  timeoutMs?: number;
  // The host can supply its own authorized transport. Never retry through a different one.
  request?: (url: string, init: RequestInit) => Promise<Response>;
}

export async function chat(config: LocalModel, system: string, prompt: string): Promise<string> {
  if (config.provider === 'metis') return config.complete({ system, prompt });
  const ollama = config.provider === 'ollama';
  const port = config.port ?? (ollama ? 11434 : 1234);
  const timeout = config.timeoutMs ?? 30_000;
  if ((!ollama && config.provider !== 'openai') || !Number.isInteger(port) || port < 1 ||
      port > 65535 || !config.model.trim() || config.model.length > 128 ||
      !Number.isInteger(timeout) || timeout < 1 || timeout > 120_000) {
    throw new Error('Invalid local model settings');
  }
  const url = `http://127.0.0.1:${port}${ollama ? '/api/chat' : '/v1/chat/completions'}`;
  const messages = [{ role: 'system', content: system }, { role: 'user', content: prompt }];
  const payload = {
    model: config.model, messages, stream: false,
    ...(ollama
      ? { think: false, format: 'json', options: { temperature: 0, num_predict: 256 } }
      : { temperature: 0, max_tokens: 256, response_format: { type: 'json_object' },
          chat_template_kwargs: { enable_thinking: false } }),
  };
  const request = config.request ?? fetch;
  const response = await request(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload), signal: AbortSignal.timeout(timeout),
    redirect: 'error', credentials: 'omit', cache: 'no-store',
  });
  if (!response.ok) throw new Error('Local model unavailable');
  const data = await response.json();
  const content = ollama ? data.message?.content : data.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || content.length > 4096) throw new Error('Invalid reply');
  return content;
}
