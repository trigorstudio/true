// Échange un code OAuth PKCE OpenRouter contre une clé API propre à l'utilisateur.
// La clé n'est jamais journalisée ni stockée côté serveur : elle est renvoyée directement
// à la fenêtre TRUE du navigateur (ce qui permet de garder une CSP `connect-src 'self'`).

function send(res, status, value) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'POST,OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type');
  res.setHeader('cache-control', 'no-store');
  if (typeof res.status === 'function') return res.status(status).json(value);
  res.writeHead(status, { 'content-type': 'application/json' });
  return res.end(JSON.stringify(value));
}

function parseBody(body) {
  if (!body) return {};
  if (typeof body === 'string') {
    try { return JSON.parse(body); } catch (error) { return null; }
  }
  return typeof body === 'object' ? body : null;
}

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'POST,OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type');
  res.setHeader('cache-control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.writeHead ? res.writeHead(204) : res.status(204);
    return res.end();
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });

  const body = parseBody(req.body);
  if (!body) return send(res, 400, { error: 'invalid-json', message: 'Corps JSON invalide.' });

  const code = typeof body.code === 'string' ? body.code.trim() : '';
  const codeVerifier = typeof body.code_verifier === 'string' ? body.code_verifier.trim() : '';
  const method = body.code_challenge_method === 'plain' ? 'plain' : 'S256';

  if (!code || code.length > 512) {
    return send(res, 400, { error: 'missing-code', message: 'Code OpenRouter manquant.' });
  }
  if (!codeVerifier || codeVerifier.length < 32 || codeVerifier.length > 256) {
    return send(res, 400, { error: 'missing-verifier', message: 'Vérificateur PKCE invalide.' });
  }

  try {
    const response = await fetch('https://openrouter.ai/api/v1/auth/keys', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        code,
        code_verifier: codeVerifier,
        code_challenge_method: method,
      }),
    });
    const text = await response.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch (error) { data = {}; }

    if (!response.ok || typeof data.key !== 'string' || !data.key.trim()) {
      const status = response.status >= 400 && response.status < 500 ? 400 : 502;
      return send(res, status, {
        error: 'openrouter-auth-failed',
        message: data.error?.message || data.message || 'Impossible de finaliser la connexion OpenRouter.',
      });
    }

    return send(res, 200, { key: data.key.trim() });
  } catch (error) {
    return send(res, 502, {
      error: 'openrouter-unreachable',
      message: 'OpenRouter est temporairement injoignable.',
    });
  }
}
