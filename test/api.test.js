import test from 'node:test';
import assert from 'node:assert/strict';
import workHandler from '../api/work.js';

function mockResponse() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(value) {
      this.value = value;
      return this;
    },
    writeHead(code) {
      this.statusCode = code;
      return this;
    },
    end(value) {
      this.body = value;
      return this;
    }
  };
}

test('api/work exige la clé OpenRouter du contributeur', async () => {
  const res = mockResponse();
  await workHandler({ method: 'POST', headers: {}, body: { repo: 'a/b', prompt: 'ajoute x' } }, res);
  assert.equal(res.statusCode, 401);
  assert.equal(res.value.error, 'missing-openrouter-key');
});

test('api/work sans jeton GitHub ne touche à rien et explique ce qui manque', async () => {
  const sauveJeton = process.env.TRUE_GITHUB_WORK_TOKEN;
  const sauveApp = process.env.TRUE_GITHUB_APP_ID;
  const sauveCle = process.env.TRUE_GITHUB_APP_PRIVATE_KEY;
  delete process.env.TRUE_GITHUB_WORK_TOKEN;
  delete process.env.TRUE_GITHUB_APP_ID;
  delete process.env.TRUE_GITHUB_APP_PRIVATE_KEY;
  const res = mockResponse();
  await workHandler({
    method: 'POST',
    headers: { 'x-openrouter-key': 'test' },
    body: { repo: 'a/b', contribution: { cell: { x: 1, y: 2 }, type: 'ile' } },
  }, res);
  if (sauveJeton !== undefined) process.env.TRUE_GITHUB_WORK_TOKEN = sauveJeton;
  if (sauveApp !== undefined) process.env.TRUE_GITHUB_APP_ID = sauveApp;
  if (sauveCle !== undefined) process.env.TRUE_GITHUB_APP_PRIVATE_KEY = sauveCle;
  assert.equal(res.statusCode, 501);
  assert.equal(res.value.error, 'github-token-missing');
  assert.deepEqual(res.value.requis.recommande.variables, ['TRUE_GITHUB_APP_ID', 'TRUE_GITHUB_APP_PRIVATE_KEY']);
  assert.deepEqual(res.value.requis.repli.droits, ['contents: write', 'pull_requests: write']);
});

test('api/work exige une contribution structurée plutôt qu’un prompt libre', async () => {
  const sauve = process.env.TRUE_GITHUB_WORK_TOKEN;
  process.env.TRUE_GITHUB_WORK_TOKEN = 'jeton-de-test';
  const res = mockResponse();
  await workHandler({
    method: 'POST',
    headers: { 'x-openrouter-key': 'test' },
    body: { repo: 'a/b', prompt: 'ajoute une île' },
  }, res);
  if (sauve === undefined) delete process.env.TRUE_GITHUB_WORK_TOKEN;
  else process.env.TRUE_GITHUB_WORK_TOKEN = sauve;
  assert.equal(res.statusCode, 400);
  assert.equal(res.value.error, 'contribution-manquante');
});

test('api/work répond au préflight CORS', async () => {
  const res = mockResponse();
  await workHandler({ method: 'OPTIONS', headers: {} }, res);
  assert.equal(res.statusCode, 204);
  assert.equal(res.headers['access-control-allow-origin'], '*');
});
