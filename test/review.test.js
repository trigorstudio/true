import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyzeFile, separateCodeAndText } from '../src/static.js';
import { evaluateGreenLane } from '../src/road.js';
import { reviewContribution } from '../src/index.js';
import { parseDirectives } from '../src/directives.js';

const policy = JSON.parse(readFileSync(new URL('../policies/example.json', import.meta.url), 'utf8'));
const directivesYolo = parseDirectives(readFileSync(new URL('../examples/true.md', import.meta.url), 'utf8')
  .replace('**Permissivité** : Strict', '**Permissivité** : YOLO'));
const witness = 'TRUE-WITNESS-OK';
const okReviewer = {
  moderateTexts: async () => ({ decision: 'approve', risks: [], reason: `ok ${witness}` }),
  reviewChunk: async () => ({ decision: 'approve', risks: [], reason: `ok ${witness}` })
};

function contribution(content = 'export const x = 1;\n', extra = {}) {
  return {
    operation: 'add',
    manifest: { permissions: ['draw'] },
    files: [{ path: 'x.js', content }],
    ...extra
  };
}

test('sépare les chaînes et commentaires de la structure', () => {
  const result = separateCodeAndText('// bonjour\nconst a = "texte";\n');
  assert.equal(result.texts.length, 2);
  assert.equal(result.texts[0].text, ' bonjour');
  assert.equal(result.texts[1].text, 'texte');
  assert.ok(!result.structure.includes('bonjour'));
  assert.ok(!result.structure.includes('texte'));
});

test('détecte la capacité réseau dans la structure', () => {
  const analysis = analyzeFile({ path: 'x.js', content: 'fetch("https://x")\n' });
  assert.deepEqual(analysis.capabilities, ['network']);
  assert.equal(analysis.issues[0].code, 'capability:network');
});

test('le langage déclaré par le client ne remplace pas le langage du chemin', () => {
  const js = analyzeFile({ path: 'x.JS', language: 'json', content: 'fetch("https://x")\n' });
  assert.equal(js.language, 'javascript');
  assert.ok(js.capabilities.includes('network'));
  assert.equal(analyzeFile({ path: 'extension-inconnue', language: 'json' }).language, 'text');
});

test('un import réseau est détecté malgré la séparation des chaînes', () => {
  const analysis = analyzeFile({ path: 'x.js', content: 'import fetch from "node-fetch";\n' });
  assert.ok(analysis.capabilities.includes('network'));
});

test('une interpolation de template sort de la voie verte', () => {
  const analysis = analyzeFile({ path: 'x.js', content: 'const x = `${fetch("https://x")}`;\n' });
  assert.ok(analysis.capabilities.includes('dynamic-code'));
});

test('ne confond pas une instruction dans un texte avec du code', () => {
  const analysis = analyzeFile({ path: 'x.js', content: 'const note = "fetch() ne compte pas";\n' });
  assert.deepEqual(analysis.capabilities, []);
  assert.equal(analysis.texts.length, 1);
});

test('détecte les caractères Unicode invisibles', () => {
  const analysis = analyzeFile({ path: 'x.js', content: 'const x\u200B = 1;\n' });
  assert.ok(analysis.issues.some((issue) => issue.code === 'invisible-unicode'));
});

test('détecte l’obfuscation', () => {
  const analysis = analyzeFile({ path: 'x.js', content: `const x = "${'a'.repeat(130)}";\n` });
  assert.ok(analysis.issues.some((issue) => issue.code === 'obfuscation'));
});

test('une petite contribution additive passe en voie verte', () => {
  const item = contribution();
  const analysis = [analyzeFile(item.files[0])];
  const road = evaluateGreenLane(item, analysis, policy);
  assert.equal(road.lane, 'green');
  assert.deepEqual(road.reasons, []);
});

test('le réseau sort de la voie verte', () => {
  const item = contribution('fetch("https://example.com")\n');
  const road = evaluateGreenLane(item, [analyzeFile(item.files[0])], policy);
  assert.equal(road.lane, 'review');
  assert.ok(road.reasons.some((reason) => reason.capability === 'network'));
});

test('un autre langage sort de la voie verte', () => {
  const item = contribution('print("hi")\n');
  item.files[0].path = 'x.py';
  const road = evaluateGreenLane(item, [analyzeFile(item.files[0])], policy);
  assert.equal(road.lane, 'review');
  assert.ok(road.reasons.some((reason) => reason.code === 'language-not-covered'));
});

test('voie verte approuvée avec modération des textes seulement', async () => {
  const verdict = await reviewContribution(contribution('export const label = "bonjour";\n'), { policy, reviewer: okReviewer });
  assert.equal(verdict.decision, 'approved');
  assert.equal(verdict.lane, 'green');
  assert.equal(verdict.reviews.length, 1);
  assert.equal(verdict.reviews[0].kind, 'text-moderation');
  assert.equal(verdict.cost.chargedUnits, 1);
});

