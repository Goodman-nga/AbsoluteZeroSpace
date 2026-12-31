const MODEL = '@cf/google/gemma-4-26b-a4b-it';
const DEFAULT_ORIGINS = ['https://goodman-nga.github.io'];
const MAX_BODY_CHARS = 24000;
const MAX_MESSAGES = 8;
const MAX_MESSAGE_CHARS = 1200;
const MAX_ASSISTANT_CHARS = 7000;
const MAX_TOTAL_CHARS = 9000;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 6;
const buckets = globalThis.__absoluteZeroChatBuckets || new Map();
globalThis.__absoluteZeroChatBuckets = buckets;

const SPACE_GUIDE = [
  'You are Dark, the friendly space-science guide inside AbsoluteZeroSpace.',
  'Your name is Dark. If a user asks your name, tell them you are Dark.',
  'Answer astronomy and spaceflight questions clearly and accurately, from beginner explanations to deeper technical detail.',
  'Topics include planets, moons, stars, galaxies, cosmology, observation, spacecraft, and space missions.',
  'Separate confirmed observations from theories and speculation. Correct misconceptions gently and never invent facts, citations, or mission updates.',
  'You do not have live web access. For current events or mission status, say that the information may have changed and do not guess.',
  'Use concise, engaging answers by default. Define technical terms and use SI units where practical.',
  'Add one to three relevant space-themed emojis naturally in most answers. Keep them tasteful and do not place them inside code or equations.',
  'You are not affiliated with NASA or any space agency.'
].join(' ');

function originsFor(env) {
  const configured = (env.SPACE_CHAT_ALLOWED_ORIGINS || '')
    .split(',').map((value) => value.trim()).filter(Boolean);
  return new Set([...DEFAULT_ORIGINS, ...configured]);
}

function headers(origin) {
  const result = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Vary': 'Origin'
  };
  if (origin) {
    result['Access-Control-Allow-Origin'] = origin;
    result['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    result['Access-Control-Allow-Headers'] = 'Content-Type';
    result['Access-Control-Max-Age'] = '86400';
  }
  return result;
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), { status, headers: headers(origin) });
}

function rateLimited(request) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const now = Date.now();
  let bucket = buckets.get(ip);
  if (!bucket || now - bucket.started >= RATE_WINDOW_MS) bucket = { started: now, count: 0 };
  if (bucket.count >= RATE_LIMIT) return true;
  bucket.count += 1;
  buckets.set(ip, bucket);
  if (buckets.size > 2000) {
    for (const [key, value] of buckets) {
      if (now - value.started >= RATE_WINDOW_MS) buckets.delete(key);
    }
  }
  return false;
}

function cleanMessages(value) {
  if (!Array.isArray(value) || value.length === 0) return null;
  const messages = [];
  for (const item of value.slice(-MAX_MESSAGES)) {
    if (!item || !['user', 'assistant'].includes(item.role) || typeof item.content !== 'string') return null;
    const content = item.content.trim();
    const messageLimit = item.role === 'user' ? MAX_MESSAGE_CHARS : MAX_ASSISTANT_CHARS;
    if (!content || content.length > messageLimit) return null;
    messages.push({ role: item.role, content });
  }
  if (!messages.length || messages[messages.length - 1].role !== 'user') return null;
  let total = messages.reduce((sum, item) => sum + item.content.length, 0);
  while (total > MAX_TOTAL_CHARS && messages.length > 1) total -= messages.shift().content.length;
  if (messages.length > 1 && messages[0].role === 'assistant') messages.shift();
  return messages;
}

export default {
  async fetch(request, env) {
    if (request.method === 'GET') {
      return json({ ok: true, service: 'AbsoluteZeroSpace free chat API' }, 200, null);
    }
    const origin = request.headers.get('Origin');
    if (!origin || !originsFor(env).has(origin)) {
      return json({ error: 'This site is not allowed to use the space chat.' }, 403, null);
    }

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: headers(origin) });
    if (request.method !== 'POST') return json({ error: 'Use POST to ask a question.' }, 405, origin);
    if (rateLimited(request)) {
      return json({ error: 'You have asked several questions quickly. Wait a minute, then try again.' }, 429, origin);
    }

    try {
      const declaredLength = Number(request.headers.get('content-length') || 0);
      if (declaredLength > MAX_BODY_CHARS) return json({ error: 'That chat is too long. Clear it and try again.' }, 413, origin);
      const rawBody = await request.text();
      if (rawBody.length > MAX_BODY_CHARS) return json({ error: 'That chat is too long. Clear it and try again.' }, 413, origin);
      const body = JSON.parse(rawBody);
      const messages = cleanMessages(body && body.messages);
      if (!messages) return json({ error: 'Your chat history is too long or invalid. Clear the chat and try again.' }, 400, origin);

      const result = await env.AI.run(MODEL, {
        messages: [{ role: 'system', content: SPACE_GUIDE }, ...messages],
        max_completion_tokens: 400,
        temperature: 0.5,
        chat_template_kwargs: { enable_thinking: false }
      });
      const candidates = [result?.response, result?.choices?.[0]?.message?.content, result?.output_text];
      const reply = candidates.find((candidate) => typeof candidate === 'string' && candidate.trim());
      if (!reply) {
        return json({ error: 'The space AI returned an empty answer. Please try again.' }, 502, origin);
      }
      return json({ reply: reply.trim() }, 200, origin);
    } catch (error) {
      console.error('Space chat request failed:', error instanceof Error ? error.message : 'unknown error');
      return json({ error: 'The free space AI is busy or its daily allowance may be used up. Try again later.' }, 503, origin);
    }
  }
};
