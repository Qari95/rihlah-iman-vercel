const RATE_LIMIT_MAP = new Map();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 30;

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

function stripResponseSchema(bodyStr) {
  try {
    const obj = JSON.parse(bodyStr);
    if (obj && obj.generationConfig && obj.generationConfig.responseSchema) {
      const cloned = JSON.parse(JSON.stringify(obj));
      delete cloned.generationConfig.responseSchema;
      return JSON.stringify(cloned);
    }
  } catch (e) {}
  return bodyStr;
}

async function fetchWithTimeout(url, options, timeoutMs = 22000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Kaedah permintaan tidak dibenarkan (Gunakan POST).' });
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(500).json({
      error: 'GEMINI_API_KEY belum ditetapkan dalam Vercel Environment Variables. Sila tetapkan di Vercel atau masukkan kunci sendiri melalui ikon 🔑 API AI.'
    });
  }

  const clientIp = (req.headers['x-forwarded-for'] || '').toString().split(',')[0].trim() || 'unknown';
  if (isRateLimited(clientIp)) {
    return res.status(429).json({
      error: 'Terlalu banyak permintaan dalam seminit. Sila tunggu sebentar dan cuba semula.'
    });
  }

  const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
  if (!rawBody || rawBody === '{}' || rawBody.length > 131072) {
    return res.status(400).json({
      error: 'Permintaan tidak sah atau saiz teks terlalu besar (had 128 KB).'
    });
  }

  const bodyNoSchema = stripResponseSchema(rawBody);
  const models = ['gemini-2.5-flash', 'gemini-3-flash-preview', 'gemini-2.0-flash'];
  let lastStatus = 502;
  let lastText = '';

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const payloadsToTry = [rawBody];
    if (bodyNoSchema !== rawBody) payloadsToTry.push(bodyNoSchema);

    for (let pIdx = 0; pIdx < payloadsToTry.length; pIdx++) {
      try {
        const upstream = await fetchWithTimeout(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: payloadsToTry[pIdx]
        }, 22000);

        lastStatus = upstream.status;
        lastText = await upstream.text();

        if (upstream.ok) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          return res.status(200).send(lastText);
        }

        // Jika ralat 400 berkaitan schema, cuba semula tanpa responseSchema pada model yang sama
        if (upstream.status === 400 && pIdx === 0 && payloadsToTry.length > 1) {
          continue;
        }

        // Jika ralat auth (401/403), hentikan serta-merta supaya pengguna dapat mesej tepat
        if (upstream.status === 401 || upstream.status === 403) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          return res.status(upstream.status).send(lastText);
        }

        // Untuk 404/429/5xx, cuba model fallback seterusnya
        break;
      } catch (err) {
        lastStatus = err && err.name === 'AbortError' ? 504 : 502;
        lastText = JSON.stringify({
          error: err && err.name === 'AbortError'
            ? `Masa menunggu respons model ${model} tamat. Sila cuba semula.`
            : `Gagal menghubungi pelayan Gemini (${model}).`
        });
        break;
      }
    }
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.status(lastStatus).send(lastText || JSON.stringify({ error: 'Gagal menghubungi API Gemini.' }));
};