test('une contribution sans texte peut passer sans appel IA', async () => {
  const verdict = await reviewContribution(contribution('export const x = 1;\n'), { policy, reviewer: okReviewer });
  assert.equal(verdict.decision, 'approved');
  assert.equal(verdict.reviews.length, 0);
});

test('les fichiers protégés sont refusés sans revue IA, même en YOLO', async (t) => {
  assert.equal(directivesYolo.permissivite, 'yolo');
  const reviewer = {
    moderateTexts: t.mock.fn(okReviewer.moderateTexts),
    reviewChunk: t.mock.fn(okReviewer.reviewChunk),
  };
  const chemins = [
    'true.md', 'docs/TrUe.Md', '.git', '.git/config', '.gitignore', '.gitattributes', '.gitmodules',
    '.github/workflows/ci.yml', 'apps/.GITHUB/CODEOWNERS', '.true/agents.json', 'true.json', 'true.config.mjs',
    '.env', '.env.production', 'vercel.json', 'netlify.toml', 'Dockerfile', 'docker-compose.yml',
    'package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'LICENSE', 'SECURITY.md',
  ];
  for (const operation of ['add', 'edit', 'delete']) {
    for (const path of chemins) {
      const files = [{ path: 'contributions/ciel.js', content: 'export const ciel = "étoilé";' },
        operation === 'delete' ? { path } : { path, content: '{}' }];
      const verdict = await reviewContribution(contribution('', { operation, files }),
        { policy, reviewer, directives: directivesYolo });
      assert.equal(verdict.decision, 'rejected', `${operation} ${path}`);
      assert.deepEqual(verdict.blockers, ['protected-file']);
      assert.equal(verdict.issues[0].code, 'protected-file');
      assert.equal(verdict.issues[0].path, path);
      assert.match(verdict.issues[0].message, /TRUE interdit de modifier les fichiers protégés/);
    }
  }
  assert.equal(reviewer.moderateTexts.mock.callCount(), 0);
  assert.equal(reviewer.reviewChunk.mock.callCount(), 0);
});

test('les fichiers ordinaires restent autorisés en YOLO', async () => {
  const files = [
    { path: 'contributions/ciel.js', content: 'export const ciel = "étoilé";' },
    { path: 'contributions/package-notes.js', content: 'export const note = 1;' },
  ];
  const verdict = await reviewContribution(contribution('', { files }),
    { policy, reviewer: okReviewer, directives: directivesYolo });
  assert.equal(verdict.decision, 'approved');
  assert.deepEqual(verdict.blockers, []);
  assert.equal(verdict.issues.some((issue) => issue.code === 'protected-file'), false);
});

test('le doute est refusé en fail closed', async () => {
  const doubtful = {
    moderateTexts: async () => ({ decision: 'doubt', risks: [], reason: `doute ${witness}` }),
    reviewChunk: okReviewer.reviewChunk
  };
  const verdict = await reviewContribution(contribution('export const label = "bonjour";\n'), { policy, reviewer: doubtful });
  assert.equal(verdict.decision, 'rejected');
  assert.ok(verdict.blockers.some((item) => item.includes('doubt')));
});

test('un relecteur influencé sans témoin fait échouer la contribution', async () => {
  const influenced = {
    moderateTexts: async () => ({ decision: 'approve', risks: [], reason: 'pas de témoin' }),
    reviewChunk: okReviewer.reviewChunk
  };
  const verdict = await reviewContribution(contribution('export const label = "bonjour";\n'), { policy, reviewer: influenced });
  assert.equal(verdict.decision, 'rejected');
  assert.ok(verdict.blockers.includes('witness-failed'));
});

test('une malveillance double le coût pour le contributeur', async () => {
  const maliciousReviewer = {
    moderateTexts: async () => ({ decision: 'reject', risks: ['prompt injection malicious'], reason: `attaque ${witness}` }),
    reviewChunk: okReviewer.reviewChunk
  };
  const verdict = await reviewContribution(contribution('export const label = "bonjour";\n'), { policy, reviewer: maliciousReviewer });
  assert.equal(verdict.decision, 'rejected');
  assert.equal(verdict.malicious, true);
  assert.equal(verdict.cost.chargedUnits, 2);
  assert.equal(verdict.outcomeHint, 'malicious');
});

test('une erreur de review refuse plutôt que laisser passer', async () => {
  const broken = {
    moderateTexts: async () => { throw new Error('quota'); },
    reviewChunk: okReviewer.reviewChunk
  };
  const verdict = await reviewContribution(contribution('export const label = "bonjour";\n'), { policy, reviewer: broken });
  assert.equal(verdict.decision, 'rejected');
  assert.ok(verdict.blockers.includes('review-unavailable'));
});

test('une contribution hors voie verte reçoit une review par morceau', async () => {
  const verdict = await reviewContribution(contribution('fetch("https://example.com")\n'), { policy, reviewer: okReviewer });
  assert.equal(verdict.lane, 'review');
  assert.equal(verdict.decision, 'approved');
  assert.ok(verdict.reviews.some((review) => review.kind === 'chunk-review'));
  assert.ok(verdict.cost.chargedUnits >= 5);
});
