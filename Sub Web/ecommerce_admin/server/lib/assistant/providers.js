/**
 * Gemini first, Groq as the only fallback. Both free tiers, both through their OpenAI-compatible APIs.
 * No paid provider exists in this file; a model that is not on the free list is ignored.
 */
const fs = require('fs');

const PROVIDERS = {
  gemini: {
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    keyVar: 'GEMINI_API_KEY', modelVar: 'ASSISTANT_GEMINI_MODEL',
    free: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'],
    vision: () => true, dailyVar: 'ASSISTANT_GEMINI_DAILY', daily: 450,
  },
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    keyVar: 'GROQ_API_KEY', modelVar: 'ASSISTANT_GROQ_MODEL',
    free: ['qwen/qwen3.8-27b', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b'],
    vision: model => model.startsWith('qwen/'), dailyVar: 'ASSISTANT_GROQ_DAILY', daily: 95,
  },
};

const today = () => new Date().toISOString().slice(0, 10);

function createProviders({ env = process.env, fetchImpl = fetch, usageFile = null, now = Date.now, timeoutMs = 15000 } = {}) {
  let usage = { day: today(), count: {}, failed: {} };
  try { if (usageFile) usage = { ...usage, ...JSON.parse(fs.readFileSync(usageFile, 'utf8')) }; } catch { /* first run */ }
  const coolUntil = {};

  const roll = () => { if (usage.day !== today()) usage = { day: today(), count: {}, failed: {} }; };
  const save = () => { if (usageFile) fs.writeFile(usageFile, JSON.stringify(usage), () => {}); };

  function config(name) {
    const p = PROVIDERS[name];
    const wanted = env[p.modelVar];
    return { ...p, name, key: env[p.keyVar] || '', model: p.free.includes(wanted) ? wanted : p.free[0], limit: Number(env[p.dailyVar]) || p.daily };
  }

  const order = () => (env.ASSISTANT_PROVIDER_ORDER || 'gemini,groq').split(',').map(s => s.trim()).filter(n => PROVIDERS[n]);

  function available({ vision = false } = {}) {
    roll();
    return order().map(config).filter(p => p.key && (usage.count[p.name] || 0) < p.limit
      && (coolUntil[p.name] || 0) <= now() && (!vision || p.vision(p.model)));
  }

  /** One request to the first healthy provider; the next one only if it fails. */
  async function complete({ messages, tools, maxTokens = 600, vision = false, only }) {
    for (const p of available({ vision }).filter(x => !only || x.name === only)) {
      usage.count[p.name] = (usage.count[p.name] || 0) + 1;
      save();
      try {
        const res = await fetchImpl(p.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.key}` },
          body: JSON.stringify({ model: p.model, messages, max_tokens: maxTokens, temperature: 0.3, ...(tools ? { tools, tool_choice: 'auto' } : {}) }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) {
          const retry = Number(res.headers?.get?.('retry-after')) || (res.status === 429 ? 300 : 60);
          coolUntil[p.name] = now() + Math.min(retry, 3600) * 1000;
          throw new Error(`HTTP ${res.status}`);
        }
        const data = await res.json();
        const message = data?.choices?.[0]?.message;
        if (!message || (!message.content && !message.tool_calls?.length)) throw new Error('empty response');
        return { provider: p.name, model: p.model, message };
      } catch (error) {
        usage.failed[p.name] = (usage.failed[p.name] || 0) + 1;
        coolUntil[p.name] = coolUntil[p.name] > now() ? coolUntil[p.name] : now() + 30000;
        save();
        console.warn(`assistant: ${p.name} failed: ${error.message}`); // never the key or the message
      }
    }
    return null;
  }

  const status = () => {
    roll();
    return Object.fromEntries(order().map(config).map(p => [p.name, {
      configured: !!p.key, model: p.model, usedToday: usage.count[p.name] || 0, dailyLimit: p.limit,
      ready: available().some(a => a.name === p.name),
    }]));
  };

  return { complete, available, status };
}

module.exports = { createProviders, PROVIDERS };
