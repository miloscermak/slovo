// Hádání se sdíleným klíčem pro ty, kdo nemají vlastní API klíč.
// Klíč od OpenRouteru je na Netlify v proměnné OPENROUTER_API_KEY a do prohlížeče
// se nikdy nedostane. Na OpenRouteru má pevný limit útraty, víc se utratit nedá.
// Stránka posílá jen větu s mezerou ___. Prompt i model jsou pevně tady, takže
// funkce neumí nic jiného než vrátit 20 slov a nejde zneužít jako ChatGPT zadarmo.
import '../../slovo-ai.js';

const { MODEL, REASONING_EFFORT, MAX_COMPLETION_TOKENS, SYSTEM_PROMPT, userMessage } = globalThis.SLOVO_AI;

// Pole na stránce pustí nejvýš 600 znaků a 40 slov, tady je drobná rezerva
// (mezera ___ a samostatná interpunkce se do slov nepočítají)
const MAX_CHARS = 620;
const MAX_TOKENS = 60;
const UPSTREAM_TIMEOUT_MS = 25000;

function reply(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function isValidSentence(sentence) {
  return typeof sentence === 'string'
    && sentence.length <= MAX_CHARS
    && sentence.split('___').length === 2
    && sentence.trim().split(/\s+/).length <= MAX_TOKENS;
}

export default async (request) => {
  if (request.method !== 'POST') return reply(405, { error: 'method' });

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return reply(503, { error: 'no-key' });

  let sentence;
  try {
    ({ sentence } = await request.json());
  } catch {
    return reply(400, { error: 'bad-request' });
  }
  if (!isValidSentence(sentence)) return reply(400, { error: 'bad-request' });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  let upstream;
  try {
    upstream = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + apiKey,
        // Podle těchhle hlaviček OpenRouter v přehledu útraty ukáže „SLOVO“, ne „Unknown“
        'HTTP-Referer': 'https://slovo.inspiruj.se/',
        'X-Title': 'SLOVO',
      },
      body: JSON.stringify({
        model: 'openai/' + MODEL,
        reasoning_effort: REASONING_EFFORT,
        max_completion_tokens: MAX_COMPLETION_TOKENS,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userMessage(sentence) },
        ],
      }),
      signal: controller.signal,
    });
  } catch (err) {
    return reply(504, { error: err.name === 'AbortError' ? 'timeout' : 'upstream' });
  } finally {
    clearTimeout(timer);
  }

  if (!upstream.ok) {
    let message = '';
    try {
      message = (await upstream.json()).error?.message || '';
    } catch {}
    console.log('[SLOVO] OpenRouter', upstream.status, message);

    // 402: na dotaz už nezbývá kredit. 403: limit klíče je vyčerpaný,
    // ale 403 vrací OpenRouter i u zablokovaného obsahu, proto ten text.
    if (upstream.status === 402 || (upstream.status === 403 && /limit|credit/i.test(message))) {
      return reply(402, { error: 'credit' });
    }
    if (upstream.status === 401) return reply(503, { error: 'no-key' });
    if (upstream.status === 429) return reply(429, { error: 'busy' });
    return reply(502, { error: 'upstream', status: upstream.status });
  }

  const data = await upstream.json();
  const choice = data.choices?.[0];
  console.log('[SLOVO] usage', JSON.stringify(data.usage));
  return reply(200, {
    content: choice?.message?.content || '',
    finish_reason: choice?.finish_reason || '',
    model: data.model,
    usage: data.usage,
  });
};

export const config = {
  path: '/api/hadej',
  // Z jedné IP adresy nejvýš 20 dotazů za minutu: na hraní dost, na vysávání
  // kreditu skriptem málo. Celý sál na workshopu ale často sdílí jednu IP
  // přes wi-fi, tam se hodí vlastní klíč.
  rateLimit: {
    windowLimit: 20,
    windowSize: 60,
    aggregateBy: ['ip', 'domain'],
  },
};
