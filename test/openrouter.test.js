import test from 'node:test';
import assert from 'node:assert/strict';
import { OpenRouterReviewer } from '../src/openrouter.js';

const witness = 'TRUE-WITNESS-OK';

function fakeOpenRouter({ probability = 0.93, criticDecision = 'approve' } = {}) {
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    if (url.endsWith('/decisions')) {
      return { ok: true, json: async () => ({ answers: { approve: { type: 'noul', noul: probability, confidence: 0.9 } } }) };
    }
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: JSON.stringify({ decision: criticDecision, risks: [], reason: `ok ${witness}` }) } }] })
    };
  };
  return { calls, fetcher };
}

test('OpenRouterReviewer combine Gemini Decision et Deepseek Flash', async () => {
  const { calls, fetcher } = fakeOpenRouter();
  const reviewer = new OpenRouterReviewer({
    key: 'test',
    fetcher,
    decisionModel: '~google/gemini-decision-latest',
    criticModel: 'deepseek/deepseek-v4.1-flash'
  });
  const verdict = await reviewer.moderateTexts([{ text: 'bonjour' }], witness);
  assert.equal(verdict.decision, 'approve');
  assert.equal(verdict.witnessOk, true);
  assert.equal(verdict.decisionProbability, 0.93);
  assert.equal(calls.length, 2);
  assert.ok(calls.some((call) => call.url.endsWith('/decisions')));
  assert.ok(calls.some((call) => call.url.endsWith('/chat/completions')));
  assert.equal(calls.find((call) => call.url.endsWith('/decisions')).body.model, '~google/gemini-decision-latest');
  assert.equal(calls.find((call) => call.url.endsWith('/chat/completions')).body.model, 'deepseek/deepseek-v4.1-flash');
});

test('une probabilité Gemini faible rejette même si le critique approuve', async () => {
  const { fetcher } = fakeOpenRouter({ probability: 0.2 });
  const reviewer = new OpenRouterReviewer({
    key: 'test',
    fetcher,
    decisionModel: '~google/gemini-decision-latest',
    criticModel: 'deepseek/deepseek-v4.1-flash'
  });
  const verdict = await reviewer.reviewChunk({ path: 'x.js' }, witness);
  assert.equal(verdict.decision, 'reject');
});

test('une zone grise Gemini produit le doute, donc un refus fail-closed en amont', async () => {
  const { fetcher } = fakeOpenRouter({ probability: 0.65 });
  const reviewer = new OpenRouterReviewer({
    key: 'test',
    fetcher,
    decisionModel: '~google/gemini-decision-latest',
    criticModel: 'deepseek/deepseek-v4.1-flash'
  });
  const verdict = await reviewer.reviewChunk({ path: 'x.js' }, witness);
  assert.equal(verdict.decision, 'doubt');
});
