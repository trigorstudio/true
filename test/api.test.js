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

test('api/work refuse encore toute modification directe du repo', async () => {
  const res = mockResponse();
  await workHandler({ method: 'POST', headers: { 'x-openrouter-key': 'test' }, body: { repo: 'a/b', prompt: 'ajoute x' } }, res);
  assert.equal(res.statusCode, 501);
  assert.equal(res.value.error, 'github-oauth-not-connected');
  assert.ok(res.value.next.includes('open-pull-request'));
});

test('api/work répond au préflight CORS', async () => {
  const res = mockResponse();
  await workHandler({ method: 'OPTIONS', headers: {} }, res);
  assert.equal(res.statusCode, 204);
  assert.equal(res.headers['access-control-allow-origin'], '*');
});
