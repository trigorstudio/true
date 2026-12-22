import { readFileSync } from 'node:fs';
import { reviewContribution } from '../src/index.js';

function readBody(req) {
  if (req.body) return Promise.resolve(typeof req.body === 'string' ? JSON.parse(req.body) : req.body);
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => { data += chunk; });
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
    const contribution = await readBody(req);
    const policyName = contribution.policy || 'example';
    if (!/^[a-z0-9-]+$/i.test(policyName)) throw new Error('Politique inconnue');
    const policyPath = new URL(`../policies/${policyName}.json`, import.meta.url);
    const policy = JSON.parse(readFileSync(policyPath, 'utf8'));
    const verdict = await reviewContribution(contribution, {
      policy,
      openRouterKey: req.headers['x-openrouter-key'] || contribution.openRouterKey
    });
    return send(res, 200, verdict);
  } catch (error) {
    return send(res, 400, { error: error.message, decision: 'rejected', failClosed: true });
  }
}
