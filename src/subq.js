'use strict';
const API = 'https://api.subq.ai/v1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function post(path, body, tries = 5) {
  for (let i = 0; ; i += 1) {
    const res = await fetch(API + path, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.SUBQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.ok) return res;
    if (i >= tries || (res.status !== 429 && res.status < 500)) throw new Error(`SubQ ${res.status}: ${(await res.text()).slice(0, 300)}`);
    await sleep(2000 * 2 ** i);
  }
}

/** SubQ Snap: one yes/no decision, returns the probability of "yes". */
async function nameLeft(text) {
  const res = await post('/systemone', {
    model: 'subq-snap-1.3',
    store: false,
    state: { text },
    questions: { leak: { type: 'noul', instructions: 'Romanian court ruling, already redacted: [NAME] marks a removed name. Answer yes only if the name of a private person is still readable in `text`. Companies, institutions, courts and streets do not count.' } },
  });
  const data = await res.json();
  const p = data?.answers?.leak?.noul ?? data?.answers?.leak?.p ?? data?.answers?.leak;
  if (typeof p !== 'number') throw new Error(`unexpected Snap answer: ${JSON.stringify(data).slice(0, 300)}`);
  return p;
}

/** SubQ Savant, streamed so that a very large prompt cannot hit a header timeout. */
async function savant(system, user) {
  const started = Date.now();
  const res = await post('/chat/completions', {
    model: 'subq-savant-1.4',
    store: false,
    stream: true,
    stream_options: { include_usage: true },
    reasoning_effort: 'high',
    max_tokens: 60000,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  });
  let buf = '';
  let text = '';
  let usage = null;
  const decoder = new TextDecoder();
  for await (const chunk of res.body) {
    buf += decoder.decode(chunk, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data:') || line.includes('[DONE]')) continue;
      const event = JSON.parse(line.slice(5));
      if (event.error) throw new Error(`SubQ stream: ${JSON.stringify(event.error).slice(0, 300)}`);
      text += event.choices?.[0]?.delta?.content || '';
      if (event.usage) usage = event.usage;
    }
  }
  return { text, usage, seconds: Math.round((Date.now() - started) / 1000) };
}

module.exports = { nameLeft, savant };
