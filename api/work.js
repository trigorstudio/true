function readBody(req) {
  if (req.body) return Promise.resolve(typeof req.body === 'string' ? JSON.parse(req.body) : req.body);
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 100000) reject(new Error('Requête trop grande'));
    });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); } catch (error) { reject(error); }
    });
    req.on('error', reject);
  });
}

function send(res, status, value) {
  if (typeof res.status === 'function') return res.status(status).json(value);
  res.writeHead(status, { 'content-type': 'application/json' });
  return res.end(JSON.stringify(value));
}

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type,x-openrouter-key');
  res.setHeader('access-control-allow-methods', 'POST,OPTIONS');
  if (req.method === 'OPTIONS') {
    res.writeHead ? res.writeHead(204) : res.status(204);
    return res.end();
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });

  try {
    const request = await readBody(req);
    if (!/^[\w.-]+\/[\w.-]+$/.test(request.repo || '')) return send(res, 400, { error: 'invalid-repo', message: 'Repo cible invalide.' });
    if (!String(request.prompt || '').trim()) return send(res, 400, { error: 'missing-prompt', message: 'Prompt manquant.' });
    if (!req.headers['x-openrouter-key'] && !request.openRouterKey) {
      return send(res, 401, { error: 'missing-openrouter-key', message: 'Clé OpenRouter du contributeur manquante.' });
    }

    return send(res, 501, {
      error: 'github-oauth-not-connected',
      message: 'Le flux est prêt côté interface, mais il manque encore l’autorisation GitHub OAuth/App : Work devra créer une branche et une pull request relue par TRUE, jamais modifier le repo directement.',
      next: ['connect-github', 'generate-contribution', 'true-review', 'open-pull-request']
    });
  } catch (error) {
    return send(res, 400, { error: error.message });
  }
}
