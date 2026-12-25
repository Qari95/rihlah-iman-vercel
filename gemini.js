const RATE_LIMIT_MAP = new Map();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 25;

function isRateLimited(ip) {
  const now = Date.now();
  const entry = RATE_LIMIT_MAP.get(ip) || { count: 0, resetAt: now + RATE_WINDOW_MS };
  if (now > entry.resetAt) {
    entry.count = 1;
    entry.resetAt = now + RATE_WINDOW_MS;
  } else {
    entry.count += 1;
  }
  RATE_LIMIT_MAP.set(ip, entry);
  return entry.count > RATE_MAX_REQ;
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY belum ditetapkan dalam Vercel Environment Variables.' });
  }

  const clientIp = (req.headers['x-forwarded-for'] || '').toString().split(',')[0].trim() || 'unknown';
  if (isRateLimited(clientIp)) {
    return res.status(429).json({ error: 'Terlalu banyak permintaan. Sila cuba sebentar lagi.' });
  }

  const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
  if (!rawBody || rawBody.length > 65536) {
    return res.status(400).json({ error: 'Permintaan tidak sah atau terlalu besar.' });
  }

  const models = ['gemini-3-flash-preview', 'gemini-2.5-flash'];
  let lastStatus = 502;
  let lastText = '';

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: rawBody
    });
    lastStatus = upstream.status;
    lastText = await upstream.text();
    if (upstream.ok || (upstream.status !== 404 && upstream.status !== 400)) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.status(upstream.status).send(lastText);
    }
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.status(lastStatus).send(lastText || JSON.stringify({ error: 'Gagal menghubungi API Gemini.' }));
}
