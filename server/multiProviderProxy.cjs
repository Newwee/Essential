const https = require('https');

// แคชผลตรวจจับค่ายของ Key เพื่อความเร็วในการเรียกครั้งถัดไป
const keyProviderCache = new Map();

function readReqBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', reject);
  });
}

function extractBearerKey(req) {
  const auth = req.headers['authorization'] || req.headers['Authorization'] || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const xKey = req.headers['x-api-key'] || '';
  return String(xKey).trim();
}

function detectProviderByFormat(key) {
  if (!key) return 'kyber';
  if (key.startsWith('AIza')) return 'gemini';
  if (key.startsWith('sk-ant-')) return 'claude';
  if (key.startsWith('sk-proj-') || key.startsWith('sk-svcacct-')) return 'openai';
  return keyProviderCache.get(key) || 'auto-sk';
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function pipeOpenAICompatible(hostname, targetPath, req, res, bodyStr, key) {
  return new Promise(resolve => {
    const headers = {
      'Content-Type': req.headers['content-type'] || 'application/json',
      'Authorization': `Bearer ${key}`,
      'host': hostname
    };

    const proxyReq = https.request(
      { hostname, port: 443, path: targetPath, method: req.method, headers },
      proxyRes => {
        resolve({ status: proxyRes.statusCode || 500, proxyRes });
      }
    );
    proxyReq.on('error', err => resolve({ error: err }));
    if (bodyStr && req.method !== 'GET' && req.method !== 'HEAD') {
      proxyReq.write(bodyStr);
    }
    proxyReq.end();
  });
}

async function handleGemini(targetPath, req, res, bodyStr, key) {
  if (targetPath === '/v1/models' && req.method === 'GET') {
    const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return sendJson(res, upstream.status, { error: { message: data.error?.message || 'Gemini API Key ไม่ถูกต้อง' } });

    const models = (data.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => ({ id: m.name.replace(/^models\//, '') }));
    return sendJson(res, 200, { object: 'list', data: models });
  }

  if (targetPath === '/v1/chat/completions' && req.method === 'POST') {
    const payload = JSON.parse(bodyStr || '{}');
    const model = payload.model || 'gemini-2.5-flash';
    const systemMsgs = (payload.messages || []).filter(m => m.role === 'system').map(m => m.content).join('\n\n');
    const contents = (payload.messages || [])
      .filter(m => m.role !== 'system')
      .map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.content || '') }]
      }));

    const geminiBody = {
      contents,
      ...(systemMsgs ? { systemInstruction: { parts: [{ text: systemMsgs }] } } : {}),
      generationConfig: {
        ...(Number.isFinite(payload.temperature) ? { temperature: payload.temperature } : {}),
        ...(Number.isFinite(payload.max_tokens) ? { maxOutputTokens: payload.max_tokens } : {})
      }
    };

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(key)}`;
    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(geminiBody)
    });

    if (!upstream.ok) {
      const errData = await upstream.json().catch(() => ({}));
      return sendJson(res, upstream.status, { error: { message: errData.error?.message || `Gemini HTTP ${upstream.status}` } });
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buf = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith('data: ')) continue;
        try {
          const parsed = JSON.parse(line.slice(6));
          const text = parsed.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (text) {
            res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`);
          }
        } catch {}
      }
    }
    res.write('data: [DONE]\n\n');
    return res.end();
  }

  return sendJson(res, 404, { error: { message: 'Unsupported Gemini endpoint' } });
}

async function handleClaude(targetPath, req, res, bodyStr, key) {
  if (targetPath === '/v1/models' && req.method === 'GET') {
    const upstream = await fetch('https://api.anthropic.com/v1/models', {
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' }
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return sendJson(res, upstream.status, { error: { message: data.error?.message || 'Claude API Key ไม่ถูกต้อง' } });
    const models = (data.data || []).map(m => ({ id: m.id }));
    return sendJson(res, 200, { object: 'list', data: models });
  }

  if (targetPath === '/v1/chat/completions' && req.method === 'POST') {
    const payload = JSON.parse(bodyStr || '{}');
    const systemMsgs = (payload.messages || []).filter(m => m.role === 'system').map(m => m.content).join('\n\n');
    const messages = (payload.messages || [])
      .filter(m => m.role !== 'system')
      .map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '') }));

    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: payload.model || 'claude-sonnet-4-20250514',
        max_tokens: Number.isFinite(payload.max_tokens) ? payload.max_tokens : 4096,
        ...(Number.isFinite(payload.temperature) ? { temperature: payload.temperature } : {}),
        stream: true,
        ...(systemMsgs ? { system: systemMsgs } : {}),
        messages
      })
    });

    if (!upstream.ok) {
      const errData = await upstream.json().catch(() => ({}));
      return sendJson(res, upstream.status, { error: { message: errData.error?.message || `Claude HTTP ${upstream.status}` } });
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buf = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith('data: ')) continue;
        try {
          const parsed = JSON.parse(line.slice(6));
          if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
            res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: parsed.delta.text } }] })}\n\n`);
          }
        } catch {}
      }
    }
    res.write('data: [DONE]\n\n');
    return res.end();
  }

  return sendJson(res, 404, { error: { message: 'Unsupported Claude endpoint' } });
}

async function handleMultiProviderApi(req, res) {
  try {
    const rawUrl = req.url || '/';
    const targetPath = rawUrl.startsWith('/api') ? rawUrl.replace(/^\/api/, '') : rawUrl;
    const key = extractBearerKey(req);
    const bodyStr = req.method !== 'GET' && req.method !== 'HEAD' ? await readReqBody(req) : '';
    const provider = detectProviderByFormat(key);

    if (provider === 'gemini') return await handleGemini(targetPath, req, res, bodyStr, key);
    if (provider === 'claude') return await handleClaude(targetPath, req, res, bodyStr, key);

    if (provider === 'openai') {
      const r = await pipeOpenAICompatible('api.openai.com', targetPath, req, res, bodyStr, key);
      if (r.error) return sendJson(res, 502, { error: { message: r.error.message } });
      res.writeHead(r.status, r.proxyRes.headers);
      return r.proxyRes.pipe(res);
    }

    // auto-sk หรือ kyber: ลอง kyber.hypatir.dev ก่อน หาก 401/403 ให้ลอง api.openai.com อัตโนมัติ
    const kyberRes = await pipeOpenAICompatible('kyber.hypatir.dev', targetPath, req, res, bodyStr, key);
    if (!kyberRes.error && kyberRes.status !== 401 && kyberRes.status !== 403) {
      if (key && provider === 'auto-sk' && kyberRes.status === 200) keyProviderCache.set(key, 'kyber');
      res.writeHead(kyberRes.status, kyberRes.proxyRes.headers);
      return kyberRes.proxyRes.pipe(res);
    }

    if (provider === 'auto-sk' && key.startsWith('sk-')) {
      const openaiRes = await pipeOpenAICompatible('api.openai.com', targetPath, req, res, bodyStr, key);
      if (!openaiRes.error && openaiRes.status === 200) {
        keyProviderCache.set(key, 'openai');
      }
      if (!openaiRes.error) {
        res.writeHead(openaiRes.status, openaiRes.proxyRes.headers);
        return openaiRes.proxyRes.pipe(res);
      }
    }

    if (kyberRes.error) return sendJson(res, 502, { error: { message: kyberRes.error.message } });
    res.writeHead(kyberRes.status, kyberRes.proxyRes.headers);
    return kyberRes.proxyRes.pipe(res);
  } catch (err) {
    return sendJson(res, 500, { error: { message: err.message } });
  }
}

module.exports = { handleMultiProviderApi };
