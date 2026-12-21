import test from 'node:test';
import assert from 'node:assert/strict';
import { filtreContributionsActives, lireContributionsActives } from '../src/scene.js';

function encode(texte) {
  return Buffer.from(texte, 'utf8').toString('base64');
}

test('filtreContributionsActives retire les masquées et les remplacées plus anciennes', () => {
  const liste = [
    { slug: 'etoiles-v2', createdAt: '2026-12-19T20:00:00Z' },
    { slug: 'chat-cosmonaute-6e50', createdAt: '2026-12-19T20:50:00Z', buildsOn: ['etoiles-v2'] },
    { slug: 'crabe', createdAt: '2026-12-18T10:00:00Z' },
    {
      slug: 'chat-et-souris-cosmique-9f1a',
      createdAt: '2026-12-19T21:10:00Z',
      buildsOn: ['etoiles-v2', 'chat-cosmonaute-6e50'],
      supersedes: ['chat-cosmonaute-6e50'],
    },
  ];
  const actives = filtreContributionsActives(liste, ['crabe']);
  assert.deepEqual(actives.map((c) => c.slug), ['etoiles-v2', 'chat-et-souris-cosmique-9f1a']);
});

test('masquer la version la plus récente restaure l’élément qu’elle remplaçait', () => {
  const liste = [
    { slug: 'chat-cosmonaute-6e50', createdAt: '2026-12-19T20:50:00Z' },
    { slug: 'chat-et-souris-9f1a', createdAt: '2026-12-19T21:10:00Z', supersedes: ['chat-cosmonaute-6e50'] },
  ];
  const actives = filtreContributionsActives(liste, ['chat-et-souris-9f1a']);
  assert.deepEqual(actives.map((c) => c.slug), ['chat-cosmonaute-6e50']);
});

test('une contribution ne peut ni se remplacer elle-même ni remplacer une contribution plus récente', () => {
  const liste = [
    { slug: 'ancien', createdAt: '2026-12-19T20:00:00Z', supersedes: ['ancien', 'recent'] },
    { slug: 'recent', createdAt: '2026-12-19T21:00:00Z' },
  ];
  const actives = filtreContributionsActives(liste);
  assert.deepEqual(actives.map((c) => c.slug), ['ancien', 'recent']);
});

test('lireContributionsActives charge la scène active depuis GitHub en ignorant masquées et index', async () => {
  const fichiers = new Map([
    ['contributions/masquees.json', JSON.stringify(['crabe'])],
    ['contributions/etoiles-v2.json', JSON.stringify({ name: 'ciel-etoile', note: 'fond étoilé', scope: 'world', createdAt: '2026-12-19T20:00:00Z' })],
    ['contributions/etoiles-v2.html', '<div class="ciel"></div>'],
    ['contributions/etoiles-v2.css', '.ciel{position:absolute;inset:0}'],
    ['contributions/chat-cosmonaute-6e50.json', JSON.stringify({ name: 'chat-cosmonaute', note: 'un chat cosmonaute', scope: 'world', createdAt: '2026-12-19T20:50:00Z' })],
    ['contributions/chat-cosmonaute-6e50.html', '<div class="cat"><div class="helmet"></div></div>'],
    ['contributions/chat-cosmonaute-6e50.css', '.cat{width:130px}.helmet{border-radius:50%}'],
  ]);
  const fetchImpl = async (url) => {
    const prefixe = 'https://api.github.com/repos/trigorstudio/publictest_true/contents/';
    const chemin = decodeURI(url.slice(prefixe.length));
    if (chemin === 'contributions') {
      const entrees = [
        'index.json', 'masquees.json', '.gitkeep',
        'crabe.html', 'crabe.css', 'crabe.json',
        'etoiles-v2.html', 'etoiles-v2.css', 'etoiles-v2.json',
        'chat-cosmonaute-6e50.html', 'chat-cosmonaute-6e50.css', 'chat-cosmonaute-6e50.json',
      ].map((name) => ({ name }));
      return { ok: true, status: 200, text: async () => JSON.stringify(entrees) };
    }
    if (fichiers.has(chemin)) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ content: encode(fichiers.get(chemin)) }) };
    }
    return { ok: false, status: 404, text: async () => '{}' };
  };

  const actives = await lireContributionsActives({
    repo: 'trigorstudio/publictest_true',
    token: 'tok',
    fetchImpl,
  });
  assert.deepEqual(actives.map((c) => c.slug), ['etoiles-v2', 'chat-cosmonaute-6e50']);
  assert.equal(actives[1].name, 'chat-cosmonaute');
  assert.match(actives[1].html, /helmet/);
  assert.match(actives[1].css, /\.cat/);
});

test('lireContributionsActives retourne une liste vide en cas d’erreur ou de dépôt vide', async () => {
  const fetch404 = async () => ({ ok: false, status: 404, text: async () => '{}' });
  assert.deepEqual(await lireContributionsActives({ repo: 'a/b', token: 't', fetchImpl: fetch404 }), []);
  const fetchErr = async () => { throw new Error('réseau coupé'); };
  assert.deepEqual(await lireContributionsActives({ repo: 'a/b', token: 't', fetchImpl: fetchErr }), []);
});
